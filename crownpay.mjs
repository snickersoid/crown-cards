// CrownPay — пополнение баланса CROWN в Турнире Короны, как в Basilisk и Crownville.
//
// Схема общая для игр экосистемы: игрок выбирает сумму и чем платить (CROWN или GRAM),
// счёт выставляет хаб Crown Miner (комментарий «CP cc q<qid> #<uid>»), игрок подтверждает
// перевод в своём кошельке через TON Connect, хаб видит оплату и зовёт наш /fulfil —
// зачисляем ровно сумму счёта в CROWN на баланс игрока.
//
// Ключей от кошельков здесь нет: игра только выставляет счета и принимает подтверждение
// хаба по общему ключу CrownPay. Деньги идут на адрес хаба, не через нас.

import fs from 'fs';
import * as store from './store.mjs';
import * as notify from './notify.mjs';
import * as progress from './progress.mjs';

function readEnv(p) {
  const out = {};
  try {
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].trim();
    }
  } catch (e) { /* ключа может не быть до настройки */ }
  return out;
}
// CROWNPAY_ENV — только для песочницы (тестовый ключ и макет хаба вместо настоящих).
const KEY = readEnv(process.env.CROWNPAY_ENV || '/root/.secrets/crownpay.env').CROWNPAY_KEY || '';
const HUB = (process.env.CROWNPAY_HUB || 'https://test.crownville.online/cmapi').replace(/\/$/, '');
const CALLBACK = process.env.CROWNPAY_CALLBACK || 'https://cards.crownville.online/api/crownpay/fulfil';
export const MIN_CROWN = 10, MAX_CROWN = 200000;

export const ready = () => Boolean(KEY);

let rate = { v: 0, ts: 0 };
// Курс CROWN за 1 GRAM — с хаба, раз в минуту.
export async function getRate() {
  if (Date.now() - rate.ts < 60000 && rate.v > 0) return rate.v;
  try {
    const r = await fetch(HUB + '/api/crownpay/rate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: '{}', signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    if (j && j.ok && Number(j.crownPerGram) > 0) rate = { v: Number(j.crownPerGram), ts: Date.now() };
  } catch (e) { console.warn('[crownpay] курс:', e.message); }
  return rate.v;
}

// Цена в CROWN для товара, который стоит priceGram GRAM.
export async function crownPrice(priceGram) {
  const r = await getRate();
  return r > 0 ? Math.ceil(priceGram * r) : 0;
}

// Счёт на пополнение. crown — сколько CROWN зачислить; pay — чем платит игрок.
export async function quote(uid, crown, pay, wallet, purpose) {
  if (!ready()) return { error: 'Пополнение ещё не настроено' };
  if (!/^\d{5,}$/.test(String(uid))) return { error: 'Пополнять можно, только зайдя через Телеграм' };
  crown = Math.round(Number(crown) || 0);
  if (crown < MIN_CROWN || crown > MAX_CROWN) return { error: 'Неверная сумма' };
  pay = pay === 'crown' ? 'crown' : 'gram';
  if (pay === 'crown' && !wallet) return { error: 'Подключите кошелёк' };
  const r = await getRate();
  if (!(r > 0)) return { error: 'Курс CROWN недоступен, попробуйте позже' };
  const gram = Math.max(0.01, +(crown / r).toFixed(4));
  let q;
  try {
    const res = await fetch(HUB + '/api/crownpay/quote', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CrownPay-Key': KEY },
      body: JSON.stringify({ game: 'cc', uid: String(uid), gram, pay, wallet: String(wallet || ''), kind: 'topup', id: 'crown',
        title: purpose === 'sat' ? 'Crown Cards: ' + crown + ' CROWN для покерного турнира 23.12' : 'Crown Cards: пополнение ' + crown + ' CROWN', callback: CALLBACK }),
      signal: AbortSignal.timeout(15000),
    });
    q = await res.json();
  } catch (e) { return { error: 'Платёжный хаб не отвечает' }; }
  if (!q || !q.ok) {
    console.warn('[crownpay] хаб отказал:', uid, q && (q.error + ' ' + (q.detail || '')));
    return { error: 'Платёжный хаб отказал, попробуйте позже' };
  }
  const cp = store.crownpay();
  cp.pending[q.qid] = { uid: String(uid), crown: q.crown, gram: q.gram, pay, at: Date.now() };
  store.touch(); store.save();
  console.log('[crownpay] счёт', q.qid, uid, q.crown, 'CROWN, платит', pay);
  // Сумма к оплате: в CROWN — q.crown, в GRAM — q.gram. to/amount/payload — сообщение для TON Connect.
  return { ok: true, qid: q.qid, crown: q.crown, gram: q.gram, pay, to: q.to, amount: q.amount, payload: q.payload, comment: q.comment };
}

