// Оплата паков в GRAM.
//
// Ключей от кошелька здесь нет и быть не должно: мы только СМОТРИМ входящие
// переводы на адрес получателя и по ним выдаём товар. Никаких отправок отсюда.
//
// Два правила, ради которых всё и написано:
// 1) Выдача идёт от факта в цепочке, а не от нажатия кнопки в клиенте.
// 2) Каждая транзакция обрабатывается ровно один раз: ключ по lt и хэшу.

import fs from 'fs';
import * as store from './store.mjs';
import * as coll from './collection.mjs';
import * as notify from './notify.mjs';
import * as season from './season.mjs';
import * as progress from './progress.mjs';

function readEnv(p) {
  const out = {};
  try {
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].trim();
    }
  } catch (e) { /* файла может не быть до настройки */ }
  return out;
}

const CFG = readEnv('/root/.secrets/crowncards-pay.env');
export const RECV = CFG.RECV_ADDRESS || '';
// 12.12.2026, слово владельца: новые счета идут на приёмный кошелёк с ключом на сервере (crownminer на 89,
// server/recvsplit.mjs: 25% на выкуп CROWN и сжигание, остальное в казну короля). Прежние адреса (RECV_LEGACY через
// запятую) тоже смотрим: уже выставленные счета и сохранённые переводы должны засчитываться.
const LEGACY = String(CFG.RECV_LEGACY || '').split(',').map((s) => s.trim()).filter((s) => s && s !== RECV);
const KEY = CFG.TONCENTER_API_KEY || '';
const OWNER_ID = '<ADMIN_TG_ID>';
const TEAM_IDS = ['<ADMIN_TG_ID>', '<ADMIN_TG_ID>', '446223925'];
const BOT = (() => {
  try {
    return (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8')
      .match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1] || '';
  } catch (e) { return ''; }
})();

export const ready = () => Boolean(RECV && KEY);

async function alertOwner(text) {
  if (!BOT) return;
  try {
    for (const chat_id of TEAM_IDS) {   // RIGHTS-20261204: оповещение всем троим
      await fetch('https://api.telegram.org/bot' + BOT + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id, text }),
      }).catch(() => {});
    }
  } catch (e) { /* уведомление не должно ронять приём оплаты */ }
}

// ── счета ────────────────────────────────────────────────────────────────────
const CODE = 'ACDEFGHJKLMNPQRTUVWXY3479';
function invId() {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE[Math.floor(Math.random() * CODE.length)];
  return s;
}

// Счёт выставляется и на пак, и на вход в турнир: механика одна, разное только
// то, что выдаётся после оплаты.
export function createInvoice(uid, kind, ref) {
  if (!ready()) return { error: 'Приём оплаты ещё не настроен' };
  let gram = 0, title = '';
  if (kind === 'entry') {
    gram = season.T.entryGram;
    title = 'Вход в турнир';
  } else {
    const pack = coll.packByName(ref);
    if (!pack) return { error: 'Такого пака нет' };
    if (!pack.priceGram) return { error: 'Этот пак бесплатный' };
    gram = pack.priceGram;
    title = ref;
  }

  const invoices = store.invoices();
  // Незакрытый счёт на то же самое не плодим: игрок мог просто вернуться назад.
  for (const [id, v] of Object.entries(invoices)) {
    if (v.uid === uid && v.kind === kind && v.pack === ref && v.status === 'new'
      && Date.now() - v.at < 30 * 60 * 1000) return invoiceView(id, v);
  }
  const id = invId();
  const v = { uid, kind: kind || 'pack', pack: ref, title, gram, at: Date.now(), status: 'new' };
  invoices[id] = v;
  store.touch(); store.save();
  return invoiceView(id, v);
}

// Подпись перевода в кошельке (12.12): понятный текст, номер счёта хвостом. Разбор ищет CC-XXXXXX в любом месте, старый «CC-…» принимается.
export const invoiceComment = (kind, id) => `Crown Cards: ${kind === 'entry' ? 'tournament entry' : 'card pack'} · CC-${id}`;
function invoiceView(id, v) {
  const comment = invoiceComment(v.kind, id);
  const nano = String(Math.round(v.gram * 1e9));
  return {
    id, pack: v.pack, kind: v.kind || 'pack', title: v.title || v.pack,
    gram: v.gram, status: v.status, address: RECV, comment,
    // Ссылка открывает кошелёк с уже заполненными полями: меньше шансов
    // ошибиться в сумме или потерять комментарий.
    link: 'ton://transfer/' + RECV + '?amount=' + nano + '&text=' + encodeURIComponent(comment),
  };
}

