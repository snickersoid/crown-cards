// Покер на CROWN (07.12.2026, решение Олега): столы людей на монету CROWN.
// Деньги игроков: за стол берётся только выводимый CROWN (без подарочных), он уходит с баланса «на стол»
// и записан в store.crownpay().pokerEsc[uid] — сколько у игрока лежит за столом после последней раздачи.
// Встал / вылетел / стол закрылся — стек возвращается на баланс. Перезапуск сервиса — при старте всем
// возвращается записанное (раздача, шедшая в момент падения, не засчитывается). Комиссия — 5% выигрыша,
// пишется в crownpay.feeTotal и crownpay.pokerFees, как комиссия ставок Турнира. Журнал — logs/crown-poker.jsonl.
import fs from 'fs';
import * as store from './store.mjs';

export const BLINDS = [1, 5, 25];          // малый блайнд, CROWN; большой вдвое; за стол — от 10 до 100 больших
export const RAKE = 0.05;
const r2 = (x) => Math.round(x * 100) / 100;
const LOG = new URL('./logs/crown-poker.jsonl', import.meta.url);
function log(rec) { try { fs.mkdirSync(new URL('./logs/', import.meta.url), { recursive: true }); fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...rec }) + '\n'); } catch (e) {} }
const esc = () => { const cp = store.crownpay(); return (cp.pokerEsc = cp.pokerEsc || {}); };

export const ok = (uid) => /^\d{5,}$/.test(String(uid));       // только игроки Telegram
export function free(uid) { return ok(uid) ? Math.floor(store.withdrawable(store.player(String(uid)))) : 0; }
export function sameOwner(a, b) {
  const wa = store.player(String(a)).wallet, wb = store.player(String(b)).wallet;
  return Boolean(wa && wb && wa === wb);
}
// сесть за стол: берём до want, но не меньше min; 0 — не хватает
export function sit(uid, want, min) {
  const k = String(uid), have = free(k), amt = Math.min(have, Math.floor(want));
  if (!ok(k) || amt < min || esc()[k]) return 0;
  const p = store.player(k);
  p.crown = r2((p.crown || 0) - amt);
  esc()[k] = amt;
  store.touch(); store.save();
  log({ op: 'sit', uid: k, amt });
  return amt;
}
// после раздачи: за столом у игрока теперь stack
export function sync(uid, stack) { const k = String(uid); if (esc()[k] == null) return; esc()[k] = Math.max(0, Math.floor(stack)); store.touch(); }
// встал из-за стола: стек — на баланс
export function stand(uid, stack) {
  const k = String(uid);
  if (esc()[k] == null) return;
  const amt = Math.max(0, Math.floor(stack)), p = store.player(k);
  p.crown = r2((p.crown || 0) + amt);
  delete esc()[k];
  store.touch(); store.save();
  log({ op: 'stand', uid: k, amt });
}
// комиссия с выигрыша
export function fee(amt, table) {
  const f = Math.floor(amt * RAKE);
  if (f > 0) {
    const cp = store.crownpay();
    cp.feeTotal = r2((cp.feeTotal || 0) + f);
    (cp.pokerFees = cp.pokerFees || []).push({ at: Date.now(), table, win: amt, fee: f });
    if (cp.pokerFees.length > 5000) cp.pokerFees.splice(0, cp.pokerFees.length - 5000);
    store.touch();
  }
  return f;
}
// при запуске сервиса: всё, что числилось за столами, — обратно на балансы
export function restore() {
  const e = esc(), ids = Object.keys(e);
  for (const k of ids) { const p = store.player(k); p.crown = r2((p.crown || 0) + (e[k] || 0)); log({ op: 'restore', uid: k, amt: e[k] }); delete e[k]; }
  if (ids.length) { store.touch(); store.save(); }
  return ids.length;
}
