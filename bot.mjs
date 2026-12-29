// Бот @CrownCards_game: единственная его работа сейчас это открыть стол.
//
// Отвечает только тем, кто написал сам. Никаких рассылок отсюда не делается.

import fs from 'fs';
import { makeIntake } from './autopilot-intake.mjs';

const ENV = '/root/.secrets/crowncards-bot.env';
const TOKEN = (fs.readFileSync(ENV, 'utf8').match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1];
if (!TOKEN) { console.error('нет токена в ' + ENV); process.exit(1); }

const API = 'https://api.telegram.org/bot' + TOKEN + '/';
// Сервер стола (учёт приглашений). Ключ моста — производный от токена, как в server.mjs.
const CC_API = process.env.CC_API || 'http://127.0.0.1:3210';
const INTERNAL = (await import('crypto')).createHmac('sha256', 'cc-internal').update(TOKEN).digest('hex');
const DRY = process.env.BOT_DRYRUN || '';   // проверка без Телеграма: одно сообщение из переменной, вызовы в консоль
async function cc(path, body) {
  try {
    const r = await fetch(CC_API + path, { method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Internal': INTERNAL }, body: body ? JSON.stringify(body) : undefined });
    return await r.json();
  } catch (e) { console.error('[стол]', e.message); return null; }
}
const PLAY = 'https://cards.46-224-71-29.sslip.io/play/';
const CONCEPT = 'https://cards.46-224-71-29.sslip.io/';

async function call(method, body) {
  if (DRY) { console.log('[dry]', method, JSON.stringify(body)); return method === 'getMe' ? { username: 'dry' } : true; }
  const r = await fetch(API + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!j.ok) console.error(method, j.description);
  return j.result;
}

// Язык — из Телеграма игрока; словари общие со столом (web/i18n/<язык>.json).
// be/kk получают русский, незнакомые языки — английский.
const LANG_OK = ['ru', 'en', 'uk', 'es', 'pt', 'de', 'tr', 'ar', 'zh', 'ja', 'ko', 'hi', 'id', 'vi'];
function langOf(code) {
  const l = String(code || 'ru').slice(0, 2).toLowerCase();
  return /^(be|kk)$/.test(l) ? 'ru' : LANG_OK.includes(l) ? l : 'en';
}
const DICTS = {};
function tr(lang, key) {
  if (lang === 'ru') return key;
  if (!DICTS[lang]) {
    try { DICTS[lang] = JSON.parse(fs.readFileSync(new URL('./web/i18n/' + lang + '.json', import.meta.url), 'utf8')); }
    catch (e) { DICTS[lang] = {}; }
  }
  return DICTS[lang][key] || key;
}
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));
const trf = (lang, key, v) => fill(tr(lang, key), v);

const WELCOME = 'Турнир Короны это дуэль на картах: три линии, три раунда, побеждает выигравший два.\n\n'
  + 'Главное правило: карты за матч не восполняются. Поэтому пас это не сдача, а экономия, и выигранный дорого раунд часто проигрывает матч.\n\n'
  + 'Сейчас доступен стол против бота. Правила, карты и баланс описаны на странице игры.';

function keyboard(lang) {
  return {
    inline_keyboard: [
      [{ text: tr(lang, 'Играть'), web_app: { url: PLAY } }],
      [{ text: tr(lang, 'Правила и карты'), url: CONCEPT }],
    ],
  };
}

// Автопилот Crown Cards (05.12.2026): личные сообщения Олега боту - это задачи.
const AP = makeIntake({ botToken: TOKEN, tasksDir: new URL('./bot-tasks', import.meta.url).pathname, adminIds: ['<ADMIN_TG_ID>', '<ADMIN_TG_ID>', '446223925'],   /* 08.12 Олег: задачи автопилоту — Олег, Алексей, Дрон */ openaiKey: '',
  tgApi: async (method, body) => (await fetch(API + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })).json() });

