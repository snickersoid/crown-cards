import {Chess} from "https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm";
import {createTable, load, tableReady, bake, PIECE} from "./table.js?v=t6";
import {buzz} from "./fx.js";

const $ = id => document.getElementById(id);
const NAMES = {k:"king", q:"queen", b:"bishop", n:"knight", r:"rook", p:"pawn"};
const canvas = $("board"), table = createTable(canvas), ctx = table.ctx;

const pieces = {};
const ready = Promise.all([tableReady, ...["crown","horde"].flatMap(side => Object.values(NAMES).map(async n => pieces[side+"_"+n] = bake(await load(`img/${side}_${n}.webp`))))]);

const game = new Chess();
let selected = null, targets = [], last = null, thinking = false, depth = 2, moving = null, botTimer = 0;
let net = null;                                   // партия с человеком: {color, send, away}
const myColor = () => net ? net.color : "w";

const square = (col,row) => "abcdefgh"[col] + (8-row);
const cellOf = sq => [sq.charCodeAt(0)-97, 8-Number(sq[1])];

function drawPiece(p, at, lift=0, cell=null){
  const img = pieces[(p.color === "w" ? "crown_" : "horde_") + NAMES[p.type]];
  const rw = table.shadow(at, .36*PIECE), w = img.width*at.s*PIECE, h = img.height*at.s*PIECE;
  table.piece(img, at.x - w/2, at.y - h + rw*.16 - lift, w, h, cell);
}

function draw(now = performance.now()){
  if ($("chess").hidden) return;
  table.begin();
  const mark = (sq, color) => table.mark(...cellOf(sq), color);
  if (last) { mark(last.from, "rgba(255,196,64,.28)"); mark(last.to, "rgba(255,196,64,.4)"); }
  if (game.inCheck()) game.board().flat().forEach(p => { if (p && p.type === "k" && p.color === game.turn()) mark(p.square, "rgba(220,40,40,.6)"); });
  if (selected) {
    mark(selected, "rgba(80,220,120,.45)");
    for (const m of targets) m.captured ? table.ring(...cellOf(m.to), "rgba(255,90,60,.95)") : table.dot(...cellOf(m.to));
    if (table.drag && table.over && targets.some(m => m.to === square(...table.over))) table.mark(...table.over, "rgba(80,220,120,.55)");
  }
  // фигуры: дальние ряды раньше ближних; ту, что тащат пальцем, — последней, над пальцем
  game.board().forEach((line, row) => line.forEach((p, col) => {
    if (!p || (moving && p.square === moving.to) || (table.drag && p.square === selected)) return;
    drawPiece(p, table.anchor(col,row), p.square === selected ? 10 : 0, [col,row]);
  }));
  if (table.drag && selected && game.get(selected)) { const at = table.anchorAt(table.drag); drawPiece(game.get(selected), at, at.w*.5); }
  if (moving) {
    const t = Math.min(1, (now - moving.start)/260), a = table.anchor(...cellOf(moving.from)), b = table.anchor(...cellOf(moving.to)), mix = k => a[k] + (b[k]-a[k])*t;
    drawPiece(moving.piece, {x:mix("x"), y:mix("y"), s:mix("s"), w:mix("w")}, Math.sin(Math.PI*t)*26);
    if (t >= 1) moving = null;
    requestAnimationFrame(draw);
  }
}

function status(){
  let t;
  if (game.isCheckmate()) t = game.turn() === "w" ? "Мат. Победила Орда" : "Мат! Победила Корона";
  else if (game.isStalemate()) t = "Пат: ничья";
  else if (game.isDraw()) t = "Ничья";
  else if (thinking) t = net ? (net.away ? "Соперник отошёл…" : "Ходит соперник…") : "Орда думает…";
  else t = game.inCheck() ? "Шах! Твой ход" : "Твой ход";
  $("status").textContent = t;
}

function play(move){
  const piece = game.get(move.from);
  const done = game.move({from:move.from, to:move.to, promotion:move.promotion || "q"});
  last = done; selected = null; targets = [];
  moving = {from:done.from, to:done.to, piece:{type:piece.type, color:piece.color}, start:performance.now()};
  setTimeout(() => buzz(done.captured ? "medium" : "light"), 240);
  if (game.isCheckmate()) setTimeout(() => buzz(game.turn() === myColor() ? "lose" : "win"), 500);
  requestAnimationFrame(draw); status();
}

