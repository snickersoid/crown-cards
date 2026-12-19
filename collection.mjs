// Коллекция: паки, пыль, слияние, номера печати.
//
// Карты хранятся поштучно, а не счётчиками, потому что у каждой свой номер
// выпуска: две одинаковые серые Катапульты это разные вещи, и низкий номер
// ценится. Счётчиками номер не выразить.
//
// Числа берутся из data/cards.json, куда их выгружает генератор страницы, так
// что шансы паков в игре и на странице заведомо одни и те же.

import { DATA } from './engine.mjs';
import * as store from './store.mjs';

export const C = DATA.collection;
const POOL = DATA.cards;

// Вес карты в паке равен числу её копий в колоде: Скелеты должны сыпаться чаще
// генералов, иначе редкость перестанет что-либо значить.
const WEIGHTED = [];
for (const c of POOL) {
  const w = c.kind === 'unit' ? c.copies : 1;
  for (let i = 0; i < w; i++) WEIGHTED.push(c.name);
}

function pickName() { return WEIGHTED[Math.floor(Math.random() * WEIGHTED.length)]; }

function pickTier(odds) {
  const sum = odds.reduce((a, b) => a + b, 0) || 1;
  let r = Math.random() * sum;
  for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r < 0) return i; }
  return 0;
}

export function packByName(name) { return C.packs.find((p) => p.name === name) || null; }

// ── стартовый набор ──────────────────────────────────────────────────────────
// Новичок получает по одной серой каждой карты: играть можно сразу, а паки
// нужны не чтобы начать, а чтобы расти. Иначе первый вход упирается в витрину.
// Стартовый набор это ДВЕ ГОТОВЫЕ КОЛОДЫ в сером, а не по одной карте каждого
// вида. По одной не хватало даже на минимальные 25 карт: юниты идут по 2-3
// копии, и новичок упирался в «в колоде минимум 25» на пустом месте.
const STARTER_V = 2;
function starterCounts() {
  const m = new Map();
  for (const c of POOL) m.set(c.name, c.kind === 'unit' ? c.copies : 1);
  return m;
}

export function ensure(uid, name) {
  const p = store.player(uid, name);
  if (!p.coll) p.coll = { cards: [], dust: 0, freeAt: 0, opened: 0, chest: [], starter: 0 };
  if (!p.coll.chest) { p.coll.chest = []; store.touch(); }
  if ((p.coll.starter || 0) < STARTER_V) {
    // Догоняем набор до нового: у кого уже есть карты, добираем недостающее,
    // а не выдаём заново, иначе старые игроки получили бы двойной комплект.
    const have = new Map();
    for (const x of p.coll.cards) have.set(x.name, (have.get(x.name) || 0) + 1);
    for (const [n, need] of starterCounts()) {
      for (let i = have.get(n) || 0; i < need; i++) add(p, n, 0);
    }
    p.coll.starter = STARTER_V;
    store.touch();
  }
  return p.coll;
}

// ── сундук ───────────────────────────────────────────────────────────────────
// Купленный или полученный пак ложится в сундук и ждёт, пока игрок сам его
// вскроет. Так покупка не пропадает при обрыве связи и не открывается впопыхах.
export function grantPack(uid, packName, src) {
  const pack = packByName(packName);
  if (!pack) return null;
  const p = store.player(uid);
  ensure(uid);
  const item = { id: store.nextCardId(), pack: packName, src: src || 'free', at: Date.now() };
  p.coll.chest.push(item);
  store.touch(); store.save();
  return item;
}

function add(p, name, tier) {
  const no = store.nextPrint(name);
  const card = { id: store.nextCardId(), name, tier, no };
  p.coll.cards.push(card);
  return card;
}

// ── паки ─────────────────────────────────────────────────────────────────────
// Забрать бесплатный пак: он не вскрывается сразу, а ложится в сундук.
export function claimFree(uid) {
  const pack = C.packs.find((x) => x.cooldownH);
  if (!pack) return { error: 'Бесплатного пака нет' };
  const p = store.player(uid);
  ensure(uid);
  const now = Date.now();
  if (now < (p.coll.freeAt || 0)) {
    const left = Math.ceil((p.coll.freeAt - now) / 60000);
    return { error: 'Бесплатный пак будет доступен через ' + left + ' мин' };
  }
  p.coll.freeAt = now + pack.cooldownH * 3600 * 1000;
  const item = grantPack(uid, pack.name, 'free');
  return { item, freeAt: p.coll.freeAt };
}

// Вскрытие берёт пак ИЗ СУНДУКА: выдать карты можно только за реально
// лежащий там пак, поэтому подделать открытие из клиента нечем.
export function openFromChest(uid, itemId) {
  const p = store.player(uid);
  ensure(uid);
  const i = p.coll.chest.findIndex((x) => x.id === Number(itemId));
  if (i < 0) return { error: 'Такого пака нет в сундуке' };
  const item = p.coll.chest[i];
  const pack = packByName(item.pack);
  if (!pack) return { error: 'Пак неизвестен' };
  p.coll.chest.splice(i, 1);

  const out = [];
  for (let k = 0; k < pack.cards; k++) {
    const tier = k === 0 ? pack.guarantee : pickTier(pack.odds);
    out.push(add(p, pickName(), tier));
  }
  p.coll.opened = (p.coll.opened || 0) + 1;
  store.touch();
  store.save();
  return { cards: out.map(decorate), pack: item.pack };
}

