// Приглашения и ежедневные задания.
//
// Награды намеренно ВНУТРИИГРОВЫЕ: пыль и паки. Платить рефералам настоящими
// деньгами игра не может, потому что у неё нет и не будет ключей от кошелька,
// а обещать выплату, которую делает человек вручную, нечестно.

import * as store from './store.mjs';
import * as coll from './collection.mjs';
import * as notify from './notify.mjs';
import { isBlocked } from './blocked.mjs';   // LIDIYA 23.11.2026

// ── приглашения ──────────────────────────────────────────────────────────────
const REF_DUST = 50;              // за пришедшего по ссылке
const REF_PACK = 'Походный';      // за первую покупку приглашённого

// via — откуда пришёл: 'bot' (нажал «Старт» по ссылке ?start=) или 'app' (открыл игру по ?startapp=).
export function attachRef(uid, refCode, via, name) {
  const inviter = String(refCode || '').replace(/^r/i, '');
  uid = String(uid);
  if (!inviter || inviter === uid || !/^\d+$/.test(inviter)) return null;
  if (isBlocked(inviter) || isBlocked(uid)) return null;   // LIDIYA 23.11.2026
  const p = store.player(uid, name);
  if (p.ref) return null;                       // приглашение засчитывается один раз
  if (p.stats && p.stats.games > 0) return null; // не переманиваем уже играющих
  p.ref = inviter; p.refAt = Date.now(); p.refVia = via || 'app';
  const inv = store.player(inviter);
  inv.refs = inv.refs || [];
  if (!inv.refs.includes(uid)) inv.refs.push(uid);
  coll.ensure(inviter);
  const c = store.player(inviter).coll;
  c.dust += REF_DUST;
  store.touch(); store.save();
  notify.send(inviter, notify.tr(inviter, 'По вашей ссылке пришёл новый игрок: {name}. Начислено {d} пыли.',
    { name: p.name || 'Игрок', d: REF_DUST })).catch(() => {});
  return inviter;
}

// Приглашённый что-то купил: пригласившему пак. Один раз на приглашённого.
// Каждую оплату считаем у приглашённого (число и сумма GRAM) — пригласивший видит это в списке.
export function refPaid(uid, gram) {
  const p = store.player(uid);
  if (p.ref) {
    p.buys = (p.buys || 0) + 1;
    p.paidGram = Math.round(((p.paidGram || 0) + (Number(gram) || 0)) * 1000) / 1000;
    p.lastBuyAt = Date.now();
    store.touch();
  }
  if (!p.ref || p.refPaidDone) return;
  p.refPaidDone = true;
  coll.grantPack(p.ref, REF_PACK, 'ref');
  store.touch(); store.save();
  notify.send(p.ref, 'Приглашённый вами игрок сделал первую покупку. '
    + 'Пак «' + REF_PACK + '» лежит в сундуке.').catch(() => {});
}

export function refInfo(uid) {
  const p = store.player(uid);
  // Приглашать может только тот, у кого есть чат: ссылка ведёт в бота, а гость
  // опознан ключом браузера, и вести к нему некуда.
  const tg = /^\d+$/.test(String(uid));
  return {
    tg,
    code: tg ? 'r' + uid : '',
    link: tg ? 'https://t.me/CrownCards_game?startapp=r' + uid : '',
    invited: (p.refs || []).length,
    totals: refTotals(p.refs || []),
    // кто пришёл по ссылке: имя и сколько партий сыграл (свежие сверху, не больше 100)
    list: (p.refs || []).slice(-100).reverse().map((id) => {
      const q = store.player(id);
      return { name: q.name || 'Игрок', games: (q.stats && q.stats.games) || 0, bought: Boolean(q.refPaidDone),
        at: q.refAt || q.at || 0, via: q.refVia || 'app', wins: (q.stats && q.stats.wins) || 0,
        wallet: Boolean(q.wallet), buys: q.buys || (q.refPaidDone ? 1 : 0), gram: q.paidGram || 0,
        deps: q.deps || 0, depCrown: q.depCrown || 0 };
    }),
    dustPerInvite: REF_DUST, packPerPurchase: REF_PACK,
    invitedBy: p.ref || null,
  };
}

// Приглашённый пополнил баланс CROWN: при первом пополнении говорим пригласившему.
export function refDeposit(uid, crown) {
  const p = store.player(uid);
  if (!p.ref || p.refDepTold) return;
  p.refDepTold = true;
  store.touch();
  notify.send(p.ref, notify.tr(p.ref, 'Приглашённый вами игрок {name} пополнил баланс на {n} CROWN.',
    { name: p.name || 'Игрок', n: crown })).catch(() => {});
}

// Сводка воронки: пришли → играли → кошелёк → пополнили (CROWN) → купили (GRAM).
function refTotals(ids) {
  const t = { joined: ids.length, played: 0, wallet: 0, deposited: 0, crown: 0, buyers: 0, gram: 0 };
  for (const id of ids) {
    const q = store.player(id);
    if (q.stats && q.stats.games) t.played++;
    if (q.wallet) t.wallet++;
    if (q.deps) { t.deposited++; t.crown += q.depCrown || 0; }
    if (q.buys || q.refPaidDone) t.buyers++;
    t.gram += q.paidGram || 0;
  }
  t.gram = Math.round(t.gram * 1000) / 1000;
  t.crown = Math.round(t.crown * 100) / 100;
  return t;
}

// ── ежедневные задания ───────────────────────────────────────────────────────
// Список короткий намеренно: задание должно закрываться обычной игрой, а не
// превращаться в работу.
const TASKS = [
  { id: 'play', title: 'Сыграть партию', need: 1, dust: 20 },
  { id: 'win', title: 'Выиграть партию', need: 1, dust: 40 },
  { id: 'open', title: 'Вскрыть пак', need: 1, dust: 10 },
  { id: 'pvp', title: 'Сыграть с живым соперником', need: 1, dust: 30 },
];

function dayKey() {
  const d = new Date();
  return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate();
}

function daily(uid) {
  const p = store.player(uid);
  const key = dayKey();
  if (!p.daily || p.daily.day !== key) {
    p.daily = { day: key, done: {}, claimed: {} };
    store.touch();
  }
  return p.daily;
}

export function bump(uid, id, n = 1) {
  if (!uid) return;
  const d = daily(uid);
  d.done[id] = (d.done[id] || 0) + n;
  store.touch();
}

export function tasks(uid) {
  const d = daily(uid);
  return TASKS.map((t) => ({
    ...t, done: Math.min(d.done[t.id] || 0, t.need),
    ready: (d.done[t.id] || 0) >= t.need && !d.claimed[t.id],
    claimed: Boolean(d.claimed[t.id]),
  }));
}

export function claim(uid, id) {
  const t = TASKS.find((x) => x.id === id);
  if (!t) return { error: 'Нет такого задания' };
  const d = daily(uid);
  if (d.claimed[id]) return { error: 'Уже получено' };
  if ((d.done[id] || 0) < t.need) return { error: 'Задание ещё не выполнено' };
  d.claimed[id] = 1;
  coll.ensure(uid);
  store.player(uid).coll.dust += t.dust;
  store.touch(); store.save();
  return { dust: store.player(uid).coll.dust, got: t.dust };
}
