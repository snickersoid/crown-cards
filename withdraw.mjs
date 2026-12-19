// Вывод CROWN из Crown Cards на кошелёк игрока через хаб CrownPay (владелец, «да» 04.11.2026).
//
// ПРАВИЛА (менять лимиты и правила — ТОЛЬКО по слову владельца):
// - выводим только на кошелёк, привязанный к аккаунту; после смены кошелька вывод закрыт на сутки;
// - минимум 50 CROWN за заявку, комиссия 5% (остаётся на кошельке платформы, как комиссия вывода Basilisk);
// - автоматически, пока сумма заявок игрока за 24 часа (с этой) не больше 4 000 CROWN; сверх — ручное
//   подтверждение владельцем/админом (кнопки в @CrownCards_game или /api/internal/wd/act);
// - выводятся только CROWN с пополнений и выигрышей; подарочные/бонусные (p.crownBonus) не выводятся
//   и тратятся первыми (store.useBonus). Любой подарок CROWN начислять ТОЛЬКО через grantBonus().
// - сумма списывается с баланса сразу и синхронно вместе с созданием заявки (без await между проверкой
//   и списанием), одна открытая заявка на игрока, не чаще одной в минуту; при отказе/ошибке — возврат.
// - платит хаб (POST /api/crownpay/payout, game 'cc', ref 'wd<id>'): хаб идемпотентен по ref, повторный
//   вызов второй перевод не делает. Перед повторной попыткой сверяемся с /api/crownpay/payout-status.
//   Неясный исход (хаб сказал «отправка не подтверждена») — статус check: только человек, без автоповтора.
//
// СТОП-КРАН: файл data/WITHDRAW_OFF — новые заявки не принимаются и отправка стоит (очередь ждёт).
//            файл data/WITHDRAW_MANUAL — все новые заявки только на ручное подтверждение.
// Журнал: data/withdraw-log.jsonl (каждое изменение заявки), заявки — players.json → crownpay.wd.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as store from './store.mjs';
import * as notify from './notify.mjs';
import * as crownpay from './crownpay.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OFF_FILE = path.join(HERE, 'data', 'WITHDRAW_OFF');
const MANUAL_FILE = path.join(HERE, 'data', 'WITHDRAW_MANUAL');
const LOG_FILE = path.join(HERE, 'data', 'withdraw-log.jsonl');

export const MIN = 50;              // минимум за заявку, CROWN
export const FEE = 0.05;            // комиссия вывода
export const AUTO_DAY = 4000;       // автоматически до стольких CROWN за 24 часа на игрока
export const MAX_ONE = 60000;       // потолок одной заявки (как в Basilisk)
const COOLDOWN_MS = 60 * 1000;      // не чаще одной заявки в минуту
const WALLET_HOLD_MS = 24 * 3600 * 1000;   // после смены кошелька
export const ADMINS = ['<ADMIN_TG_ID>', '<ADMIN_TG_ID>'];   // владелец, Олег: подтверждают ручные заявки
const DRY = process.env.WD_DRY === '1';             // песочница: хаб не зовём, перевод не делаем
const QUIET = DRY || process.env.WD_QUIET === '1';  // песочница: владельцу не пишем

const r2 = (x) => Math.round(x * 100) / 100;
const OPEN = ['queued', 'sending', 'review', 'check'];
const DEAD = ['rejected', 'cancelled', 'failed'];

export const isOff = () => fs.existsSync(OFF_FILE);
export const isManual = () => fs.existsSync(MANUAL_FILE);

function W() {
  const cp = store.crownpay();
  if (!cp.wd) cp.wd = { seq: 0, list: {}, feeTotal: 0, sentTotal: 0, pauseUntil: 0 };
  return cp.wd;
}

