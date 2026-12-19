// Дурак подкидной на двоих, 36 карт. Игрок 0 - человек, 1 - бот.
// Карта: {id:"10_h", rank:6..14, suit:"h|d|s|c"}.
const RANKS = ["6","7","8","9","10","J","Q","K","A"];
export const SUIT_NAMES = {h:"черви", d:"бубны", s:"пики", c:"крести"};

export function newGame(random = Math.random, firstIfNoTrump = 0){
  const deck = [];
  for (const suit of "hdsc") RANKS.forEach((r,i) => deck.push({id:r+"_"+suit, rank:i+6, suit}));
  for (let i = deck.length-1; i > 0; i--) { const j = Math.floor(random()*(i+1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const hands = [deck.splice(0,6), deck.splice(0,6)];
  const trumpCard = deck[0], trump = trumpCard.suit;      // козырь лежит снизу, берётся последним
  const low = h => Math.min(99, ...h.filter(c => c.suit === trump).map(c => c.rank));
  const attacker = low(hands[0]) === low(hands[1]) ? firstIfNoTrump : (low(hands[0]) < low(hands[1]) ? 0 : 1);
  return {deck, hands, trump, trumpCard, attacker, table:[], taking:false, limit:6, discard:0, result:null};
}

export const beats = (d, a, trump) => d.suit === a.suit ? d.rank > a.rank : d.suit === trump && a.suit !== trump;
export const unbeaten = s => s.table.findIndex(p => !p.defend);
export const toMove = s => !s.taking && unbeaten(s) >= 0 ? 1 - s.attacker : s.attacker;
const tableRanks = s => new Set(s.table.flatMap(p => [p.attack.rank, p.defend?.rank]));
export const cheatOnTable = s => s.table.some(p => p.cheat);   // подкинули «левую» карту — защищающийся может поймать шуллера

export function legalActions(s){
  if (s.result !== null) return [];
  const me = toMove(s), hand = s.hands[me], out = [];
  if (me !== s.attacker) {
    const i = unbeaten(s);
    for (const c of hand) if (beats(c, s.table[i].attack, s.trump)) out.push({type:"defend", card:c});
    out.push({type:"take"});
    return out;
  }
  const room = s.table.length < s.limit;
  // подкинуть можно любую карту, даже «левую» (не в масть стола); такие помечаем, чтобы защищающийся мог поймать шуллера
  for (const c of hand) if (room) out.push({type:"attack", card:c, cheat: s.table.length > 0 && !tableRanks(s).has(c.rank)});
  if (s.table.length) out.push({type:"done"});     // «Бито» или «пусть берёт»
  return out;
}

export function apply(state, action){
  const s = {...state, hands:state.hands.map(h => h.slice()), deck:state.deck.slice(), table:state.table.map(p => ({...p}))};
  const me = toMove(s), drop = c => s.hands[me] = s.hands[me].filter(x => x.id !== c.id);
  if (action.type === "attack") {
    if (!s.table.length) s.limit = Math.min(6, s.hands[1-s.attacker].length);   // не больше, чем карт у защищающегося
    drop(action.card);
    s.table.push({attack:action.card, defend:null, cheat: s.table.length > 0 && !tableRanks(s).has(action.card.rank)});
  } else if (action.type === "defend") {
    const i = unbeaten(s); drop(action.card); s.table[i].defend = action.card;
  } else if (action.type === "take") {
    s.taking = true;
  } else if (action.type === "call") {
    return catchCheat(state);                     // поймали шуллера: ход вне очереди, обрабатываем отдельно
  } else endBout(s);
  // подкинуть больше нечего или некуда - раунд закрывается сам
  if (action.type !== "done" && s.table.length && (s.taking || unbeaten(s) < 0) && !legalActions(s).some(a => a.type === "attack")) endBout(s);
  return s;
}

function endBout(s){
  const defender = 1 - s.attacker;
  const cards = s.table.flatMap(p => p.defend ? [p.attack, p.defend] : [p.attack]);
  if (s.taking) s.hands[defender] = s.hands[defender].concat(cards);
  else s.discard += cards.length;
  for (const p of [s.attacker, defender])                         // добор: сначала ходивший
    while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop());
  if (!s.taking) s.attacker = defender;                           // отбился - теперь ходит он
  s.table = []; s.taking = false; s.limit = 6;
  if (!s.deck.length && (!s.hands[0].length || !s.hands[1].length))
    s.result = !s.hands[0].length && !s.hands[1].length ? "draw" : (s.hands[0].length ? 1 : 0);   // кто выиграл
}

// шуллера поймали: подкинул «левую» карту — забирает всё со стола и ходит снова
export function catchCheat(state){
  if (!cheatOnTable(state)) return state;
  const s = {...state, hands:state.hands.map(h => h.slice()), deck:state.deck.slice(), table:[], taking:false, limit:6};
  const cards = state.table.flatMap(p => p.defend ? [p.attack, p.defend] : [p.attack]);
  s.hands[s.attacker] = s.hands[s.attacker].concat(cards);
  for (const p of [s.attacker, 1 - s.attacker])                             // добор: сначала ходивший
    while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop());
  if (!s.deck.length && (!s.hands[0].length || !s.hands[1].length))
    s.result = !s.hands[0].length && !s.hands[1].length ? "draw" : (s.hands[0].length ? 1 : 0);
  return s;
}

// ---------- бот: видит только свои карты, стол и сколько карт в колоде ----------
const worth = (c, trump) => c.rank + (c.suit === trump ? 20 : 0);

export function botAction(s, level = 2, random = Math.random){
  const actions = legalActions(s), me = toMove(s), hand = s.hands[me];
  const cards = actions.filter(a => a.card && !a.cheat).sort((a,b) => worth(a.card, s.trump) - worth(b.card, s.trump));   // бот подкидывает только в масть, не шулерит
  if (level === 1 && cards.length && random() < .45) return cards[Math.floor(random()*cards.length)];
  const late = !s.deck.length;
  if (me !== s.attacker) {
    if (!cards.length) return {type:"take"};
    const best = cards[0];
    // в начале не тратить крупный козырь на мелочь
    if (level >= 2 && !late && best.card.suit === s.trump && best.card.rank >= 11 && s.table.length === 1 && s.table[0].attack.rank <= 9 && s.deck.length > 8) return {type:"take"};
    return best;
  }
  if (!s.table.length) {
    if (level >= 3) {          // ходить с младшей, а из равных - с той, что есть в паре
      const count = r => hand.filter(c => c.rank === r).length;
      return [...cards].sort((a,b) => (worth(a.card,s.trump) - count(a.card.rank)*2) - (worth(b.card,s.trump) - count(b.card.rank)*2))[0];
    }
    return cards[0];
  }
  const cheap = cards.find(a => late || (a.card.suit !== s.trump && a.card.rank <= (s.taking ? 10 : 12)));
  return cheap || {type:"done"};
}
