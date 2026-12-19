// Техасский холдем для таверны: колода 52 карты, лучшая рука из семи и решения бота.
// Карта та же, что в дураке: {id:"10_h", rank:2..14, suit:"h|d|s|c"}. Игра идёт только на бесплатные фишки.
const FACE = {11:"J", 12:"Q", 13:"K", 14:"A"};

export function newDeck(){
  const deck = [];
  for (const suit of "hdsc") for (let rank = 2; rank <= 14; rank++) deck.push({id:(FACE[rank] || rank) + "_" + suit, rank, suit});
  return deck;
}
export function shuffle(deck, random = Math.random){
  const d = deck.slice();
  for (let i = d.length-1; i > 0; i--) { const j = Math.floor(random()*(i+1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

export const HANDS = ["Старшая карта", "Пара", "Две пары", "Тройка", "Стрит", "Флеш", "Фулл-хаус", "Каре", "Стрит-флеш"];

// сила пяти карт одним числом: сначала категория, потом старшинство внутри неё
function score5(c){
  const rs = c.map(x => x.rank).sort((a, b) => b-a), flush = c.every(x => x.suit === c[0].suit);
  const u = [...new Set(rs)];
  let straight = 0;
  if (u.length === 5) {
    if (u[0]-u[4] === 4) straight = u[0];
    else if (u[0] === 14 && u[1] === 5) straight = 5;      // туз-шестёрка... колесо: A-2-3-4-5
  }
  const n = {};
  for (const r of rs) n[r] = (n[r] || 0)+1;
  const g = Object.keys(n).map(Number).sort((a, b) => n[b]-n[a] || b-a);
  let cat, tie;
  if (flush && straight) [cat, tie] = [8, [straight]];
  else if (n[g[0]] === 4) [cat, tie] = [7, g];
  else if (n[g[0]] === 3 && n[g[1]] === 2) [cat, tie] = [6, g];
  else if (flush) [cat, tie] = [5, rs];
  else if (straight) [cat, tie] = [4, [straight]];
  else if (n[g[0]] === 3) [cat, tie] = [3, g];
  else if (n[g[0]] === 2 && n[g[1]] === 2) [cat, tie] = [2, g];
  else if (n[g[0]] === 2) [cat, tie] = [1, g];
  else [cat, tie] = [0, rs];
  let s = cat;
  for (let i = 0; i < 5; i++) s = s*15 + (tie[i] || 0);
  return s;
}

// лучшие пять из пяти-семи карт: {score, cat, hand}
export function evaluate(cards){
  let best = null;
  for (let a = 0; a < cards.length-4; a++) for (let b = a+1; b < cards.length-3; b++) for (let c = b+1; c < cards.length-2; c++)
    for (let d = c+1; d < cards.length-1; d++) for (let e = d+1; e < cards.length; e++) {
      const five = [cards[a], cards[b], cards[c], cards[d], cards[e]], s = score5(five);
      if (!best || s > best.score) best = {score:s, hand:five};
    }
  best.cat = Math.floor(best.score / 759375);
  return best;
}

// ---------- бот: видит только свои карты, стол и ставки ----------
function before(cards){
  const [a, b] = cards;
  if (a.rank === b.rank) return .5 + a.rank/28;                              // пара: от двоек до тузов
  const hi = Math.max(a.rank, b.rank), lo = Math.min(a.rank, b.rank);
  return Math.min(.9, (hi*2 + lo)/60 + (a.suit === b.suit ? .07 : 0) + (hi-lo <= 1 ? .05 : hi-lo === 2 ? .02 : 0));
}
function after(cards, board){
  const ev = evaluate(cards.concat(board)), top = Math.max(...board.map(c => c.rank));
  let s;
  if (ev.cat >= 4) s = .84 + ev.cat*.02;                                      // стрит и старше
  else if (ev.cat >= 2) s = .78;                                              // тройка, две пары
  else if (ev.cat === 1) {
    const n = {};
    for (const c of ev.hand) n[c.rank] = (n[c.rank] || 0)+1;
    const pr = Object.keys(n).find(r => n[r] === 2);
    s = !cards.some(c => c.rank === +pr) ? .2 : +pr > top ? .72 : +pr === top ? .6 : .4;   // пара на столе, оверпара, топ-пара, младшая
  } else s = .12 + (cards.every(c => c.rank > top) ? .1 : 0);
  const suits = {};
  for (const c of cards.concat(board)) suits[c.suit] = (suits[c.suit] || 0)+1;
  if (board.length < 5 && Object.values(suits).some(x => x === 4)) s += .2;                         // флеш-дро
  const u = [...new Set(cards.concat(board).map(c => c.rank))].sort((a, b) => a-b);
  if (board.length < 5 && u.some((r, i) => u[i+3] === r+3)) s += .14;                                // стрит-дро
  return Math.min(.98, s);
}

// Решение бота: {act, amount} — amount это подъём сверх уравнивания.
// v: {cards, board, pot, need (сколько доставить), min, max (пределы подъёма), bb}
export function botDecide(v, random = Math.random){
  const s = (v.board.length ? after(v.cards, v.board) : before(v.cards)) + (random()-.5)*.16;
  const pot = Math.max(v.bb*2, v.pot), round = x => Math.max(1, Math.round(x/v.bb))*v.bb;
  const raise = x => ({act:"raise", amount: Math.max(Math.min(v.min, v.max), Math.min(v.max, round(x)))});
  const canRaise = v.max > 0;
  if (!v.board.length) {
    if (s > .66) return canRaise && random() < .8 ? raise(v.bb*2 + v.need) : {act:"call"};
    if (s > .46) return v.need === 0 ? {act:"check"} : v.need <= v.bb*4 ? {act:"call"} : {act:"fold"};
    return v.need === 0 ? {act:"check"} : {act:"fold"};
  }
  const price = v.need/(pot + v.need);
  if (v.need === 0) {
    if (canRaise && s > .7 && random() < .75) return raise(pot*.6);
    if (canRaise && s > .48 && random() < .3) return raise(pot*.5);
    if (canRaise && s < .3 && random() < .08) return raise(pot*.5);           // изредка блеф
    return {act:"check"};
  }
  if (s > .8) return canRaise && random() < .55 ? raise(pot*.8) : {act:"call"};
  if (s > price + .1 || price < .12) return {act:"call"};
  return {act:"fold"};
}
