// Бот-соперник.
//
// Карточная игра в три раунда — это экономика: карты между раундами почти не
// восполняются (всего две за раунд), поэтому раунд, выигранный «любой ценой»,
// часто проигрывает матч. Бот оценивает позицию не в очках на столе, а в шансе
// выиграть весь матч:
//   1) шанс взять текущий раунд — по силе на столе, картам в руках и тому, кто
//      уже спасовал;
//   2) шанс выиграть матч после раунда — по счёту раундов и перевесу по картам;
//   3) каждый ход сравнивает три варианта: сыграть карту, пустить лидера,
//      спасовать — и берёт лучший.
// Отсюда и «отдать раунд»: когда догонять дорого, пас сохраняет карты на раунды,
// которые решают матч. Руку соперника бот не видит — только число его карт.

import { legalMoves, move, total, view, R } from './engine.mjs';

const other = (k) => (k === 'a' ? 'b' : 'a');

// Состояние партии полностью из данных, поэтому клон это обычная копия.
function clone(st) { return JSON.parse(JSON.stringify(st)); }

const WIN = R.winRounds, ROUNDS = R.rounds;
const sig = (x) => 1 / (1 + Math.exp(-x));

// Настройки бота. Подобраны прогонами «бот против бота» и против прежнего бота:
// менять вместе с правилами, если число раундов или добор изменатся.
const TUNE = {
  foeGain: 4.6,   // средняя прибавка соперника от одной карты (его руку бот не видит)
  lead: 9,        // отрыв в столько очков поднимает шанс взять раунд с 50% до 71%
  pot: 0.55,      // какая доля перевеса по картам обычно реализуется в очки
  tempo: 0.7,     // ход соперника «стоит» эту долю средней карты
  special: 4,     // средняя сила спецкарты в руке — для сравнения рук
  give: 0.05,     // насколько резко соперник решает добивать раунд (меньше — увереннее)
  noise: 0.012,   // лёгкая случайность: партии не повторяются ход в ход
};

// Стремительность бота меняется от партии к партии: в одной он сильнее борется
// за первый раунд, в другой бережёт карты. Вес карты (насколько перевес по картам
// поднимает шанс взять раунд) берётся из номера партии, поэтому внутри партии
// стиль не прыгает. Прогоны против прежнего бота: вес 0.36 и 0.42 — 64–65% побед,
// при 0.3 и 0.5 бот играет заметно слабее (60%).
const TEMPER = [0.36, 0.42, 0.48];
let cw = TEMPER[1];

// Шанс взять раунд при перевесе в d карт (для «средних» рук).
const roundProb = (d) => sig(cw * d);

// Шанс выиграть матч, если после раунда r счёт раундов станет (wk, wf).
function afterRound(wk, wf, r, d) {
  if (wk >= WIN) return 1;
  if (wf >= WIN) return 0;
  // Раунды кончились со счётом поровну: победителя решает сумма очков.
  if (r >= ROUNDS) return wk > wf ? 1 : wk < wf ? 0 : 0.5;
  return matchProb(wk, wf, r + 1, d);
}

// Шанс выиграть матч перед раундом r при счёте (wk, wf) и перевесе в d карт.
function matchProb(wk, wf, r, d) {
  if (wk >= WIN) return 1;
  if (wf >= WIN) return 0;
  const p = roundProb(d);
  return p * afterRound(wk + 1, wf, r, d) + (1 - p) * afterRound(wk, wf + 1, r, d);
}

// Сколько «силы» лежит в руке: юниты и генералы — по своей силе, спецкарты — средним.
function handValue(st, k) {
  let v = 0;
  for (const c of st.p[k].hand) v += c.kind === 'unit' || c.kind === 'general' ? c.base : TUNE.special;
  return v;
}

// Перевес по картам: своя рука по факту, рука соперника — средняя.
function effDiff(st, k) {
  const foe = other(k);
  return handValue(st, k) / TUNE.foeGain - st.p[foe].hand.length;
}

// Сколько карт сопернику, чтобы добавить gain очков (считаем по средней силе).
function cardsFor(gain, have) {
  const n = Math.ceil(gain / TUNE.foeGain);
  return n > have ? Infinity : Math.max(1, n);
}

// Соперник уже спасовал, мы позади: самый дешёвый способ встать выше него.
// Жадно берём ход с наибольшей прибавкой разницы очков, а добивающий ход —
// самый слабый: сильные карты оставить на потом. Возвращает { first, n, qual }
// или null, если перегнать нечем.
function planTake(st, k, deficit) {
  const foe = other(k);
  let s = st, need = deficit, n = 0, qual = 0, first = null;
  const leaderOK = s.round >= 2;
  for (let step = 0; need >= 0; step++) {
    const moves = legalMoves(s, k).filter((m) => m.type === 'play' || (m.type === 'leader' && leaderOK));
    if (!moves.length) return null;
    const base = total(s, k) - total(s, foe);
    let best = null;
    for (const m of moves) {
      const c = clone(s);
      try { move(c, k, m); } catch (e) { continue; }
      const gain = total(c, k) - total(c, foe) - base;
      if (gain <= 0) continue;
      const card = m.type === 'leader' ? null : s.p[k].hand.find((x) => x.uid === m.uid);
      const cost = card ? (card.kind === 'unit' || card.kind === 'general' ? card.base : TUNE.special) : 0;
      const v = gain > need ? 1e6 - cost : gain - cost * 0.05;   // добивающий ход — самый дешёвый
      if (!best || v > best.v) best = { m, c, gain, cost, v };
    }
    if (!best) return null;
    if (!first) first = best.m;
    need -= best.gain;
    if (best.m.type !== 'leader') { n++; qual += best.cost; }
    s = best.c;
  }
  return { first, n, qual };
}