async function main() {
  if (!DRY) setInterval(() => AP.flushOutbox().catch((e) => console.error('[ap]', e.message)), 3000);
  // Команды на каждом языке: Телеграм сам покажет нужные по языку игрока.
  for (const lang of LANG_OK) {
    const body = { commands: [{ command: 'start', description: tr(lang, 'Открыть стол') },
      { command: 'invite', description: tr(lang, 'Пригласить друга') },
      { command: 'rules', description: tr(lang, 'Правила и карты') }] };
    if (lang !== 'en') body.language_code = lang;
    await call('setMyCommands', body);
  }
  await call('setChatMenuButton', {
    menu_button: { type: 'web_app', text: 'Играть', web_app: { url: PLAY } },
  });
  if (DRY) { await handle(JSON.parse(DRY)); return; }
  const me = await call('getMe');
  console.log('бот запущен: @' + (me && me.username));

  let offset = 0;
  for (;;) {
    let ups = [];
    try {
      ups = await call('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'callback_query'] }) || [];
    } catch (e) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    for (const u of ups) {
      offset = u.update_id + 1;
      try { if (u.callback_query) await onCb(u.callback_query); else await handle(u.message); } catch (e) { console.error('[бот]', e.message); }
    }
  }
}

// Решения по выводу CROWN (withdraw.mjs): нажимать могут только владелец и админ.
const WD_ADMINS = ['<ADMIN_TG_ID>', '<ADMIN_TG_ID>'];
async function onCb(q) {
  const m = String(q.data || '').match(/^wd:(ok|no|paid):(\d+)$/);
  if (!m) return call('answerCallbackQuery', { callback_query_id: q.id });
  if (!WD_ADMINS.includes(String(q.from && q.from.id))) {
    return call('answerCallbackQuery', { callback_query_id: q.id, text: 'Нет прав', show_alert: true });
  }
  const r = await cc('/api/internal/wd/act', { id: Number(m[2]), act: m[1], by: String(q.from.id) });
  const ok = Boolean(r && r.ok);
  const txt = ok ? { ok: 'Одобрено, отправляю', no: 'Отклонено, сумма возвращена игроку', paid: 'Отмечено как отправленное' }[m[1]]
    : 'Не вышло: ' + ((r && r.error) || 'нет ответа');
  await call('answerCallbackQuery', { callback_query_id: q.id, text: txt, show_alert: !ok });
  if (ok && q.message) {
    await call('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id,
      text: (q.message.text || '') + '\n\n' + txt + ' (' + (q.from.first_name || q.from.id) + ')' });
  }
}

// Мои приглашения: ссылка, воронка и последние пришедшие.
async function inviteMsg(m, lang) {
  const r = await cc('/api/internal/refs/' + m.from.id);
  if (!r || !r.link) return;
  const t = r.totals || {};
  const rows = (r.list || []).slice(0, 10).map((x) => '• ' + x.name + ' — '
    + trf(lang, 'партий {n}', { n: x.games }) + (x.buys ? ', ' + trf(lang, 'покупок {n} · {g} GRAM', { n: x.buys, g: x.gram }) : '')).join('\n');
  const text = tr(lang, 'Ваша ссылка-приглашение:') + '\n' + r.link + '\n\n'
    + trf(lang, 'Пришли: {j} · играли: {p} · кошелёк: {w} · пополнили: {d} ({c} CROWN) · купили: {b}',
      { j: t.joined || 0, p: t.played || 0, w: t.wallet || 0, d: t.deposited || 0, c: t.crown || 0, b: t.buyers || 0 })
    + (rows ? '\n\n' + rows : '');
  await call('sendMessage', { chat_id: m.chat.id, text, disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: tr(lang, 'Позвать'),
      url: 'https://t.me/share/url?url=' + encodeURIComponent(r.link) + '&text=' + encodeURIComponent(tr(lang, 'Сыграй со мной в Турнир Короны')) }]] } });
}