// ── пыль ─────────────────────────────────────────────────────────────────────
export function burn(uid, ids) {
  const p = store.player(uid);
  ensure(uid);
  const set = new Set(ids || []);
  if (!set.size) return { error: 'Нечего сжигать' };
  let got = 0;
  const keep = [];
  for (const c of p.coll.cards) {
    if (set.has(c.id)) got += C.burn[c.tier] || 0;
    else keep.push(c);
  }
  if (!got) return { error: 'Таких карт у вас нет' };
  p.coll.cards = keep;
  p.coll.dust += got;
  store.touch(); store.save();
  return { dust: p.coll.dust, got };
}

export function buy(uid, name, tier) {
  const p = store.player(uid);
  ensure(uid);
  const t = Number(tier) || 0;
  const price = C.buy[t];
  if (!price) return { error: 'Карту такого уровня можно получить только слиянием' };
  if (!POOL.some((c) => c.name === name)) return { error: 'Нет такой карты' };
  if (p.coll.dust < price) return { error: 'Не хватает пыли: нужно ' + price };
  p.coll.dust -= price;
  const card = add(p, name, t);
  store.touch(); store.save();
  return { dust: p.coll.dust, card: decorate(card) };
}

// ── слияние ──────────────────────────────────────────────────────────────────
export function merge(uid, ids) {
  const p = store.player(uid);
  ensure(uid);
  const chosen = p.coll.cards.filter((c) => (ids || []).includes(c.id));
  if (chosen.length !== C.mergeNeed) {
    return { error: 'Нужно ровно ' + C.mergeNeed + ' карты' };
  }
  const { name, tier } = chosen[0];
  if (chosen.some((c) => c.name !== name || c.tier !== tier)) {
    return { error: 'Сливать можно только одинаковые карты одного уровня' };
  }
  if (tier >= C.tierNames.length - 1) return { error: 'Выше оранжевой уровня нет' };
  const cost = C.mergeCost[tier];
  if (p.coll.dust < cost) return { error: 'Не хватает пыли: нужно ' + cost };

  const ids2 = new Set(chosen.map((c) => c.id));
  // Новая карта наследует лучший номер из трёх: копить низкие номера имеет смысл.
  const bestNo = Math.min(...chosen.map((c) => c.no));
  p.coll.cards = p.coll.cards.filter((c) => !ids2.has(c.id));
  p.coll.dust -= cost;
  const card = { id: store.nextCardId(), name, tier: tier + 1, no: bestNo };
  p.coll.cards.push(card);
  store.touch(); store.save();
  return { card: decorate(card), dust: p.coll.dust };
}

// ── связь с колодой ──────────────────────────────────────────────────────────
// В бой можно взять только то, что реально лежит в коллекции. Проверяем здесь,
// а не в движке: движок знает правила игры, а не то, кто чем владеет.
export function ownedCounts(uid) {
  const c = ensure(uid);
  const m = new Map();
  for (const x of c.cards) {
    const k = x.name + '|' + x.tier;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

// Возвращает текст ошибки или null. Список приходит уже нормализованным.
export function ownsDeck(uid, deck) {
  const have = ownedCounts(uid);
  const need = new Map();
  for (const it of deck) {
    const k = it.name + '|' + it.tier;
    need.set(k, (need.get(k) || 0) + 1);
  }
  for (const [k, n] of need) {
    if ((have.get(k) || 0) < n) {
      const [name, tier] = k.split('|');
      return 'в коллекции не хватает: ' + name + ' (' + C.tierNames[Number(tier)] + ')';
    }
  }
  return null;
}

// ── витрина ──────────────────────────────────────────────────────────────────
function decorate(c) {
  const meta = POOL.find((x) => x.name === c.name) || {};
  return {
    id: c.id, name: c.name, tier: c.tier, no: c.no,
    tierName: C.tierNames[c.tier], kind: meta.kind, line: meta.line, icon: meta.icon || '',
    side: meta.side, text: meta.text,
    power: (meta.power || 0) + (C.tierPower[c.tier] || 0),
    base: meta.power || 0,
  };
}

export function collection(uid, name) {
  const coll = ensure(uid, name);
  const cards = coll.cards.map(decorate)
    .sort((a, b) => (b.tier - a.tier) || (a.name < b.name ? -1 : 1) || (a.no - b.no));
  return {
    dust: coll.dust, opened: coll.opened || 0, freeAt: coll.freeAt || 0,
    chest: (coll.chest || []).map((x) => ({ id: x.id, pack: x.pack, src: x.src, at: x.at })),
    total: cards.length,
    unique: new Set(cards.map((c) => c.name)).size,
    poolSize: POOL.length,
    cards,
    packs: C.packs, tierNames: C.tierNames, burnTable: C.burn,
    buyTable: C.buy, mergeCost: C.mergeCost, mergeNeed: C.mergeNeed,
  };
}