// ---------- бот: перебор с отсечениями ----------
const VALUE = {p:100, n:320, b:330, r:500, q:900, k:0};
function score(g){
  let sum = 0;
  g.board().forEach((line,r) => line.forEach((p,c) => {
    if (!p) return;
    const centre = 7 - Math.abs(3.5-c) - Math.abs(3.5-r);
    const push = p.type === "p" ? (p.color === "w" ? 6-r : r-1)*6 : 0;
    const v = VALUE[p.type] + (p.type === "k" ? -centre*6 : centre*5) + push;
    sum += p.color === g.turn() ? v : -v;
  }));
  return sum;
}
function ordered(g){ return g.moves({verbose:true}).sort((a,b) => (VALUE[b.captured]||0) - (VALUE[a.captured]||0)); }
function search(g, d, alpha, beta){
  const moves = ordered(g);
  if (!moves.length) return g.inCheck() ? -100000 - d : 0;
  if (d === 0) {
    const stand = score(g);
    if (stand >= beta) return stand;
    alpha = Math.max(alpha, stand);
    for (const m of moves) {                    // досчитать взятия, чтобы бот не зевал
      if (!m.captured) break;
      if (stand + VALUE[m.captured] <= alpha) continue;
      g.move(m); const v = -score(g); g.undo();
      alpha = Math.max(alpha, v - VALUE[m.piece]/10);
      if (alpha >= beta) break;
    }
    return alpha;
  }
  let best = -Infinity;
  for (const m of moves) {
    g.move(m); const v = -search(g, d-1, -beta, -alpha); g.undo();
    best = Math.max(best, v); alpha = Math.max(alpha, v);
    if (alpha >= beta) break;
  }
  return best;
}
function botMove(){
  const g = new Chess(game.fen());
  let best = null, bestV = -Infinity;
  for (const m of ordered(g)) {
    g.move(m);
    const v = -search(g, depth-1, -Infinity, -bestV + 12) + Math.random()*10;
    g.undo();
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}
function botTurn(){
  if (net || game.isGameOver() || game.turn() !== "b") return;
  thinking = true; status();
  botTimer = setTimeout(() => { const m = botMove(); thinking = false; play(m); }, 380);
}

function tap(cell){
  if (moving && performance.now() - moving.start > 400) moving = null;   // в свёрнутом окне кадры не идут
  if (thinking || moving || game.turn() !== myColor() || game.isGameOver()) return;
  const sq = cell && square(...cell), hit = sq && targets.find(m => m.to === sq);
  if (hit) {
    play(hit);
    if (net) { thinking = true; status(); net.send({from:hit.from, to:hit.to, promotion:hit.promotion || "q"}); }   // ход уходит на сервер
    else botTurn();
    return;
  }
  const p = sq && game.get(sq);
  if (p && p.color === myColor() && sq !== selected) { selected = sq; targets = game.moves({square:sq, verbose:true}); }
  else { selected = null; targets = []; }
  draw();
}

function reset(){ clearTimeout(botTimer); thinking = false; moving = null; selected = null; targets = []; }

// стол открывает общий переключатель (index.js)
export const chess = {
  title: "chess",
  async open(){ await ready; status(); draw(); botTurn(); },
  close(){ reset(); net = null; table.setFlip(false); },
  tap, draw,
  // для перетаскивания пальцем (index.js)
  sel: () => selected ? cellOf(selected) : null,
  mine: c => { const p = c && game.get(square(...c)); return Boolean(p && p.color === myColor() && game.turn() === myColor() && !thinking); },
  canGo: c => Boolean(c && selected && targets.some(m => m.to === square(...c))),
  restart(){ reset(); game.reset(); last = null; status(); draw(); },
  undo(){ reset(); do { if (!game.undo()) break; } while (game.turn() !== "w"); last = null; status(); draw(); },
  level(){ depth = depth === 2 ? 3 : depth === 3 ? 1 : 2; return this.levelName(); },
  levelName: () => ["","слабый","обычный","сильный"][depth],
  // стол человека: позицию и чужие ходы присылает сервер, свои ходы отправляем туда же
  pvp: {
    open(v, send){
      reset(); net = {color: v.color, send: send.send, away: false}; table.setFlip(v.color === "b");
      game.load(v.state.fen); last = v.state.last || null;
      thinking = !game.isGameOver() && game.turn() !== myColor(); status(); draw();
    },
    view(v){
      net.away = Boolean(v.foe && v.foe.away);
      if (game.fen() === v.state.fen) return status();       // это наш собственный ход, он уже на доске
      const m = v.state.last;
      try { if (m) play(m); } catch (e) { moving = null; }  // отстали больше чем на ход — просто ставим позицию
      if (game.fen() !== v.state.fen) { game.load(v.state.fen); moving = null; last = m || null; }
      thinking = !game.isGameOver() && game.turn() !== myColor(); status(); draw();
    }
  },
  debug: {game, table, square, cellOf, color: myColor, state: () => ({selected, targets: targets.map(m => m.to), thinking, moving: !!moving})}
};
