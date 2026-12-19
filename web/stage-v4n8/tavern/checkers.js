import {createTable, load, tableReady, bake, PIECE} from "./table.js?v=t6";
import {buzz} from "./fx.js";
import {startState, legalMoves, applyMove, result, bestMove} from "./checkers-rules.js";

const $ = id => document.getElementById(id);
const canvas = $("board"), table = createTable(canvas), ctx = table.ctx;
const DEPTH = [0, 2, 5, 8];

const discs = {};
const ready = Promise.all([tableReady, ...["crown_man","crown_dama","horde_man","horde_dama"].map(async n => discs[n] = bake(await load(`img/ck_${n}.webp`)))]);

let state = startState(), history = [], level = 2, thinking = false, moving = null, botTimer = 0, last = null;
let selected = null, step = 0, options = [], shown = null;   // shown: доска во время серии боя
let net = null;                                   // партия с человеком: {color, send, away}
const myColor = () => net ? net.color : "w";
const boardText = b => b.map(p => p ? (p.side === "w" ? (p.king ? "W" : "w") : (p.king ? "B" : "b")) : ".").join("");
const fromBoard = s => [...s].map(ch => ch === "." ? null : {side: ch.toLowerCase(), king: ch < "a"});

const cell = i => [i & 7, i >> 3];

function drawDisc(p, at, lift=0, c=null){
  const img = discs[(p.side === "w" ? "crown_" : "horde_") + (p.king ? "dama" : "man")];
  const k = Math.min(PIECE, 1.06), rw = table.shadow(at, .42*k), w = at.w*.86*k, h = img.height*w/img.width;   // шашка шире клетки не бывает
  table.piece(img, at.x - w/2, at.y - h + rw*.3 - lift, w, h, c);
}
const here = () => selected === null ? null : step ? options[0].path[step-1] : selected;   // где сейчас выбранная шашка

function draw(now = performance.now()){
  if ($("chess").hidden) return;
  table.begin();
  const moves = state.turn === myColor() && !thinking ? legalMoves(state) : [];
  if (last) { table.mark(...cell(last.from), "rgba(255,196,64,.28)"); last.path.forEach(i => table.mark(...cell(i), "rgba(255,196,64,.36)")); }
  if (selected === null && moves.length && moves[0].taken.length)           // бить обязательно: кто может
    new Set(moves.map(m => m.from)).forEach(i => table.ring(...cell(i), "rgba(255,90,60,.95)"));
  if (selected !== null) {
    const here = step ? options[0].path[step-1] : selected;
    table.mark(...cell(here), "rgba(80,220,120,.45)");
    options.forEach(m => table.dot(...cell(m.path[step])));
    if (table.drag && table.over && options.some(m => m.path[step] === table.over[1]*8 + table.over[0])) table.mark(...table.over, "rgba(80,220,120,.55)");
  }
  const board = shown || state.board;
  for (let i = 0; i < 64; i++) {                    // дальние ряды раньше ближних; ту, что тащат пальцем, — последней
    if (!board[i] || (moving && i === moving.to) || (table.drag && i === here())) continue;
    drawDisc(board[i], table.anchor(...cell(i), .74), i === here() ? 8 : 0, cell(i));
  }
  if (table.drag && here() !== null && board[here()]) { const at = table.anchorAt(table.drag); drawDisc(board[here()], at, at.w*.5); }
  if (moving) {
    const t = Math.min(1, (now - moving.start)/260), a = table.anchor(...cell(moving.from), .74), b = table.anchor(...cell(moving.to), .74), mix = k => a[k] + (b[k]-a[k])*t;
    drawDisc(moving.piece, {x:mix("x"), y:mix("y"), w:mix("w")}, Math.sin(Math.PI*t)*22);
    if (t >= 1) moving = null;
    requestAnimationFrame(draw);
  }
}

function status(){
  const r = result(state);
  let t;
  if (r === "w") t = "Победила Корона!";
  else if (r === "b") t = "Победила Орда";
  else if (r === "draw") t = "Ничья";
  else if (thinking) t = net ? (net.away ? "Соперник отошёл…" : "Ходит соперник…") : "Орда думает…";
  else t = legalMoves(state)[0].taken.length ? (step ? "Бей дальше" : "Нужно бить") : "Твой ход";
  $("status").textContent = t;
}

function slide(piece, from, to){ moving = {piece, from, to, start: performance.now()}; requestAnimationFrame(draw); setTimeout(() => buzz("light"), 240); }

function finish(move){                       // ход целиком: убрать битых и передать очередь
  const piece = state.board[move.from];
  history.push(state);
  state = applyMove(state, move);
  if (net) net.send(move);                        // свой ход — на сервер
  last = move; selected = null; options = []; step = 0; shown = null;
  return piece;
}