// START-ART 04.12 (Олег): /start с картинкой — подпись над ней, кнопки под ней. file_id берём из первой загрузки.
const startArtIds = {};
async function sendStartArt(chatId, art, caption, replyMarkup) {
  try {
    const fields = { chat_id: chatId, caption: caption.slice(0, 1024), show_caption_above_media: true, reply_markup: replyMarkup };
    if (DRY) { console.log('[dry]', 'sendPhoto', art, JSON.stringify(fields)); return true; }
    let opts;
    if (startArtIds[art]) {
      opts = { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...fields, photo: startArtIds[art] }) };
    } else {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      fd.append('photo', new Blob([fs.readFileSync(new URL('./start-art/' + art + '.jpg', import.meta.url))], { type: 'image/jpeg' }), art + '.jpg');
      opts = { body: fd };
    }
    const r = await fetch(API + 'sendPhoto', { method: 'POST', ...opts, signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (j.ok) {
      const ph = j.result && j.result.photo;
      if (ph && ph.length) startArtIds[art] = ph[ph.length - 1].file_id;
      return true;
    }
    console.error('sendPhoto', j.description);
    if (/file/i.test(j.description || '')) delete startArtIds[art];
  } catch (e) { console.error('[start-art]', e.message); }
  return false;
}

// TG-LINKS 29.12 (Олег): канал и чат под картинкой /start
const TG_LINKS = {"ru":["Канал","Чат"],"uk":["Канал","Чат"],"en":["Channel","Chat"],"es":["Canal","Chat"],"pt":["Canal","Chat"],"de":["Kanal","Chat"],"tr":["Kanal","Sohbet"],"id":["Kanal","Obrolan"],"vi":["Kênh","Trò chuyện"],"zh":["频道","聊天"],"ja":["チャンネル","チャット"],"ko":["채널","채팅"],"hi":["चैनल","चैट"],"ar":["القناة","الدردشة"]};
const tgLinks = (l) => { const x = TG_LINKS[l] || TG_LINKS.en; return [{ text: '📢 ' + x[0], url: 'https://t.me/hificrownville' }, { text: '💬 ' + x[1], url: 'https://t.me/chathificrownville' }]; };
// START-ART-14 04.12: главная кнопка /start — как на картинке этого языка.
const START_PLAY = { ru: 'ИГРАТЬ / ПРОДОЛЖИТЬ', en: 'PLAY / CONTINUE', uk: 'ГРАТИ / ПРОДОВЖИТИ', es: 'JUGAR / CONTINUAR', pt: 'JOGAR / CONTINUAR', de: 'SPIELEN / WEITER', tr: 'OYNA / DEVAM ET', id: 'MAIN / LANJUTKAN', vi: 'CHƠI / TIẾP TỤC', zh: '开始 / 继续游戏', ja: 'プレイ / 続ける', ko: '플레이 / 계속하기', hi: 'खेलें / जारी रखें', ar: 'العب / تابع' };