// Брать раунд или беречь карты: сравниваем шанс выиграть матч в обоих случаях.
function wantTake(s, k, plan) {
  const foe = other(k), d = effDiff(s, k);
  const w = s.wins[k], f = s.wins[foe];
  return afterRound(w + 1, f, s.round, d - plan.qual / TUNE.foeGain) > afterRound(w, f + 1, s.round, d);
}

// Мы спасовали: соперник ещё может добить. Насколько это вероятно и сколькими картами.
function foeTakes(s, k) {
  const foe = other(k);
  const me = total(s, k), them = total(s, foe);
  if (them > me) return { t: 1, n: 0 };                       // он уже впереди
  const n = cardsFor(me - them + 1, s.p[foe].hand.length);
  if (n === Infinity) return { t: 0, n: 0 };                  // не хватит карт
  const d = effDiff(s, k), w = s.wins[k], f = s.wins[foe];
  // Добивая, соперник тратит n карт: его перевес уменьшается на них.
  const gain = afterRound(f + 1, w, s.round, -d - n) - afterRound(f, w + 1, s.round, -d);
  return { t: sig(gain / TUNE.give), n };
}

// Шанс выиграть матч из этой позиции (0…1). Раунд ещё идёт.
function evalState(s, k) {
  if (s.over) return s.winner === k ? 1e3 : s.winner ? -1e3 : 0;
  const foe = other(k), p = s.p[k], q = s.p[foe];
  const me = total(s, k), them = total(s, foe);
  const r = s.round, w = s.wins[k], f = s.wins[foe];
  const d = effDiff(s, k);
  let pw;                                   // шанс взять текущий раунд
  let winD = d, loseD = d;                  // перевес по картам после раунда
  if (q.passed) {
    if (me > them) pw = 1;
    else {
      const plan = planTake(s, k, them - me);
      if (plan && wantTake(s, k, plan)) { pw = 1; winD = d - plan.qual / TUNE.foeGain; } else pw = 0;
    }
  } else if (p.passed) {
    const ft = foeTakes(s, k);
    pw = 1 - ft.t;
    loseD = d + ft.n;
  } else {
    const pot = handValue(s, k) - q.hand.length * TUNE.foeGain;
    const tempo = s.turn === k ? 0 : TUNE.tempo * TUNE.foeGain;
    pw = sig((me - them + TUNE.pot * pot - tempo) / TUNE.lead);
  }
  const v = pw * afterRound(w + 1, f, r, winD) + (1 - pw) * afterRound(w, f + 1, r, loseD);
  // Неиспользованный лидер — это лишний боец в раунде, который решит матч.
  return v + (p.leaderLeft > 0 && r < ROUNDS ? 0.03 : 0);
}

function pick(st, k, moves) {
  const leaderOK = st.round >= 2;           // в первом раунде лидера бережём
  let best = null, bestV = -Infinity;
  for (const m of moves) {
    if (m.type === 'leader' && !leaderOK) continue;
    let v;
    try {
      const c = clone(st);
      move(c, k, m);
      v = evalState(c, k) + (Math.random() - 0.5) * TUNE.noise;
    } catch (e) { continue; }
    if (v > bestV) { bestV = v; best = m; }
  }
  return best || { type: 'pass' };
}

export function botMove(st, k) {
  const moves = legalMoves(st, k);
  if (!moves.length) return null;
  cw = TEMPER[(st.seed >>> 0) % TEMPER.length];
  const foe = other(k);
  const me = total(st, k), them = total(st, foe);

  // Соперник спасовал: впереди — забираем раунд, позади — считаем, окупится ли погоня.
  if (st.p[foe].passed) {
    if (me > them) return { type: 'pass' };
    const plan = planTake(st, k, them - me);
    if (plan && wantTake(st, k, plan)) return plan.first;
    return { type: 'pass' };
  }
  return pick(st, k, moves);
}

// Бот ходит, пока очередь его: после паса игрока он доигрывает раунд сам.
export function runBot(st, k = 'b', limit = 60) {
  const out = [];
  let n = 0;
  while (!st.over && st.turn === k && st.phase === 'play' && !st.p[k].passed && n++ < limit) {
    const m = botMove(st, k);
    if (!m) break;
    move(st, k, m);
    out.push(m);
  }
  return out;
}

export { view };