function botTurn(){
  if (net || result(state) || state.turn !== "b") return;
  thinking = true; status();
  botTimer = setTimeout(() => showMove(bestMove(state, DEPTH[level])), 380);
}

// чужой ход (бота или человека): серию боя показываем по прыжку
function showMove(move){
    const piece = state.board[move.from];
    // серию боя показываем по прыжку
    let k = 0, from = move.from;
    shown = state.board.slice();
    const jump = () => {
      const to = move.path[k];
      shown[to] = {...piece, king: move.king && k === move.path.length-1 ? true : piece.king}; shown[from] = null;
      if (move.taken[k] !== undefined) shown[move.taken[k]] = null;
      slide(shown[to], from, to);
      from = to; k++;
      if (k < move.path.length) botTimer = setTimeout(jump, 380);
      else { thinking = false; finish(move); status(); draw(); }
    };
    jump();
}

function tap(c){
  if (moving && performance.now() - moving.start > 400) moving = null;
  if (thinking || moving || state.turn !== myColor() || result(state)) return;
  const i = c ? c[1]*8 + c[0] : null;
  if (selected !== null && i !== null) {
    const next = options.filter(m => m.path[step] === i);
    if (next.length) {
      const from = step ? next[0].path[step-1] : selected;
      shown = shown || state.board.slice();
      const piece = shown[from], crowned = piece.king || (i >> 3) === 0;
      shown[from] = null; shown[i] = {...piece, king: crowned};
      if (next[0].taken[step] !== undefined) shown[next[0].taken[step]] = null;
      step++;
      options = next;
      slide(shown[i], from, i);
      if (step === next[0].path.length) { finish(next[0]); if (net) thinking = true; status(); botTurn(); }
      else status();
      return;
    }
  }
  if (step) return;                          // серию боя нельзя бросить на середине
  const mine = i === null ? [] : legalMoves(state).filter(m => m.from === i);
  if (mine.length && i !== selected) { selected = i; options = mine; }
  else { selected = null; options = []; }
  status(); draw();
}

function reset(){ clearTimeout(botTimer); thinking = false; moving = null; selected = null; options = []; step = 0; shown = null; }

export const checkers = {
  title: "checkers",
  async open(){ await ready; status(); draw(); botTurn(); },
  close(){ reset(); net = null; table.setFlip(false); },
  tap, draw,
  // для перетаскивания пальцем (index.js)
  sel: () => here() === null ? null : cell(here()),
  mine: c => Boolean(c && !thinking && state.turn === myColor() && !result(state) && (step ? c[1]*8 + c[0] === here() : legalMoves(state).some(m => m.from === c[1]*8 + c[0]))),
  canGo: c => Boolean(c && selected !== null && options.some(m => m.path[step] === c[1]*8 + c[0])),
  restart(){ reset(); state = startState(); history = []; last = null; status(); draw(); },
  undo(){ reset(); while (history.length) { state = history.pop(); if (state.turn === "w") break; } last = null; status(); draw(); },
  level(){ level = level === 2 ? 3 : level === 3 ? 1 : 2; return this.levelName(); },
  levelName: () => ["","слабый","обычный","сильный"][level],
  // стол человека: позицию и чужие ходы присылает сервер, свои ходы отправляем туда же
  pvp: {
    open(v, send){
      reset(); net = {color: v.color, send: send.send, away: false}; table.setFlip(v.color === "b");
      state = {board: fromBoard(v.state.board), turn: v.state.turn, quiet: v.state.quiet}; history = []; last = v.state.last || null;
      thinking = !result(state) && state.turn !== myColor(); status(); draw();
    },
    view(v){
      net.away = Boolean(v.foe && v.foe.away);
      if (boardText(state.board) === v.state.board) return status();   // наш ход уже на доске
      if (moving) { clearTimeout(botTimer); botTimer = setTimeout(() => this.view(v), 150); return; }   // дать долететь своей фишке
      const m = v.state.last;
      let next = null;
      try { next = m && applyMove(state, m); } catch (e) { next = null; }
      if (next && boardText(next.board) === v.state.board) { thinking = true; status(); return showMove(m); }   // ход соперника с нашей доски
      reset();                                                  // отстали больше чем на ход — просто ставим позицию
      state = {board: fromBoard(v.state.board), turn: v.state.turn, quiet: v.state.quiet}; last = m || null;
      thinking = !result(state) && state.turn !== myColor(); status(); draw();
    }
  },
  debug: {table, color: myColor, legal: () => legalMoves(state), state: () => ({turn: state.turn, count: state.board.filter(Boolean).length, selected, thinking, result: result(state)})}
};