function journal(ev, rec, extra) {
  const line = { at: new Date().toISOString(), ev, id: rec && rec.id, uid: rec && rec.uid, amount: rec && rec.amount,
    send: rec && rec.send, status: rec && rec.status, to: rec && rec.to, ...(extra || {}) };
  try { fs.appendFileSync(LOG_FILE, JSON.stringify(line) + '\n'); } catch (e) { console.error('[вывод] журнал:', e.message); }
  if (rec) { (rec.ev = rec.ev || []).push([Date.now(), ev, extra ? JSON.stringify(extra).slice(0, 200) : '']); if (rec.ev.length > 40) rec.ev.splice(0, rec.ev.length - 40); }
  console.log('[вывод]', ev, rec ? '#' + rec.id + ' ' + rec.uid + ' ' + rec.amount + ' → ' + rec.send + ' CROWN ' + rec.status : '', extra ? JSON.stringify(extra).slice(0, 200) : '');
}

function holdUntil(p) {
  const t = Number(p.walletChangedAt || 0);
  return t ? t + WALLET_HOLD_MS : 0;
}

// Сумма заявок игрока за 24 часа, кроме отменённых/отклонённых/неудачных.
function daySum(uid, exceptId) {
  const since = Date.now() - 24 * 3600 * 1000;
  let s = 0;
  for (const w of Object.values(W().list)) {
    if (w.uid !== uid || w.id === exceptId || DEAD.includes(w.status) || w.at < since) continue;
    s += w.amount;
  }
  return r2(s);
}

const pub = (w) => ({ id: w.id, amount: w.amount, fee: w.fee, send: w.send, status: w.status, at: w.at,
  doneAt: w.doneAt || null, to: w.to, link: w.status === 'sent' ? 'https://tonviewer.com/' + w.to : null });

export function info(uid) {
  uid = String(uid);
  const p = store.player(uid);
  const list = Object.values(W().list).filter((w) => w.uid === uid).sort((a, b) => b.at - a.at).slice(0, 10).map(pub);
  const used = daySum(uid);
  return {
    enabled: !isOff(), ready: crownpay.ready() && /^\d{5,}$/.test(uid),
    balance: crownpay.balance(uid), withdrawable: store.withdrawable(p), bonus: r2(Math.min(p.crownBonus || 0, p.crown || 0)),
    min: MIN, max: MAX_ONE, fee: FEE, autoDay: AUTO_DAY, dayUsed: used, autoLeft: r2(Math.max(0, AUTO_DAY - used)),
    wallet: p.wallet || '', holdUntil: holdUntil(p) > Date.now() ? holdUntil(p) : 0,
    open: list.some((w) => OPEN.includes(w.status)), list,
  };
}

// Заявка на вывод. Всё до записи — синхронно: Node не переключится на другой запрос посреди списания.
export function request(uid, amount) {
  uid = String(uid);
  if (isOff()) return { error: 'Вывод временно выключен' };
  if (!crownpay.ready()) return { error: 'Вывод ещё не настроен' };
  if (!/^\d{5,}$/.test(uid)) return { error: 'Выводить можно, только зайдя через Телеграм' };
  const p = store.player(uid);
  if (p.banned || p.withdrawBlocked) return { error: 'Вывод для этого аккаунта закрыт' };
  if (!p.wallet || !store.walletRaw(p.wallet)) return { error: 'Сначала привяжите кошелёк' };
  const now = Date.now();
  if (holdUntil(p) > now) return { error: 'Кошелёк недавно сменён: вывод на него откроется через сутки после смены' };
  amount = Math.floor((Number(amount) || 0) * 100) / 100;
  if (!(amount > 0)) return { error: 'Неверная сумма' };
  if (amount < MIN) return { error: 'Минимальный вывод 50 CROWN' };
  if (amount > MAX_ONE) return { error: 'Слишком большая сумма за один раз' };
  const w = W();
  if (Object.values(w.list).some((x) => x.uid === uid && OPEN.includes(x.status))) return { error: 'Дождитесь, пока пройдёт прошлая заявка на вывод' };
  if (p.lastWdAt && now - p.lastWdAt < COOLDOWN_MS) return { error: 'Не чаще одной заявки в минуту' };
  if (amount > store.withdrawable(p) + 1e-9) return { error: 'Столько вывести нельзя: доступно меньше' };

  const fee = r2(amount * FEE), send = r2(amount - fee);
  const before = daySum(uid);
  const manual = isManual() || before + amount > AUTO_DAY;
  p.crown = r2((p.crown || 0) - amount);
  p.lastWdAt = now;
  const id = (w.seq = (w.seq || 0) + 1);
  const rec = { id, uid, name: p.name || '', amount, fee, send, to: p.wallet, at: now, tries: 0, nextAt: 0,
    status: manual ? 'review' : 'queued', auto: !manual, why: manual ? (isManual() ? 'manual_mode' : 'over_day') : '', dayBefore: before };
  w.list[id] = rec;
  store.touch(); store.save();
  journal('create', rec, { dayBefore: before });
  if (manual) askAdmins(rec, 'review');
  else setTimeout(tick, 200);
  return { ok: true, id, status: rec.status, amount, fee, send, balance: crownpay.balance(uid), withdrawable: store.withdrawable(p) };
}