export function invoiceStatus(uid, id) {
  const v = store.invoices()[id];
  if (!v || v.uid !== uid) return { error: 'Счёт не найден' };
  return invoiceView(id, v);
}

// ── наблюдатель за входящими ─────────────────────────────────────────────────
async function fetchTxs(address) {
  const u = 'https://toncenter.com/api/v2/getTransactions?address=' + encodeURIComponent(address)
    + '&limit=30&archival=true&api_key=' + KEY;
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  const d = await r.json();
  if (!d || !d.ok || !Array.isArray(d.result)) throw new Error('toncenter не ответил');
  return d.result;
}

// Все адреса приёма; от старых к новым в пределах адреса. Сбой по одному адресу не мешает остальным.
async function fetchAllTxs() {
  const out = [];
  let failed = 0;
  for (const address of [...LEGACY, RECV]) {
    try { out.push(...(await fetchTxs(address)).slice().reverse()); }
    catch (e) { failed += 1; console.error('[оплата] наблюдатель', address.slice(0, 8) + ':', e.message); }
  }
  if (failed === LEGACY.length + 1) throw new Error('не отвечает ни по одному адресу');
  return out;
}

function commentOf(tx) {
  const m = tx.in_msg || {};
  return String(m.message || (m.msg_data && m.msg_data.text) || '').trim();
}

let busy = false;
export async function watch() {
  if (busy || !ready()) return;
  busy = true;
  try {
    const txs = await fetchAllTxs();
    const seen = store.processedTx();
    const invoices = store.invoices();
    // От старых к новым, чтобы порядок выдачи совпадал с порядком оплат.
    for (const tx of txs) {
      const key = String(tx.transaction_id && tx.transaction_id.lt) + ':'
        + String(tx.transaction_id && tx.transaction_id.hash).slice(0, 16);
      if (seen[key]) continue;
      seen[key] = 1;
      store.touch();

      const m = tx.in_msg;
      if (!m || !m.source) continue;                       // исходящие не наши
      const gram = Number(m.value || 0) / 1e9;
      if (gram < 0.01) continue;                           // пыль и газ мимо
      const comment = commentOf(tx);
      const id = (comment.match(/CC-([A-Z0-9]{6})/i) || [])[1];
      const v = id ? invoices[id.toUpperCase()] : null;

      if (!v) {
        // На этот адрес капает и выручка Crownville, поэтому молчим про всё
        // чужое. Тревожим владельца, только если платил игрок с привязанным
        // кошельком: такой перевод наверняка предназначался картам.
        const payer = store.byWallet(m.source);
        if (payer) {
          await alertOwner('Карты: игрок ' + payer + ' прислал ' + gram
            + ' GRAM без опознанного счёта.\nКомментарий: ' + (comment || 'пусто')
            + '\nКошелёк: ' + m.source + '\nПак не выдан, нужно разобраться вручную.');
        }
        continue;
      }
      if (v.status === 'paid') continue;                   // повтор по тому же счёту
      if (gram + 1e-6 < v.gram) {
        v.status = 'short';
        v.paidGram = gram;
        await alertOwner('Карты: недоплата по счёту ' + id + '. Пришло ' + gram
          + ' GRAM, нужно ' + v.gram + '. Пак НЕ выдан. Кошелёк: ' + m.source);
        continue;
      }
      v.status = 'paid';
      v.paidGram = gram;
      v.txKey = key;
      v.paidAt = Date.now();
      progress.refPaid(v.uid, gram);
      if (v.kind === 'entry') {
        season.addEntry(v.uid, gram);
        notify.send(v.uid, notify.tr(v.uid, 'Вход в турнир оплачен. Играйте партии с людьми: победа даёт {w} очка, сыгранная партия {l}.',
          { w: season.T.winPoints, l: season.T.lossPoints })).catch(() => {});
      } else {
        coll.grantPack(v.uid, v.pack, 'paid');
        notify.packPaid(v.uid, v.pack).catch(() => {});
      }
      console.log('[оплата]', v.uid, v.pack, gram, 'GRAM, счёт', id);
    }
    store.save();
  } catch (e) {
    console.error('[оплата] наблюдатель:', e.message);
  } finally { busy = false; }
}

if (ready()) {
  setInterval(() => { watch().catch(() => {}); }, 20000).unref();
  console.log('приём оплаты включён, адрес', RECV);
} else {
  console.log('приём оплаты выключен: не настроен адрес или ключ сети');
}
