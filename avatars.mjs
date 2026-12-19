// Аватарки игроков таверны (07.12.2026): клиент шлёт свою в заголовке X-Avatar, сервер помнит её в памяти
// и показывает соперникам за столом и в зале. После перезапуска сервиса подтягивается с первым же запросом игрока.
const LIST = new Set(['fox', 'owl', 'bear', 'wolf', 'dwarf', 'elf', 'cat', 'raven', 'knight', 'pirate', 'goblin', 'witch']);
const AV = new Map();
export function noteAvatar(req, uid) {
  const a = String((req.get && req.get('X-Avatar')) || '').trim().toLowerCase();
  if (LIST.has(a)) AV.set(uid, a);
}
export const avatarOf = uid => AV.get(uid);
