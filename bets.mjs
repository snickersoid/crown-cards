// Ставки CROWN в партиях с живыми соперниками (Олег, 04.11.2026).
//
// Правила:
// - Столы по анте: 10 / 50 / 100 / 500 CROWN. Анте каждого сразу уходит в банк (списывается с баланса).
// - Между раундами торги, на решение 60 секунд. Первым решает проигравший раунд.
//   «Продолжить» (если ставка не поднята), «Ответить» (уравнять), «Поднять» (не больше банка,
//   не больше своего баланса и баланса соперника), «Сбросить» = отдать партию и весь банк.
//   За один перерыв не больше двух подъёмов (подъём и ответный подъём).
// - Молчание: если ставку подняли — сброс, если нет — продолжить.
// - Победитель забирает банк минус 5% комиссии игры; ничья — банк пополам минус комиссия.
// - Только партии из подбора, только игроки из Телеграма; без ботов и без комнат «с другом по коду»
//   (там проще всего перекачивать CROWN между своими аккаунтами); два аккаунта с одним кошельком
//   за один стол не садятся.

import * as store from './store.mjs';

export const ANTES = [10, 50, 100, 500];
export const BET_MS = 60 * 1000;
export const FEE = 0.05;
const r2 = (x) => Math.round(x * 100) / 100;

export const bal = (uid) => r2(store.player(String(uid)).crown || 0);
function take(uid, amt) {
  const p = store.player(String(uid));
  if ((p.crown || 0) + 1e-9 < amt) return false;
  const bonus = store.useBonus(p, amt);   // подарочные CROWN уходят в банк первыми
  p.crown = r2((p.crown || 0) - amt);
  p.betIn = r2((p.betIn || 0) + amt);
  store.touch();
  return { bonus };
}
function give(uid, amt) {
  const p = store.player(String(uid));
  p.crown = r2((p.crown || 0) + amt);
  p.betOut = r2((p.betOut || 0) + amt);
  store.touch();
}

// Может ли игрок сесть за стол с таким анте.
export function canSit(uid, ante) {
  if (!ante) return true;
  if (!/^\d{5,}$/.test(String(uid))) return false;
  return bal(uid) >= ante;
}
// Один кошелёк — одна сторона стола.
export function sameOwner(a, b) {
  const wa = store.player(String(a)).wallet, wb = store.player(String(b)).wallet;
  return Boolean(wa && wb && wa === wb);
}

// Старт партии со ставкой: оба анте — в банк. false, если кому-то не хватило (тогда никто не платит).
export function open(g, ante) {
  const { a, b } = g.players;
  const ta = take(a, ante);
  if (!ta) return false;
  if (!take(b, ante)) {
    give(a, ante);
    if (ta.bonus) { const pa = store.player(String(a)); pa.crownBonus = r2((pa.crownBonus || 0) + ta.bonus); }
    return false;
  }
  g.stake = { ante, pot: ante * 2, put: { a: ante, b: ante }, paid: false };
  g.st.log.push({ t: 'ante', n: ante, pot: ante * 2 });
  return true;
}

const foeOf = (k) => (k === 'a' ? 'b' : 'a');

// Пределы подъёма для того, кто сейчас решает.
function limits(g, k) {
  const s = g.stake, b = g.bet, foe = foeOf(k);
  const call = b.owed[k];
  const max = Math.floor(Math.min(s.pot + call, bal(g.players[k]) - call, bal(g.players[foe])));
  const min = Math.min(s.ante, Math.max(1, max));
  return { call, min, max: b.raises < 2 ? max : 0 };
}

// Начать торги после раунда: первым решает проигравший раунд (движок уже отдал ему первый ход).
export function startBreak(g) {
  if (!g.stake || g.st.over) return;
  g.bet = { n: g.st.round - 1, toAct: g.st.turn, owed: { a: 0, b: 0 }, raises: 0, acted: { a: false, b: false },
    deadline: Date.now() + BET_MS };
}

function endBreak(g, TURN_MS) {
  g.st.log.push({ t: 'betDone', pot: g.stake.pot });
  g.bet = null;
  g.deadline = Date.now() + TURN_MS;
}