function refund(rec, status, why) {
  if (OPEN.indexOf(rec.status) < 0) return false;   // уже закрыта — второй раз не возвращаем
  const p = store.player(rec.uid);
  p.crown = r2((p.crown || 0) + rec.amount);
  rec.status = status; rec.doneAt = Date.now(); rec.err = why || rec.err || '';
  store.touch(); store.save();
  journal(status, rec, { refund: rec.amount, why });
  return true;
}

// Игрок отменяет заявку, пока она ждёт подтверждения (в отправке отменить нельзя).
export function cancel(uid, id) {
  const rec = W().list[Number(id)];
  if (!rec || rec.uid !== String(uid)) return { error: 'Заявка не найдена' };
  if (rec.status !== 'review') return { error: 'Эту заявку уже нельзя отменить' };
  refund(rec, 'cancelled', 'игрок отменил');
  return { ok: true, balance: crownpay.balance(uid) };
}

// ── отправка через хаб: строго по одной ─────────────────────────────────────
let busy = false;
async function tick() {
  if (busy || isOff()) return;
  const w = W();
  if ((w.pauseUntil || 0) > Date.now()) return;
  const now = Date.now();
  const rec = Object.values(w.list).filter((x) => x.status === 'queued' && (x.nextAt || 0) <= now).sort((a, b) => a.id - b.id)[0];
  if (!rec) return;
  busy = true;
  try { await sendOne(rec); } catch (e) { console.error('[вывод] сбой отправки #' + rec.id + ':', e.message); rec.status = 'queued'; rec.nextAt = Date.now() + 120000; store.touch(); store.save(); }
  finally { busy = false; }
}
setInterval(() => { tick().catch(() => {}); }, 15000).unref();
export const _tick = tick;   // для проверки в песочнице

// После перезапуска «в отправке» — исход неизвестен: такие заявки сначала сверяются с хабом.
for (const rec of Object.values(W().list)) {
  if (rec.status === 'sending') { rec.status = 'queued'; rec.unsure = true; rec.nextAt = 0; store.touch(); }
}

async function hub(pathname, body) {
  if (DRY) {
    if (pathname.endsWith('payout-status')) return { status: 200, j: { ok: true, found: false } };
    return { status: 200, j: { ok: true, seqno: 'dry', crown: body.crown, dry: true } };
  }
  return crownpay.hubPost(pathname, body);
}

