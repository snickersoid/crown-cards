// Обмен картами между игроками.
//
// Правило простое и намеренно жёсткое: РАВНОЕ ЧИСЛО карт ОДНОГО уровня. Обмен
// не создаёт и не уничтожает карты, поэтому сломать им экономику нельзя, зато
// он решает главную боль коллекции: «нужна именно эта карта, а падает не она».

import * as store from './store.mjs';
import * as coll from './collection.mjs';
import * as notify from './notify.mjs';

const TTL = 24 * 3600 * 1000;

function cardsOf(uid, ids) {
  const c = coll.ensure(uid);
  const set = new Set(ids);
  return c.cards.filter((x) => set.has(x.id));
}

// Предложение: игрок выкладывает свои карты и говорит, что хочет взамен.
export function create(uid, giveIds, wantName, wantTier) {
  const give = cardsOf(uid, giveIds || []);
  if (!give.length) return { error: 'Выберите карты для обмена' };
  if (give.length > 5) return { error: 'За раз можно обменять не больше пяти карт' };
  const tier = give[0].tier;
  if (give.some((x) => x.tier !== tier)) {
    return { error: 'Все карты в предложении должны быть одного уровня' };
  }
  const wt = Number(wantTier);
  if (wt !== tier) return { error: 'Меняться можно только на карты того же уровня' };
  if (!wantName) return { error: 'Укажите, какую карту хотите' };

  const offers = store.offers();
  const mine = Object.values(offers).filter((o) => o.uid === uid && o.status === 'open');
  if (mine.length >= 3) return { error: 'Больше трёх предложений сразу не выставить' };

  const id = 'S' + Math.random().toString(36).slice(2, 8).toUpperCase();
  offers[id] = {
    id, uid, name: store.player(uid).name || 'Игрок',
    give: give.map((x) => ({ id: x.id, name: x.name, tier: x.tier, no: x.no })),
    wantName, wantTier: wt, count: give.length,
    at: Date.now(), status: 'open',
  };
  store.touch(); store.save();
  return offers[id];
}

export function cancel(uid, id) {
  const offers = store.offers();
  const o = offers[id];
  if (!o || o.uid !== uid) return { error: 'Предложение не найдено' };
  o.status = 'cancelled';
  store.touch(); store.save();
  return { ok: true };
}

export function list(uid) {
  const offers = store.offers();
  const now = Date.now();
  const out = [];
  for (const o of Object.values(offers)) {
    if (o.status !== 'open') continue;
    if (now - o.at > TTL) { o.status = 'expired'; store.touch(); continue; }
    out.push({ ...o, mine: o.uid === uid });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, 50);
}

// Принять обмен: отдаём то, что просили, забираем предложенное.
export function accept(uid, id, payIds) {
  const offers = store.offers();
  const o = offers[id];
  if (!o || o.status !== 'open') return { error: 'Предложение уже неактуально' };
  if (o.uid === uid) return { error: 'Это ваше собственное предложение' };

  const pay = cardsOf(uid, payIds || []);
  if (pay.length !== o.count) return { error: 'Нужно отдать ровно ' + o.count + ' карт' };
  if (pay.some((x) => x.name !== o.wantName || x.tier !== o.wantTier)) {
    return { error: 'Не те карты: нужны «' + o.wantName + '» уровня ' + o.wantTier };
  }

  // Карты автора могли уйти в слияние или сжигание, пока предложение висело.
  const owner = coll.ensure(o.uid);
  const giveIds = new Set(o.give.map((x) => x.id));
  const giving = owner.cards.filter((x) => giveIds.has(x.id));
  if (giving.length !== o.count) {
    o.status = 'broken';
    store.touch(); store.save();
    return { error: 'Автор уже потратил эти карты, предложение снято' };
  }

  const mineColl = coll.ensure(uid);
  const payIdSet = new Set(pay.map((x) => x.id));
  owner.cards = owner.cards.filter((x) => !giveIds.has(x.id));
  mineColl.cards = mineColl.cards.filter((x) => !payIdSet.has(x.id));
  for (const c of giving) mineColl.cards.push(c);
  for (const c of pay) owner.cards.push(c);

  o.status = 'done';
  o.takenBy = uid;
  o.doneAt = Date.now();
  store.touch(); store.save();

  notify.send(o.uid, 'Ваш обмен состоялся: отдали ' + o.count + ' карт, получили «'
    + o.wantName + '».').catch(() => {});
  return { ok: true, got: giving.map((x) => ({ name: x.name, tier: x.tier, no: x.no })) };
}
