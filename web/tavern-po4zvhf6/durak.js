import {newGame, apply, legalActions, botAction, toMove, SUIT_NAMES} from "./durak-rules.js?v=d2";
import {toss, settle, buzz} from "./fx.js";

const $ = id => document.getElementById(id);
const src = id => `img/cards/${id}.webp`;

let state = newGame(), level = 2, timer = 0, open = false, shown = new Set(), games = 0, note = "";
let net = null;                                   // партия с человеком: {send, rematch, want}

function card(c){ const i = document.createElement("img"); i.src = src(c.id); i.alt = c.id; return i; }

function sorted(hand){
  const w = c => (c.suit === state.trump ? 100 : "hsdc".indexOf(c.suit)*20) + c.rank;   // масти через цвет, козыри справа
  return [...hand].sort((a,b) => w(a) - w(b));
}

function status(){
  const foe = net ? "Соперник" : "Орда";           // за столом человека соперника зовём нейтрально: род имени неизвестен
  if (state.result !== null) return state.result === "draw" ? "Ничья" : state.result === 0 ? "Победа! " + (net ? "соперник" : "Орда") + " остал" + (net ? "ся" : "ась") + " в дураках" : "Ты в дураках";
  const trump = "Козырь " + SUIT_NAMES[state.trump] + " · ";
  if (toMove(state) === 1) return trump + (state.attacker === 1 ? foe + " ходит…" : foe + " отбивается…");
  if (state.attacker === 1) return trump + "Отбивайся";
  if (state.taking) return trump + foe + " берёт: подкинь или отдавай";
  return trump + (state.table.length ? "Подкинь или «Бито»" : "Твой ход");
}

function draw(){
  if (!open) return;
  $("status").textContent = note || status();
  const count = document.createElement("small");
  count.textContent = state.hands[1].length;          // сколько карт у соперника
  $("foe").replaceChildren(...state.hands[1].map(() => card({id:"back"})), count);
  // колода и козырь под ней
  const pile = [];
  if (state.deck.length) {
    const t = card(state.trumpCard); t.className = "trump"; pile.push(t);
    if (state.deck.length > 1) { const d = card({id:"back"}); d.className = "deck"; pile.push(d); }
  }
  const deckNote = document.createElement("small");
  deckNote.textContent = state.deck.length ? `В колоде ${state.deck.length}` : `Колода пуста, козырь ${SUIT_NAMES[state.trump]}`;
  $("pile").replaceChildren(...pile, deckNote);

  const now = new Set();
  // карта прилетает от того, кто её положил: атакует attacker, отбивается другой (0 — ты, снизу)
  const fresh = (c, who) => { now.add(c.id); const i = card(c); if (shown.has(c.id)) settle(i, c.id); else toss(i, c.id, who === 0 ? "me" : "foe"); return i; };
  $("field").replaceChildren(...state.table.map(p => {
    const box = document.createElement("div"); box.className = "pair";
    box.append(fresh(p.attack, state.attacker)); if (p.defend) box.append(fresh(p.defend, 1 - state.attacker));
    return box;
  }));
  shown = now;

  const mine = state.result === null && toMove(state) === 0;
  const actions = mine ? legalActions(state) : [];
  $("hand").classList.toggle("wait", !mine);
  $("hand").replaceChildren(...sorted(state.hands[0]).map(c => {
    const b = document.createElement("button"), a = actions.find(x => x.card?.id === c.id);
    b.append(card(c)); b.dataset.card = c.id;
    if (a) { b.className = a.cheat ? "can cheat" : "can"; b.onclick = () => act(a); }
    return b;
  }));

  const buttons = [];
  const add = (label, action, cls) => { const b = document.createElement("button"); b.textContent = label; if (cls) b.className = cls; b.onclick = action; buttons.push(b); };
  if (state.attacker === 1 && state.table.some(p => p.cheat)) add("Шуллер!", callShuller, "call");
  if (actions.some(a => a.type === "take")) add("Беру", () => act({type:"take"}));
  if (actions.some(a => a.type === "done")) add(state.taking ? "Отдать" : "Бито", () => act({type:"done"}));
  if (state.result !== null) add(net && net.want ? "Ждём соперника…" : "Ещё партию", net ? net.rematch : restart);
  $("actions").replaceChildren(...buttons);
}