async function handle(m) {
  if (m && m.from && m.chat && m.chat.type === 'private' && AP.isAdmin(m.from.id) && (!String(m.text || '').startsWith('/') || /^\/status(@\w+)?\s*$/i.test(String(m.text || '')))  /* BOT-STATUS 11.12.2026 */) { await AP.handleAdminTask(m); return; }
  {
    {
      if (!m || !m.text || !m.from) return;
      const t = m.text.trim().toLowerCase();
      const lang = langOf(m.from && m.from.language_code);
      if (t.startsWith('/invite') || t.startsWith('/ref')) return inviteMsg(m, lang);
      if (t.startsWith('/testtour') && ['<ADMIN_TG_ID>','<ADMIN_TG_ID>','446223925'].includes(String(m.from.id))) {   // тестовый покерный турнир с ботами (09.12)
        const mttOpt = /\bmtt\b/.test(t);   // «/testtour mtt» — мультистоловой турнир, 20 ботов
        const r = await cc('/api/internal/testtour', { uid: String(m.from.id), mtt: mttOpt, name: [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') || m.from.username || '' });
        if (mttOpt) return call('sendMessage', { chat_id: m.chat.id, text: r && r.ok ? '🧪 MTT: 20 ботов запущен. 17 игроков за 3 столами (до 8 за столом), поздняя регистрация ещё 4 бота за первые 70 секунд, ребай (в том числе двойной) при вылете, перерыв с аддоном, балансировка, ломка столов, финальный стол. Всё бесплатно, уровни по 30 секунд, турнир на 8–12 минут. Кнопка «Лобби MTT» — столы, игроки, призы, блайнды, наблюдение за столом.' : 'Не получилось запустить MTT: ' + JSON.stringify(r),
          reply_markup: { inline_keyboard: [[{ text: '🧪 Лобби MTT', web_app: { url: PLAY.replace(/\/play\/.*$/, '/play/tavern-po4zvhf6/mtt.html?tid=test') } }], [{ text: '🧪 Тестовый турнир', web_app: { url: PLAY + '?menu=sat' } }]] } });
        return call('sendMessage', { chat_id: m.chat.id, text: r && r.ok ? '🧪 Тестовый турнир пересоздан. Жми кнопку, затем «Сесть и играть»: три бота, ход 10 с, блайнды растут каждые 45 с, турнир на 3–8 минут. Бесплатно. Мультистоловой: /testtour mtt (20 ботов).' : 'Не получилось пересоздать тест: ' + JSON.stringify(r),
          reply_markup: { inline_keyboard: [[{ text: '🧪 Тестовый турнир', web_app: { url: PLAY + '?menu=sat' } }]] } });
      }
      if (t.startsWith('/stage') && ['<ADMIN_TG_ID>','<ADMIN_TG_ID>','446223925'].includes(String(m.from.id))) {   // 10.12: тестовые версии (зал Олега) для админов
        const base = PLAY.replace(/\/play\/.*$/, '/play/');
        return call('sendMessage', { chat_id: m.chat.id, text: '🧪 Тестовые версии Crown Cards (видят только админы):\n• Игра с залом столов — первый экран зал, стол выбирается свайпом\n• Столы под фонарём — отдельный вход Олега',
          reply_markup: { inline_keyboard: [[{ text: '🧪 Игра с залом столов', web_app: { url: base + 'cc-stage-v4n8.html' } }], [{ text: '🏮 Столы под фонарём', web_app: { url: base + 'hall-k7r2xq9m/' } }]] } });
      }
      if (t.startsWith('/start') || t.startsWith('/rules') || t.startsWith('/play')) {
        // Вход по «Старт»: регистрируем игрока и засчитываем приглашение сразу, ещё до открытия стола.
        let hello = '';
        if (t.startsWith('/start')) {
          const code = (m.text.trim().split(/\s+/)[1] || '');
          const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') || m.from.username || 'Игрок';
          const r = await cc('/api/internal/start', { uid: String(m.from.id), name, code, lang });
          if (r && r.attached) hello = trf(lang, 'Вы пришли по приглашению: {name}. Добро пожаловать!', { name: r.inviterName || '' }) + '\n\n';
        }
        const kb = keyboard(lang);
        let sent = false;
        if (t.startsWith('/start')) {   // START-ART: картинка только на /start; /rules и /play как были
          kb.inline_keyboard[0][0].text = '▶️ ' + START_PLAY[lang];
          kb.inline_keyboard.push(tgLinks(lang));
          sent = await sendStartArt(m.chat.id, lang === 'ru' || lang === 'uk' ? 'ru' : 'en', hello + tr(lang, WELCOME), kb);   // START-ART: две картинки
        }
        if (!sent) await call('sendMessage', {
          chat_id: m.chat.id, text: hello + tr(lang, WELCOME), reply_markup: kb,
          disable_web_page_preview: true,
        });
        // Кнопка меню у чата — тоже на языке игрока.
        await call('setChatMenuButton', {
          chat_id: m.chat.id, menu_button: { type: 'web_app', text: tr(lang, 'Играть'), web_app: { url: PLAY } },
        });
      }
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