async function sendOne(rec) {
  const ref = 'wd' + rec.id;
  // Повторная попытка: сначала спросить хаб, что стало с прошлой.
  if (rec.tries > 0 || rec.unsure) {
    const st = await hub('/api/crownpay/payout-status', { game: 'cc', ref });
    if (!st.j || st.status !== 200) { rec.nextAt = Date.now() + 120000; store.touch(); return; }
    const s = st.j;
    if (s.found && s.sent) return done(rec, s.seqno, 'сверено с хабом');
    if (s.found && !s.sent && !s.error) { rec.nextAt = Date.now() + 60000; store.touch(); return; }   // хаб ещё отправляет
    if (s.found && s.error && !/low_balance|bounced/.test(String(s.error))) return toCheck(rec, 'хаб: ' + s.error);
    rec.unsure = false;
  }
  rec.status = 'sending'; rec.tries = (rec.tries || 0) + 1; rec.sendAt = Date.now();
  store.touch(); store.save();
  journal('send', rec, { try: rec.tries, dry: DRY || undefined });
  const r = await hub('/api/crownpay/payout', { game: 'cc', uid: rec.uid, ref, wallet: rec.to, crown: rec.send,
    note: 'Crown Cards: CROWN withdrawal #' + rec.id });
  const j = r.j || {};
  if (j.ok) return done(rec, j.seqno, j.already ? 'уже было отправлено' : '');
  const err = String(j.error || r.err || ('http ' + r.status));
  if (r.status === 409) { rec.status = 'queued'; rec.nextAt = Date.now() + 60000; store.touch(); store.save(); return; }
  if (/low_balance|bounced/.test(err)) {
    // На кошельке платформы не хватает CROWN (хаб сам пишет владельцу). Ждём и пробуем снова.
    rec.status = 'queued'; rec.nextAt = Date.now() + 15 * 60000; rec.err = err;
    W().pauseUntil = Date.now() + 15 * 60000;
    store.touch(); store.save();
    journal('wait', rec, { err });
    if (rec.tries >= 12) toCheck(rec, 'долго нет CROWN на кошельке платформы');
    return;
  }
  if (r.status === 400) {
    refund(rec, 'failed', err);
    notify.send(rec.uid, notify.tr(rec.uid, 'Вывод {n} CROWN не прошёл, сумма вернулась на баланс.', { n: rec.amount })).catch(() => {});
    askAdmins(rec, 'failed', err);
    return;
  }
  if (!r.status || !j.error) {
    // Связь с хабом оборвалась (или ответил не хаб, а прокси): исход неизвестен, в следующий раз сначала сверка.
    rec.status = 'queued'; rec.unsure = true; rec.nextAt = Date.now() + 120000; rec.err = err;
    store.touch(); store.save();
    journal('unsure', rec, { err });
    return;
  }
  toCheck(rec, err);
}

function done(rec, seqno, note) {
  if (rec.status === 'sent') return;
  rec.status = 'sent'; rec.seqno = seqno || null; rec.doneAt = Date.now(); rec.err = ''; rec.unsure = false;
  const w = W();
  w.feeTotal = r2((w.feeTotal || 0) + rec.fee);
  w.sentTotal = r2((w.sentTotal || 0) + rec.send);
  const p = store.player(rec.uid);
  p.wdCrown = r2((p.wdCrown || 0) + rec.amount);
  store.touch(); store.save();
  journal('sent', rec, { seqno, note: note || undefined, dry: DRY || undefined });
  notify.send(rec.uid, notify.tr(rec.uid, 'Вывод отправлен: {n} CROWN на ваш кошелёк. Перевод виден в кошельке через минуту-две.', { n: rec.send })).catch(() => {});
}

// Неясный исход: деньги могли уйти. Без человека ни возврата, ни повтора.
function toCheck(rec, why) {
  rec.status = 'check'; rec.err = why;
  store.touch(); store.save();
  journal('check', rec, { why });
  askAdmins(rec, 'check', why);
}