// новое состояние и, если раунд закрылся, вслух сказать, чем он кончился и кто ходит
function put(next, took, called){
  const before = state;
  state = next;
  if (before && before.result === null && state.result !== null) buzz(state.result === 0 ? "win" : state.result === "draw" ? "light" : "lose");
  note = "";
  if (called) {
    const foe = net ? "Соперник" : "Орда";
    note = state.attacker === 0 ? "Поймали! Ты забираешь стол" : "Шуллер пойман — " + foe + " забирает стол";
  } else if (before && before.table.length && !state.table.length && state.result === null) {
    const foe = net ? "Соперник" : "Орда";
    if (took) note = before.attacker === 1 ? "Ты взял. " + foe + " ходит на тебя снова" : foe + (net ? " взял" : " взяла") + ". Ходи ещё раз";
    else note = state.attacker === 0 ? "Бито. Теперь ходишь ты" : "Бито. Теперь ходит " + foe;
  }
  draw(); bot();
}
function step(action){
  put(apply(state, action), state.taking || action.type === "take", action.type === "call");
}
// вид с сервера → состояние, какого ждёт отрисовка: чужая рука и колода приходят числом
function fromView(s){
  return {deck: Array(s.deckCount).fill(null), hands: [s.hand, Array(s.foeCount).fill(null)], trump: s.trump, trumpCard: s.trumpCard,
    attacker: s.attacker, table: s.table, taking: s.taking, limit: s.limit, discard: 0, result: s.result};
}

function act(action){
  if (state.result !== null || toMove(state) !== 0) return;
  if (!action.card) buzz(action.type === "take" ? "heavy" : "soft");
  if (net) return net.send(action.card ? {type: action.type, card: action.card.id} : {type: action.type});   // правила считает сервер
  step(action);
}
// шуллер: защищающийся жмёт кнопку, когда увидел подкид «не в масть»
function callShuller(){
  if (state.result !== null || state.attacker === 0) return;
  buzz("heavy");
  if (net) return net.send({type: "call"});
  step({type: "call"});
}

function bot(){
  clearTimeout(timer);
  if (!open || net || state.result !== null || toMove(state) !== 1) return;
  timer = setTimeout(() => step(botAction(state, level)), note ? 1800 : 750);   // дать прочитать итог раунда
}

function restart(){
  clearTimeout(timer);
  state = newGame(Math.random, games++ % 2); shown = new Set(); note = "";
  draw(); bot();
}

export const durak = {
  title: "durak",
  root: "durak",
  noUndo: true,                                   // в картах ход назад не берут
  async open(){ open = true; draw(); bot(); },
  close(){ open = false; clearTimeout(timer); net = null; },
  draw,
  restart,
  level(){ level = level === 2 ? 3 : level === 3 ? 1 : 2; return this.levelName(); },
  levelName: () => ["","слабый","обычный","сильный"][level],
  // стол человека: сервер присылает готовое состояние (только своя рука), ходы уходят туда же
  pvp: {
    open(v, send){ net = {send: send.send, rematch: send.rematch, want: false}; state = fromView(v.state); shown = new Set(); note = ""; open = true; draw(); },
    view(v){ net.want = Boolean(v.rematch[v.seat]); put(fromView(v.state), state.taking || (v.state.last && v.state.last.type === "take"), v.state.last && v.state.last.type === "call"); },
  },
  debug: {state: () => state, legal: () => legalActions(state), toMove: () => toMove(state)}
};
