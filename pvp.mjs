// Проверка PvP целиком: два «игрока» встают в очередь, находят друг друга и
// доигрывают партию до конца через живой домен. Заодно проверяется, что каждый
// видит только свою руку и что ход нельзя сделать за соперника.
const BASE = 'https://cards.crownville.online';

function player(tag) {
  return async (p, body, method) => {
    const r = await fetch(BASE + p, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', 'X-Guest': tag },
      body: body ? JSON.stringify(body) : undefined,
    });
    return r.json();
  };
}

const A = player('probe-a-' + Date.now());
const B = player('probe-b-' + Date.now());

let a = await A('/api/queue', { side: 'crown' });
console.log('первый встал в очередь:', a.status, '· в очереди', a.inQueue);
let b = await B('/api/queue', { side: 'walkers' });
if (!b.id) throw new Error('соперник не подобрался: ' + JSON.stringify(b));
console.log('второй подобрался, партия', b.id, '· место', b.seat, '· соперник', b.foeName);

a = await A('/api/queue/check');
console.log('первый увидел партию:', a.id === b.id ? 'ту же' : 'ДРУГУЮ (ошибка)',
  '· место', a.seat);

const MID = b.id;
// Чужую партию трогать нельзя.
const stranger = await player('probe-c')('/api/' + MID);
console.log('посторонний получает:', stranger.error || 'ДОСТУП (ошибка)');
// Ход за соперника тоже.
const notYours = await (a.yourTurn ? B : A)('/api/' + MID + '/move', { type: 'pass' });
console.log('ход не в свою очередь:', notYours.error || 'ПРОШЁЛ (ошибка)');

for (const [name, f] of [['первый', A], ['второй', B]]) {
  const st = await f('/api/' + MID);
  await f('/api/' + MID + '/mulligan', { uids: st.you.hand.slice(0, 2).map((c) => c.uid) });
}
a = await A('/api/' + MID);
console.log('после муллигана фаза', a.phase, '· рука соперника видна как число:', a.foe.hand);

let guard = 0;
while (!a.over && guard++ < 200) {
  const meFirst = a.yourTurn;
  const f = meFirst ? A : B;
  let s = await f('/api/' + MID);
  if (!s.yourTurn) { console.log('никто не ходит, стоп'); break; }
  const units = s.you.hand.filter((c) => c.kind === 'unit' || c.kind === 'general');
  let m = { type: 'pass' };
  if (units.length && s.you.hand.length > 3) {
    const c = units.sort((x, y) => y.power - x.power)[0];
    const line = c.line === 'любая' ? 'ближний' : c.line;
    if (s.you.board[line].length < 6) m = { type: 'play', uid: c.uid, line };
  }
  await f('/api/' + MID + '/move', m);
  a = await A('/api/' + MID);
}

console.log('итог: раунды', a.wins.a + ':' + a.wins.b,
  '· победитель', a.winner === 'a' ? 'первый' : a.winner === 'b' ? 'второй' : 'ничья');
console.log('последние события:');
for (const l of a.log.slice(-5)) console.log('  ', l);
