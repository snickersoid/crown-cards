// Уведомления игрокам через бота.
//
// Без них асинхронная игра невозможна: ход даётся 90 секунд, и человек обязан
// узнать о нём, не сидя в приложении.
//
// Два правила: пишем ТОЛЬКО участникам партии и только по делу. Никаких
// рассылок отсюда не делается, и молчим, если игрок только что был в игре.

import fs from 'fs';

const TOKEN = (() => {
  try {
    return (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8')
      .match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1] || '';
  } catch (e) { return ''; }
})();
const PLAY = 'https://cards.46-224-71-29.sslip.io/play/';

// Гость опознан ключом браузера, писать ему некуда: у него нет чата.
const isTg = (uid) => /^\d+$/.test(String(uid || ''));

async function send(uid, text, withButton, markup) {
  if (!TOKEN || !isTg(uid)) return false;
  try {
    const body = {
      chat_id: String(uid), text, disable_web_page_preview: true,
    };
    if (markup) body.reply_markup = markup;
    else if (withButton) {
      body.reply_markup = { inline_keyboard: [[{ text: tr(uid, 'Открыть стол'), web_app: { url: PLAY } }]] };
    }
    const r = await fetch('https://api.telegram.org/bot' + TOKEN + '/sendMessage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    return Boolean(j && j.ok);
  } catch (e) { return false; }
}

// ── язык игрока ─────────────────────────────────────────────────────────────
// Стол присылает выбранный язык с каждым запросом (X-Lang), запоминаем его,
// чтобы бот писал на том же языке. Словари общие со столом: web/i18n/<язык>.json,
// ключ — русская фраза, {x} — подстановки.
const LANG_OK = ['ru', 'en', 'uk', 'es', 'pt', 'de', 'tr', 'ar', 'zh', 'ja', 'ko', 'hi', 'id', 'vi'];
const LANG_FILE = new URL('./data/langs.json', import.meta.url);
let LANGS = {};
try { LANGS = JSON.parse(fs.readFileSync(LANG_FILE, 'utf8')); } catch (e) { LANGS = {}; }
let saveT = null;

export function rememberLang(uid, lang) {
  lang = String(lang || '').slice(0, 2).toLowerCase();
  if (!isTg(uid) || !LANG_OK.includes(lang) || LANGS[uid] === lang) return;
  LANGS[uid] = lang;
  clearTimeout(saveT);
  saveT = setTimeout(() => fs.writeFile(LANG_FILE, JSON.stringify(LANGS), () => {}), 3000);
}

const DICTS = {};
function dict(lang) {
  if (lang === 'ru') return {};
  if (!DICTS[lang]) {
    try { DICTS[lang] = JSON.parse(fs.readFileSync(new URL('./web/i18n/' + lang + '.json', import.meta.url), 'utf8')); }
    catch (e) { DICTS[lang] = {}; }
  }
  return DICTS[lang];
}

export function tr(uid, key, v) {
  let s = dict(LANGS[uid] || 'ru')[key] || key;
  if (v) s = s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
  return s;
}

export function matchFound(uid, foeName) {
  return send(uid, tr(uid, 'Соперник найден: {name}. Партия началась, ход даётся 90 секунд.', { name: foeName }), true);
}

export function yourTurn(uid, foeName, secondsLeft) {
  return send(uid, tr(uid, '{name} сходил. Ваш ход, осталось около {s} секунд.',
    { name: foeName, s: Math.max(1, Math.round(secondsLeft)) }), true);
}

export function matchOver(uid, won, wins, losses) {
  return send(uid, tr(uid, won ? 'Вы выиграли партию. Счёт в матче {w}:{l}.' : 'Партия проиграна. Счёт в матче {w}:{l}.',
    { w: wins, l: losses }), true);
}

export function packPaid(uid, packName) {
  return send(uid, tr(uid, 'Оплата получена. Пак «{p}» лежит в сундуке.', { p: tr(uid, packName) }), true);
}

// язык игрока для бота (субботний турнир)
export function langOf(uid) { return LANGS[uid] || ''; }

export { send };
