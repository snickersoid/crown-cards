// Русские шашки. Доска: массив 64, клетка = row*8+col, row 0 наверху (сторона Орды).
// Фишка: {side:"w"|"b", king:bool}. Белые (Корона) идут вверх, row уменьшается.
const DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
const inside = (r,c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = s => s === "w" ? "b" : "w";
const lastRow = side => side === "w" ? 0 : 7;

export function startState(){
  const board = Array(64).fill(null);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++)
    if ((r+c) % 2 === 1 && (r < 3 || r > 4)) board[r*8+c] = {side: r < 3 ? "b" : "w", king:false};
  return {board, turn:"w", quiet:0};
}

// продолжения боя из клетки: [{path:[клетки], taken:[клетки], king}]
function captures(board, from, piece, taken){
  const r = from >> 3, c = from & 7, out = [];
  for (const [dr,dc] of DIRS) {
    let y = r+dr, x = c+dc;
    if (piece.king) while (inside(y,x) && !board[y*8+x]) { y += dr; x += dc; }
    if (!inside(y,x)) continue;
    const victim = y*8+x, v = board[victim];
    if (!v || v.side === piece.side || taken.includes(victim)) continue;   // битую повторно не бьют
    const landings = [];
    for (let ly = y+dr, lx = x+dc; inside(ly,lx) && !board[ly*8+lx]; ly += dr, lx += dc) {
      landings.push(ly*8+lx);
      if (!piece.king) break;
    }
    const options = landings.map(to => {
      const king = piece.king || (to >> 3) === lastRow(piece.side);
      const next = captures(board, to, {side:piece.side, king}, [...taken, victim]);
      return {to, king, next};
    });
    // дамка обязана встать так, чтобы можно было бить дальше, если такое поле есть
    const going = options.filter(o => o.next.length);
    for (const o of (going.length ? going : options)) {
      if (!o.next.length) out.push({path:[o.to], taken:[victim], king:o.king});
      else for (const n of o.next) out.push({path:[o.to, ...n.path], taken:[victim, ...n.taken], king:n.king});
    }
  }
  return out;
}

export function legalMoves(state){
  const {board, turn} = state, jumps = [], steps = [];
  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || p.side !== turn) continue;
    // бьющая фишка на время хода снята с доски, чтобы не мешать самой себе
    board[from] = null;
    for (const j of captures(board, from, p, [])) jumps.push({from, ...j});
    board[from] = p;
    const r = from >> 3, c = from & 7;
    for (const [dr,dc] of DIRS) {
      if (!p.king && dr !== (turn === "w" ? -1 : 1)) continue;
      for (let y = r+dr, x = c+dc; inside(y,x) && !board[y*8+x]; y += dr, x += dc) {
        steps.push({from, path:[y*8+x], taken:[], king: p.king || y === lastRow(turn)});
        if (!p.king) break;
      }
    }
  }
  return jumps.length ? jumps : steps;     // бить обязательно
}

export function applyMove(state, move){
  const board = state.board.slice(), p = board[move.from];
  board[move.from] = null;
  for (const i of move.taken) board[i] = null;
  board[move.path[move.path.length-1]] = {side:p.side, king:move.king};
  const quiet = move.taken.length || !p.king ? 0 : state.quiet + 1;
  return {board, turn: other(state.turn), quiet};
}

// null: игра идёт; "w"/"b": победитель; "draw": ничья
export function result(state){
  if (state.quiet >= 30) return "draw";            // по 15 ходов одними дамками без боя
  return legalMoves(state).length ? null : other(state.turn);
}

function evaluate(state){
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const r = i >> 3, c = i & 7;
    let v = p.king ? 330 : 100 + (p.side === "w" ? 7-r : r)*6;
    v += (c === 0 || c === 7) ? 4 : 0;
    v += !p.king && r === (p.side === "w" ? 7 : 0) ? 8 : 0;      // держать задний ряд
    sum += p.side === state.turn ? v : -v;
  }
  return sum;
}

function search(state, depth, alpha, beta){
  if (state.quiet >= 30) return 0;
  const moves = legalMoves(state);
  if (!moves.length) return -100000 - depth;
  if (depth <= 0 && !moves[0].taken.length) return evaluate(state);   // бой всегда досчитываем
  let best = -Infinity;
  for (const m of moves) {
    const v = -search(applyMove(state, m), depth-1, -beta, -alpha);
    best = Math.max(best, v); alpha = Math.max(alpha, v);
    if (alpha >= beta) break;
  }
  return best;
}

export function bestMove(state, depth, random = Math.random){
  let best = null, bestV = -Infinity;
  for (const m of legalMoves(state)) {
    const v = -search(applyMove(state, m), depth-1, -Infinity, -bestV + 8) + random()*7;
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}