// ── владелец и админы ───────────────────────────────────────────────────────
function askAdmins(rec, kind, why) {
  const head = kind === 'review'
    ? '🪙 Crown Cards: вывод на подтверждение #' + rec.id
    : kind === 'check' ? '⚠️ Crown Cards: вывод #' + rec.id + ' — проверить вручную'
      : '⚠️ Crown Cards: вывод #' + rec.id + ' не прошёл, сумма возвращена игроку';
  const text = head + '\nИгрок: ' + (rec.name || '') + ' (' + rec.uid + ')\nСумма: ' + rec.amount + ' CROWN, к отправке '
    + rec.send + ' CROWN (комиссия ' + rec.fee + ')\nКошелёк: ' + rec.to
    + '\nЗа 24 ч до этой заявки: ' + (rec.dayBefore || 0) + ' CROWN (авто до ' + AUTO_DAY + ')'
    + (kind === 'review' ? '\nПричина: ' + (rec.why === 'manual_mode' ? 'включён ручной режим' : 'больше ' + AUTO_DAY + ' CROWN за сутки') : '')
    + (why ? '\nОшибка: ' + why : '')
    + (kind === 'check' ? '\nСверьте кошелёк получателя в tonviewer: если CROWN пришли — «Уже отправлено», если нет — «Отправить снова» или «Вернуть игроку».' : '');
  const kb = kind === 'review'
    ? [[{ text: '✅ Одобрить', callback_data: 'wd:ok:' + rec.id }, { text: '❌ Отклонить', callback_data: 'wd:no:' + rec.id }]]
    : kind === 'check'
      ? [[{ text: '🔁 Отправить снова', callback_data: 'wd:ok:' + rec.id }], [{ text: '✔️ Уже отправлено', callback_data: 'wd:paid:' + rec.id },
        { text: '↩️ Вернуть игроку', callback_data: 'wd:no:' + rec.id }]]
      : null;
  if (QUIET) { console.log('[вывод][тихо] владельцу:', text.replace(/\n/g, ' | ')); return; }
  for (const a of ADMINS) notify.send(a, text, false, kb ? { inline_keyboard: kb } : null).catch(() => {});
}

// Решение владельца/админа: ok — отправить (review/check), no — отклонить с возвратом, paid — отметить отправленным.
export function act(id, action, by) {
  const rec = W().list[Number(id)];
  if (!rec) return { error: 'Заявка не найдена' };
  by = String(by || '');
  if (!ADMINS.includes(by) && by !== 'cli') return { error: 'нет прав' };
  if (action === 'ok') {
    if (rec.status !== 'review' && rec.status !== 'check') return { error: 'Заявка уже ' + rec.status };
    // Из check повторяем осознанно: хаб снова отправит по тому же ref только если прошлый перевод не засчитан.
    const fromCheck = rec.status === 'check';
    rec.status = 'queued'; rec.nextAt = 0; rec.approvedBy = by; rec.approvedAt = Date.now();
    if (fromCheck) { rec.unsure = false; rec.tries = 0; rec.force = true; }
    store.touch(); store.save();
    journal('approve', rec, { by });
    setTimeout(tick, 200);
    return { ok: true, status: rec.status };
  }
  if (action === 'no') {
    if (rec.status !== 'review' && rec.status !== 'check') return { error: 'Заявка уже ' + rec.status };
    refund(rec, 'rejected', 'отклонил ' + by);
    notify.send(rec.uid, notify.tr(rec.uid, 'Заявка на вывод {n} CROWN отклонена, сумма вернулась на баланс.', { n: rec.amount })).catch(() => {});
    return { ok: true, status: rec.status };
  }
  if (action === 'paid') {
    if (rec.status !== 'check') return { error: 'Заявка уже ' + rec.status };
    done(rec, rec.seqno || null, 'отметил ' + by);
    return { ok: true, status: rec.status };
  }
  return { error: 'неизвестное действие' };
}

export function adminList(all) {
  const w = W();
  const list = Object.values(w.list).filter((x) => all || OPEN.includes(x.status) || Date.now() - x.at < 3 * 86400000)
    .sort((a, b) => b.id - a.id).slice(0, 200);
  return { off: isOff(), manual: isManual(), dry: DRY, feeTotal: w.feeTotal || 0, sentTotal: w.sentTotal || 0, pauseUntil: w.pauseUntil || 0,
    rules: { min: MIN, fee: FEE, autoDay: AUTO_DAY, max: MAX_ONE }, list };
}

// Подарочные CROWN: на баланс, но не к выводу. Единственный правильный способ подарить CROWN.
export function grantBonus(uid, n, why) {
  n = r2(Number(n) || 0);
  if (!(n > 0)) return { error: 'bad_amount' };
  const p = store.player(String(uid));
  p.crown = r2((p.crown || 0) + n);
  p.crownBonus = r2((p.crownBonus || 0) + n);
  store.touch(); store.save();
  journal('bonus', null, { uid: String(uid), n, why: String(why || '') });
  return { ok: true, crown: p.crown, bonus: p.crownBonus };
}