// Ход в торгах. Возвращает текст ошибки или null.
export function act(g, k, m, TURN_MS) {
  const b = g.bet;
  if (!b) return 'Сейчас не время ставок';
  if (b.toAct !== k) return 'Сейчас решает соперник';
  const foe = foeOf(k), s = g.stake, L = limits(g, k);
  const type = String((m && m.act) || '');
  if (type === 'fold') {
    g.st.over = true; g.st.winner = foe;
    g.st.log.push({ t: 'fold', k, pot: s.pot });
    g.bet = null;
    return null;
  }
  if (type === 'check') {
    if (b.owed[k] > 0) return 'Ставку подняли: ответьте, поднимите или сбросьте';
    b.acted[k] = true;
    g.st.log.push({ t: 'betCheck', k });
  } else if (type === 'call') {
    if (!(b.owed[k] > 0)) return 'Отвечать не на что';
    if (!take(g.players[k], b.owed[k])) return 'Не хватает CROWN на балансе';
    s.pot = r2(s.pot + b.owed[k]); s.put[k] = r2(s.put[k] + b.owed[k]);
    g.st.log.push({ t: 'betCall', k, n: b.owed[k], pot: s.pot });
    b.owed[k] = 0; b.acted[k] = true;
  } else if (type === 'raise') {
    const x = Math.floor(Number(m.amount) || 0);
    if (!L.max || L.max < L.min) return 'Поднять больше нельзя';
    if (x < L.min || x > L.max) return 'Неверная сумма';
    const pay = L.call + x;
    if (!take(g.players[k], pay)) return 'Не хватает CROWN на балансе';
    s.pot = r2(s.pot + pay); s.put[k] = r2(s.put[k] + pay);
    b.owed[k] = 0; b.owed[foe] = x; b.raises++;
    b.acted[k] = true; b.acted[foe] = false;
    g.st.log.push({ t: 'betRaise', k, n: x, pot: s.pot });
  } else return 'Неизвестное действие';
  if (b.acted.a && b.acted.b && !b.owed.a && !b.owed.b) endBreak(g, TURN_MS);
  else { b.toAct = foe; b.deadline = Date.now() + BET_MS; }
  return null;
}

// Время вышло: подняли — сброс, нет — продолжить.
export function tickBreak(g, TURN_MS) {
  const b = g.bet;
  if (!b || Date.now() < b.deadline) return false;
  const k = b.toAct;
  act(g, k, { act: b.owed[k] > 0 ? 'fold' : 'check' }, TURN_MS);
  g.st.log.push({ t: 'betTimeout', k });
  return true;
}

// Расчёт банка в конце партии — один раз.
export function settle(g) {
  const s = g.stake;
  if (!s || s.paid || !g.st.over) return;
  s.paid = true;
  const fee = r2(s.pot * FEE), win = r2(s.pot - fee);
  const w = g.st.winner;
  if (w) { give(g.players[w], win); s.result = { winner: w, win, fee }; }
  else { const half = r2(win / 2); give(g.players.a, half); give(g.players.b, half); s.result = { winner: null, win: half, fee }; }
  const cp = store.crownpay();
  (cp.betFees = cp.betFees || []).push({ at: Date.now(), a: g.players.a, b: g.players.b, pot: s.pot, fee, winner: w || null });
  cp.feeTotal = r2((cp.feeTotal || 0) + fee);
  store.touch(); store.save();
}

// Что видит игрок: банк, его вклад, торги и пределы подъёма.
export function view(g, k) {
  const s = g.stake;
  if (!s) return null;
  const out = { ante: s.ante, pot: s.pot, mine: s.put[k], foe: s.put[foeOf(k)], fee: FEE, result: s.result || null };
  const b = g.bet;
  if (b) {
    const L = limits(g, k);
    out.bet = { n: b.n, mine: b.toAct === k, owed: b.owed[k], foeOwed: b.owed[foeOf(k)], raises: b.raises,
      min: L.min, max: b.toAct === k ? L.max : 0, secondsLeft: Math.max(0, Math.round((b.deadline - Date.now()) / 1000)) };
  }
  return out;
}
