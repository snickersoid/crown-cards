// Сквозная проверка: играем полную партию через живой домен, как игрок из
// браузера. Симуляция этого не ловит — тут проверяется сеть, сериализация и то,
// что бот действительно доигрывает свою часть перед ответом.
const BASE = 'https://cards.crownville.online';

async function call(p, body) {
  const r = await fetch(BASE + p, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Guest': 'e2e-probe' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (j.error) throw new Error(p + ': ' + j.error);
  return j;
}

const LINES = ['ближний', 'дальний', 'осадная'];

let played = 0, passes = 0;
let s = await call('/api/new', { side: 'crown' });
const id = s.id;
console.log('партия', id, 'сторона', s.you.side, 'против', s.foe.side);

s = await call('/api/' + id + '/mulligan', { uids: s.you.hand.slice(0, 2).map((c) => c.uid) });
console.log('после муллигана фаза', s.phase, 'рука', s.you.hand.length);

let guard = 0;
while (!s.over && guard++ < 120) {
  if (!s.yourTurn) { console.log('ход не наш при фазе', s.phase, 'пас', s.you.passed); break; }
  // Простая манера: кладём самую сильную карту, а когда рука мала, пасуем.
  const units = s.you.hand.filter((c) => c.kind === 'unit' || c.kind === 'general');
  let m;
  if (!units.length || s.you.hand.length <= 2) { m = { type: 'pass' }; passes++; }
  else {
    const c = units.sort((x, y) => y.power - x.power)[0];
    const line = c.line === 'любая' ? 'ближний' : c.line;
    if (s.you.board[line].length >= 6) { m = { type: 'pass' }; passes++; }
    else { m = { type: 'play', uid: c.uid, line }; played++; }
  }
  s = await call('/api/' + id + '/move', m);
}

console.log('раунд', s.round, 'счёт раундов', s.wins.a + ':' + s.wins.b);
console.log('выложено карт', played, 'пасов', passes);
console.log('итог:', s.over ? (s.winner === 'a' ? 'победа игрока' : s.winner === 'b' ? 'победа бота' : 'ничья') : 'не доиграна');
console.log('последние события:');
for (const l of s.log.slice(-6)) console.log('  ', l);