export function status(uid, qid) {
  const cp = store.crownpay();
  const d = cp.done[qid];
  if (d) return d.uid === String(uid) ? { ok: true, paid: true, crown: d.crown, balance: balance(uid) } : { error: 'Счёт не найден' };
  const p = cp.pending[qid];
  if (!p || p.uid !== String(uid)) return { error: 'Счёт не найден' };
  return { ok: true, paid: false };
}

// Вызов хаба по ключу CrownPay (вывод CROWN, withdraw.mjs). Ответ {status, j}; status 0 — связи нет.
export async function hubPost(pathname, body) {
  if (!KEY) return { status: 0, err: 'no_key', j: {} };
  try {
    const r = await fetch(HUB + pathname, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CrownPay-Key': KEY },
      body: JSON.stringify(body || {}), signal: AbortSignal.timeout(150000) });
    let j = null;
    try { j = await r.json(); } catch (e) { /* ответил не хаб (прокси) */ }
    return { status: r.status, j: j || {} };
  } catch (e) { return { status: 0, err: e.message, j: {} }; }
}

export function balance(uid) { return Math.round((store.player(String(uid)).crown || 0) * 100) / 100; }

// Подтверждение от хаба. Идемпотентно по qid: повтор не зачисляет второй раз.
export function fulfil(headers, b) {
  if (!KEY || headers['x-crownpay-key'] !== KEY) return { status: 403, body: { ok: false, error: 'forbidden' } };
  b = b || {};
  const qid = String(b.qid || ''), uid = String(b.uid || '');
  if (!qid || !/^\d{5,}$/.test(uid)) return { status: 400, body: { ok: false, error: 'bad_body' } };
  const cp = store.crownpay();
  if (cp.done[qid]) return { status: 200, body: { ok: true, dup: true } };
  const pend = cp.pending[qid];
  if (pend && pend.uid !== uid) return { status: 400, body: { ok: false, error: 'uid_mismatch' } };
  const crown = Math.round(Number((pend && pend.crown) || b.crown || 0) * 100) / 100;
  if (!(crown > 0)) return { status: 400, body: { ok: false, error: 'bad_amount' } };
  const p = store.player(uid);
  p.crown = Math.round(((p.crown || 0) + crown) * 100) / 100;
  p.depCrown = Math.round(((p.depCrown || 0) + crown) * 100) / 100;
  p.deps = (p.deps || 0) + 1;
  cp.done[qid] = { uid, crown, gram: Number(b.gram) || (pend && pend.gram) || 0, payIn: String(b.payIn || ''), paid: b.paid, at: Date.now() };
  delete cp.pending[qid];
  store.touch(); store.save();
  progress.refDeposit(uid, crown);
  notify.send(uid, notify.tr(uid, 'Баланс пополнен: +{n} CROWN.', { n: crown })).catch(() => {});
  console.log('[crownpay] ✅', uid, '+' + crown, 'CROWN, оплата', b.paid, String(b.payIn || '').toUpperCase(), 'счёт', qid);
  return { status: 200, body: { ok: true, credited: crown } };
}

// Списание с баланса (покупка в игре). Возвращает false, если не хватает.
export function spend(uid, crown) {
  const p = store.player(String(uid));
  if ((p.crown || 0) + 1e-9 < crown) return false;
  store.useBonus(p, crown);
  p.crown = Math.round(((p.crown || 0) - crown) * 100) / 100;
  p.spentCrown = Math.round(((p.spentCrown || 0) + crown) * 100) / 100;
  store.touch(); store.save();
  return true;
}
