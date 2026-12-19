// Сезонный турнир: вход в GRAM, очки за партии, призовой фонд.
//
// Формат выбран под наш размер: сетка на выбывание при пяти участниках это не
// турнир, а лотерея. Поэтому сезон идёт неделю, участники играют обычные
// рейтинговые партии, очки копятся, и фонд делится между первой тройкой.
//
// ⚠️ Призы НЕ уходят автоматически. У игры нет и не будет ключей от кошелька,
// поэтому по итогам сезона владельцу приходит готовый список: кому, сколько и
// на какой адрес. Выплату делает человек.

import { DATA } from './engine.mjs';
import * as store from './store.mjs';
import * as notify from './notify.mjs';

export const T = DATA.tourney;
const OWNER_ID = '<ADMIN_TG_ID>';

function now() { return Date.now(); }

export function current() {
  const db = store.seasons();
  if (!db.cur || db.cur.closed) return null;
  return db.cur;
}

export function ensureSeason() {
  const db = store.seasons();
  if (!db.cur || db.cur.closed) {
    db.n = (db.n || 0) + 1;
    db.cur = {
      id: db.n, startedAt: now(), endsAt: now() + T.days * 86400000,
      pool: 0, platform: 0, entries: {}, closed: false,
    };
    store.touch(); store.save();
  }
  return db.cur;
}

export function joined(uid) {
  const s = current();
  return Boolean(s && s.entries[uid]);
}

// Вход оплачен: записываем участника и пополняем фонд.
export function addEntry(uid, gram) {
  const s = ensureSeason();
  if (!s.entries[uid]) s.entries[uid] = { points: 0, wins: 0, games: 0, paid: 0, at: now() };
  s.entries[uid].paid += gram;
  const toPool = gram * T.poolPct / 100;
  s.pool = +(s.pool + toPool).toFixed(6);
  s.platform = +(s.platform + (gram - toPool)).toFixed(6);
  store.touch(); store.save();
  return s;
}

// Очки начисляются только за партии между участниками сезона: иначе можно было
// бы фармить очки о случайного новичка, который в турнире не участвует.
export function recordMatch(uidA, uidB, winner) {
  const s = current();
  if (!s) return;
  if (!s.entries[uidA] || !s.entries[uidB]) return;
  for (const [uid, won] of [[uidA, winner === 'a'], [uidB, winner === 'b']]) {
    const e = s.entries[uid];
    e.games++;
    e.points += won ? T.winPoints : T.lossPoints;
    if (won) e.wins++;
  }
  store.touch();
}

export function standings(limit = 20) {
  const s = current();
  if (!s) return [];
  return Object.entries(s.entries)
    .map(([uid, e]) => ({
      uid, name: (store.player(uid).name || 'Игрок'),
      points: e.points, wins: e.wins, games: e.games,
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins)
    .slice(0, limit);
}

export function view(uid) {
  const s = current();
  if (!s) return { active: false };
  const list = standings(20);
  const me = list.findIndex((x) => x.uid === uid);
  return {
    active: true, id: s.id, endsAt: s.endsAt, pool: +s.pool.toFixed(4),
    entryGram: T.entryGram, prizes: T.prizes, players: Object.keys(s.entries).length,
    joined: Boolean(s.entries[uid]), place: me >= 0 ? me + 1 : null,
    winPoints: T.winPoints, lossPoints: T.lossPoints,
    top: list.map((x) => ({ name: x.name, points: x.points, wins: x.wins, games: x.games })),
  };
}

// ── закрытие сезона ──────────────────────────────────────────────────────────
// Считаем призы и отправляем владельцу список на выплату. Ничего никуда не
// уходит само: денег у игры нет, ключей тем более.
export async function closeIfDue() {
  const s = current();
  if (!s || now() < s.endsAt) return null;
  s.closed = true;
  s.closedAt = now();

  const list = standings(3);
  const payouts = list.map((x, i) => ({
    place: i + 1, uid: x.uid, name: x.name,
    wallet: store.player(x.uid).wallet || '',
    gram: +(s.pool * T.prizes[i] / 100).toFixed(4),
    points: x.points,
  })).filter((x) => x.gram > 0);
  s.payouts = payouts;
  store.touch(); store.save();

  const lines = payouts.length
    ? payouts.map((p) => p.place + ' место · ' + p.name + ' · ' + p.gram + ' GRAM\n'
      + (p.wallet || 'кошелёк не привязан, спросить у игрока')).join('\n\n')
    : 'участников не было';
  await notify.send(OWNER_ID,
    'Сезон ' + s.id + ' в Турнире Короны закрыт.\n'
    + 'Участников: ' + Object.keys(s.entries).length + '\n'
    + 'Призовой фонд: ' + s.pool.toFixed(4) + ' GRAM\n'
    + 'Платформе: ' + s.platform.toFixed(4) + ' GRAM\n\n'
    + 'К выплате вручную:\n' + lines);

  ensureSeason();
  return s;
}

ensureSeason();
setInterval(() => { closeIfDue().catch(() => {}); }, 5 * 60 * 1000).unref();
