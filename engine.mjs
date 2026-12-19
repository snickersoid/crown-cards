// Движок «Турнира Короны»: чистые правила, без сети и без состояния снаружи.
//
// Числа берутся из data/cards.json, который выгружает генератор страницы концепта,
// поэтому баланс правится в одном месте и страница с игрой не разъезжаются.
//
// Главное правило игры: карты между раундами НЕ восполняются, поэтому пас это не
// сдача, а экономия. Всё остальное обслуживает это решение.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATA = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'cards.json'), 'utf8'));
export const R = DATA.rules;
const LINES = ['ближний', 'дальний', 'осадная'];
const byName = new Map(DATA.cards.map((c) => [c.name, c]));

// Погода бьёт по обеим сторонам, поэтому какая линия чем накрывается — общая таблица.
const WEATHER_LINE = { 'Метель': 'ближний', 'Ледяной туман': 'дальний', 'Град': 'осадная' };

// Детерминированный генератор: одинаковый seed даёт одинаковую партию, иначе
// разбирать жалобу «мне не пришла карта» невозможно.
// Состояние генератора живёт ЧИСЛОМ внутри партии, а не в замыкании: иначе
// партию нельзя сохранить на диск и она умирает вместе с перезапуском сервиса.
function step(x0) {
  let x = x0 >>> 0 || 1;
  x ^= x << 13; x >>>= 0;
  x ^= x >> 17;
  x ^= x << 5; x >>>= 0;
  return x;
}

function rng(seed) {
  let x = seed >>> 0 || 1;
  const f = () => { x = step(x); return x / 4294967296; };
  f.get = () => x;
  return f;
}

// Бросок кости внутри идущей партии: двигает сохраняемое состояние.
function roll(st) {
  st.rndState = step(st.rndState);
  return st.rndState / 4294967296;
}

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const TIER_POWER = (DATA.collection && DATA.collection.tierPower) || [0, 1, 2, 3, 5];

let UID = 0;
function inst(name, tier = 0) {
  const c = byName.get(name);
  if (!c) throw new Error('нет такой карты: ' + name);
  const t = Math.max(0, Math.min(TIER_POWER.length - 1, tier | 0));
  return {
    uid: ++UID, name, kind: c.kind, line: c.line, base: c.power + TIER_POWER[t],
    text: c.text, icon: c.icon || '', tier: t, mods: 0, doubled: false,
  };
}

// ── колоды по умолчанию ──────────────────────────────────────────────────────
const CROWN_SPECIALS = ['Метель', 'Ледяной туман', 'Град', 'Ясное небо', 'Горн сбора',
  'Костёр приказов', 'Знамя Crownville', 'Сердце Гидры-10'];
const WALK_SPECIALS = ['Метель', 'Ледяной туман', 'Град', 'Ясное небо', 'Горн сбора',
  'Костёр приказов', 'Сердце Гидры-10'];

export function defaultDeck(side) {
  const out = [];
  for (const c of DATA.cards) {
    if (c.side !== side) continue;
    const n = c.kind === 'general' ? 1 : c.copies;
    for (let i = 0; i < n; i++) out.push(inst(c.name));
  }
  for (const n of side === 'crown' ? CROWN_SPECIALS : WALK_SPECIALS) out.push(inst(n));
  return out;
}

// Проверка колоды живёт рядом с правилами, а не в сервере: это правило игры,
// а не особенность хранения. Возвращает текст ошибки или null.
// Колода приходит списком {name, tier}. Старый формат (просто имена) читаем
// как серые карты, чтобы уже собранные колоды не пропали после обновления.
export function normalizeDeck(list) {
  if (!Array.isArray(list)) return [];
  return list.map((x) => (typeof x === 'string'
    ? { name: x, tier: 0 }
    : { name: String(x && x.name || ''), tier: Math.max(0, Math.min(4, (x && x.tier) | 0) || 0) }));
}

export function deckError(side, list) {
  const cards = normalizeDeck(list);
  if (!cards.length) return 'колода не передана';
  if (cards.length < R.deckMin) return 'в колоде минимум ' + R.deckMin + ' карт';
  if (cards.length > R.deckMax) return 'в колоде максимум ' + R.deckMax + ' карт';
  const count = new Map();
  let generals = 0;
  for (const it of cards) {
    const c = byName.get(it.name);
    if (!c) return 'неизвестная карта: ' + it.name;
    if (c.side !== 'any' && c.side !== side) return 'карта чужой стороны: ' + it.name;
    // Копии считаются по имени: зелёный и серый Пехотинец это один и тот же боец.
    count.set(it.name, (count.get(it.name) || 0) + 1);
    if (c.kind === 'general') generals++;
  }
  for (const [n, k] of count) {
    const c = byName.get(n);
    const max = c.kind === 'unit' ? Math.min(R.maxCopiesUnit, c.copies) : 1;
    if (k > max) return n + ': можно не больше ' + max + (max === 1 ? ' штуки' : ' штук');
  }
  if (generals !== R.generalsInDeck) return 'генералов должно быть ровно ' + R.generalsInDeck;
  return null;
}

export function deckFromNames(list) {
  return normalizeDeck(list).map((x) => inst(x.name, x.tier));
}

function emptyBoard() { return { 'ближний': [], 'дальний': [], 'осадная': [] }; }

export function newMatch({ seed = Date.now() & 0x7fffffff, sideA = 'crown', sideB = 'walkers',
  deckA = null, deckB = null, nftA = 0, nftB = 0, wxA = '', wxB = '' } = {}) {
  const rnd = rng(seed);
  const mk = (side, deck, nft, wx) => ({
    side,
    deck: shuffle(deck || defaultDeck(side), rnd),
    hand: [], board: emptyBoard(), grave: [],
    banner: {}, orders: [], leaderUsed: false, passed: false,
    // Гидры дают лишнюю замену в муллигане и два использования лидера.
    nft: Math.max(0, Math.min(3, nft | 0)),
    mulliganLeft: R.mulligan + (nft >= 1 ? 1 : 0),
    leaderLeft: nft >= 3 ? 2 : 1,
    nftUnits: 0, nftGeneral: false,
    // Вторая Гидра даёт иммунитет к одной погоде, выбранной заранее в профиле.
    wxImmune: nft >= 2 && LINES.includes(wx) ? wx : '',
    peek: null,
  });
  const st = {
    seed, round: 1, wins: { a: 0, b: 0 }, score: { a: 0, b: 0 }, over: false, winner: null,
    weather: {}, phase: 'mulligan',
    turn: rnd() < 0.5 ? 'a' : 'b',
    p: { a: mk(sideA, deckA, nftA, wxA), b: mk(sideB, deckB, nftB, wxB) },
    log: [], rndState: rnd.get(),
  };
  for (const k of ['a', 'b']) for (let i = 0; i < R.handSize; i++) draw(st, k);
  return st;
}

function draw(st, k) {
  const p = st.p[k];
  if (!p.deck.length) return null;
  const c = p.deck.pop();
  p.hand.push(c);
  return c;
}

const other = (k) => (k === 'a' ? 'b' : 'a');

// ── сила карты ───────────────────────────────────────────────────────────────
function weatherImmune(st, k, c, line) {
  if (c.name === 'Морак') return true;
  if (c.name === 'Светящийся волк' && line === 'ближний') return true;
  if (c.name === 'Лесной Страж' && line === 'дальний') return true;
  // Приказ «Осадный лагерь» закрывает от Града только свои осадные машины.
  if (line === 'осадная' && st.p[k].orders.includes('Приказ: Осадный лагерь')) return true;
  // «Тьма Сурмага»: своя погода не действует на своих.
  if (st.p[k].orders.includes('Приказ: Тьма Сурмага') && st.weather[line] === k) return true;
  // Объявленный до матча иммунитет второй Гидры.
  if (st.p[k].wxImmune === line) return true;
  return false;
}

function auras(st, k, c, line) {
  const p = st.p[k];
  const mates = p.board[line];
  let v = 0;
  const has = (n) => mates.some((m) => m.name === n);
  if (c.name === 'Пехотинец' && has('Страж Короны')) v += 1;
  if (c.name === 'Лучник' && has('Лесной Страж')) v += 1;
  if (c.name === 'Скелет' && has('Король Могильника')) v += 2;
  if (c.name === 'Копейщик' && mates.filter((m) => m.name === 'Копейщик').length > 1) v += 2;
  if (c.name === 'Конница' && st.p[other(k)].board[line].some((m) => m.name === 'Латник')) v -= 1;
  if (p.banner[line]) v += 1;
  for (const o of p.orders) {
    if (o === 'Приказ: Сомкнуть строй' && c.name === 'Пехотинец') v += 2;
    if (o === 'Приказ: Залп' && (c.name === 'Лучник' || c.name === 'Арбалетчик')) v += 2;
    if (o === 'Приказ: Зов Могильника' && c.name === 'Скелет') {
      v += p.grave.filter((g) => g.name === 'Скелет').length;
    }
  }
  return v;
}

export function power(st, k, c, line) {
  let base = c.base;
  if (st.weather[line] && !weatherImmune(st, k, c, line)) {
    base = c.name === 'Требушет' ? Math.max(0, base - 2) : 1;
  }
  let v = base + c.mods + auras(st, k, c, line);
  if (c.doubled) v *= 2;
  return Math.max(0, v);
}

export function total(st, k) {
  let s = 0;
  for (const l of LINES) for (const c of st.p[k].board[l]) s += power(st, k, c, l);
  return s;
}

// ── эффекты при выкладке ─────────────────────────────────────────────────────
function allUnits(st, k) {
  const out = [];
  for (const l of LINES) for (const c of st.p[k].board[l]) out.push({ c, line: l });
  return out;
}

function strongest(st, k, line = null) {
  let best = null;
  for (const { c, line: l } of allUnits(st, k)) {
    if (line && l !== line) continue;
    const v = power(st, k, c, l);
    if (!best || v > best.v) best = { c, line: l, v };
  }
  return best;
}

function kill(st, k, c, line) {
  const arr = st.p[k].board[line];
  const i = arr.indexOf(c);
  if (i < 0) return;
  arr.splice(i, 1);
  st.p[k].grave.push(c);
  if (c.name === 'Мокрица') {
    for (const { c: m } of allUnits(st, k)) if (m.name === 'Скелет') m.mods += 1;
    st.log.push({ t: 'shade', k });
  }
}

function onPlay(st, k, c, line, opt) {
  const p = st.p[k];
  const foe = other(k);
  // Потолок намеренный: +1 первым трём юнитам и +2 одному генералу за раунд,
  // то есть не больше +5. Без потолка одиннадцать юнитов дали бы +11 за раунд.
  if (p.nft >= 1 && c.kind === 'unit' && p.nftUnits < 3) { c.mods += 1; p.nftUnits++; }
  if (p.nft >= 2 && c.kind === 'general' && !p.nftGeneral) { c.mods += 2; p.nftGeneral = true; }
  switch (c.name) {
    case 'Скелет':
      // Орда помнит своих мёртвых: считаются и стоящие Скелеты, и уже павшие.
      // Синергия только по столу почти ничего не стоила, потому что стол чистится
      // каждый раунд, а карт за матч видно четырнадцать. Счёт по кладбищу и есть
      // обещанный «рост вдолгую»: в первом раунде Скелеты слабы, к третьему страшны.
      c.mods += allUnits(st, k).filter((x) => x.c.name === 'Скелет' && x.c !== c).length
        + p.grave.filter((g) => g.name === 'Скелет').length;
      break;
    case 'Нафт':
      c.mods += st.round - 1;
      break;
    case 'Арбалетчик': {
      const t = strongest(st, foe, 'дальний');
      if (t) { t.c.mods -= 1; st.log.push({ t: 'snipe', k, card: t.c.name, n: 1 }); }
      break;
    }
    case 'Конница': {
      const all = allUnits(st, foe);
      if (all.length) {
        const t = all[Math.floor(roll(st) * all.length)];
        t.c.mods -= 2;
        st.log.push({ t: 'charge', k, card: t.c.name, n: 2 });
      }
      break;
    }
    case 'Люмин':
      for (const m of st.p[foe].board[line]) m.mods -= 1;
      st.log.push({ t: 'herald', k });
      break;
    case 'Supreme Commander': {
      // Удваивает машину, а не себя: сам он генерал, а не осадное орудие.
      let t = null;
      for (const x of allUnits(st, k)) {
        if (x.line !== 'осадная' || x.c === c || x.c.kind !== 'unit') continue;
        const v = power(st, k, x.c, x.line);
        if (!t || v > t.v) t = { c: x.c, v };
      }
      if (t) { t.c.doubled = true; st.log.push({ t: 'double', k, card: t.c.name }); }
      break;
    }
    case 'Некромант': {
      const i = p.grave.findIndex((g) => g.name === 'Скелет');
      if (i >= 0) {
        const g = p.grave.splice(i, 1)[0];
        g.mods = 0; g.doubled = false;
        p.board['ближний'].push(g);
        st.log.push({ t: 'raiseSkeleton', k });
      }
      break;
    }
    case 'Око Сурмага': {
      // Смотрим три верхние и кладём наверх самую сильную: ботом и игроком одинаково.
      const top = p.deck.slice(-3);
      if (top.length) {
        let best = top[0];
        for (const t of top) if (t.base > best.base) best = t;
        p.deck.splice(p.deck.indexOf(best), 1);
        p.deck.push(best);
        st.log.push({ t: 'seer', k });
      }
      break;
    }
    case 'Василиск': {
      const i = p.hand.findIndex((h) => WEATHER_LINE[h.name]);
      if (i >= 0) {
        const w = p.hand.splice(i, 1)[0];
        st.weather[WEATHER_LINE[w.name]] = k;
        p.grave.push(w);
        st.log.push({ t: 'storm', k, card: w.name });
      }
      break;
    }
    case 'Метель': case 'Ледяной туман': case 'Град':
      st.weather[WEATHER_LINE[c.name]] = k;
      p.grave.push(c);
      return true;
    case 'Ясное небо':
      st.weather = {};
      p.grave.push(c);
      return true;
    case 'Горн сбора': {
      const l = opt && LINES.includes(opt) ? opt : bestOwnLine(st, k);
      for (const m of p.board[l]) m.doubled = true;
      p.grave.push(c);
      st.log.push({ t: 'horn', k, line: l });
      return true;
    }
    case 'Костёр приказов': {
      let best = 0;
      const cand = [];
      for (const kk of ['a', 'b']) {
        for (const { c: m, line: l } of allUnits(st, kk)) {
          const v = power(st, kk, m, l);
          if (v > best) { best = v; cand.length = 0; }
          if (v === best) cand.push({ kk, m, l });
        }
      }
      for (const x of cand) kill(st, x.kk, x.m, x.l);
      p.grave.push(c);
      st.log.push({ t: 'pyre', k, n: best });
      return true;
    }
    case 'Знамя Crownville': {
      const l = opt && LINES.includes(opt) ? opt : bestOwnLine(st, k);
      p.banner[l] = true;
      p.grave.push(c);
      st.log.push({ t: 'banner', k, line: l });
      return true;
    }
    case 'Сердце Гидры-10': {
      if (p.grave.length) {
        // Возвращаем только бойца: вернуть погоду было бы бесполезно и странно.
        const own = p.grave.filter((g) => g.kind === 'unit' || g.kind === 'general');
        if (!own.length) { p.grave.push(c); return true; }
        let best = own[0];
        for (const g of own) if (g.base > best.base) best = g;
        p.grave.splice(p.grave.indexOf(best), 1);
        best.mods = 0; best.doubled = false;
        p.hand.push(best);
        st.log.push({ t: 'heart', k, card: best.name });
      }
      p.grave.push(c);
      return true;
    }
    default:
      if (c.kind === 'order') {
        p.orders.push(c.name);
        if (c.name === 'Приказ: Клятва короне') { p.leaderLeft++; p.leaderUsed = false; }
        p.grave.push(c);
        return true;
      }
  }
  return false;
}

function bestOwnLine(st, k) {
  let best = LINES[0], v = -1;
  for (const l of LINES) {
    let s = 0;
    for (const c of st.p[k].board[l]) s += power(st, k, c, l);
    if (s > v) { v = s; best = l; }
  }
  return best;
}

// ── ходы ─────────────────────────────────────────────────────────────────────
export function legalMoves(st, k) {
  if (st.over || st.turn !== k || st.p[k].passed || st.phase !== 'play') return [];
  const out = [{ type: 'pass' }];
  for (const c of st.p[k].hand) {
    if (c.kind === 'unit' || c.kind === 'general') {
      const lines = c.line === 'любая' ? LINES : [c.line];
      for (const l of lines) {
        if (st.p[k].board[l].length < R.slots) out.push({ type: 'play', uid: c.uid, line: l });
      }
    } else {
      out.push({ type: 'play', uid: c.uid });
    }
  }
  if (st.p[k].leaderLeft > 0) out.push({ type: 'leader' });
  return out;
}

export function mulligan(st, k, uids = []) {
  const p = st.p[k];
  const n = Math.min(uids.length, p.mulliganLeft);
  for (let i = 0; i < n; i++) {
    const idx = p.hand.findIndex((c) => c.uid === uids[i]);
    if (idx < 0) continue;
    const c = p.hand.splice(idx, 1)[0];
    p.deck.unshift(c);
    draw(st, k);
    p.mulliganLeft--;
  }
  p.mulliganDone = true;
  if (st.p.a.mulliganDone && st.p.b.mulliganDone) {
    st.phase = 'play';
    for (const kk of ['a', 'b']) peek(st, kk);
  }
  return st;
}

function useLeader(st, k) {
  const p = st.p[k];
  if (p.leaderLeft <= 0) return;
  p.leaderLeft--;
  p.leaderUsed = p.leaderLeft <= 0;
  if (p.side === 'crown') {
    const cand = p.grave.filter((g) => (g.kind === 'unit' || g.kind === 'general') && g.base <= 5);
    if (cand.length) {
      const g = cand[cand.length - 1];
      p.grave.splice(p.grave.indexOf(g), 1);
      g.mods = 0; g.doubled = false;
      const l = g.line === 'любая' ? 'ближний' : g.line;
      p.board[l].push(g);
      st.log.push({ t: 'kingBack', k, card: g.name });
    }
  } else {
    const foe = st.p[other(k)];
    const cand = foe.grave.filter((g) => g.kind === 'unit' || g.kind === 'general');
    if (cand.length) {
      const g = cand[cand.length - 1];
      foe.grave.splice(foe.grave.indexOf(g), 1);
      const z = inst('Скелет');
      z.base = 3;
      p.board['ближний'].push(z);
      p.grave.push(g);
      st.log.push({ t: 'kingRaise', k, card: g.name });
    }
  }
}

// Что выложенная карта сделала на столе: сравниваем силу юнитов до и после хода.
// Журнал показывает это одной строкой («у кого сколько убавилось»), правила читать не нужно.
function effects(st, c, run) {
  const snap = () => {
    const m = new Map();
    for (const kk of ['a', 'b']) for (const l of LINES) for (const u of st.p[kk].board[l]) {
      m.set(u.uid, { k: kk, uid: u.uid, name: u.name, base: u.base, p: power(st, kk, u, l) });
    }
    return m;
  };
  const before = snap();
  const mark = st.log.length;
  run();
  const after = snap();
  const fx = { chg: [], gone: [], up: [], sum: { a: 0, b: 0 } };
  const seen = new Set();
  // Изменения силы группируем: «Лучник ×2 +1» вместо двух одинаковых строк.
  for (const [uid, b] of before) {
    const a = after.get(uid);
    if (!a) { fx.gone.push({ k: b.k, card: b.name }); continue; }
    const n = a.p - b.p;
    if (!n) continue;
    fx.sum[b.k] += n;
    const key = b.k + '|' + n + '|' + b.name;
    if (seen.has(key)) { fx.chg.find((g) => g.k === b.k && g.n === n && g.card === b.name).q++; continue; }
    seen.add(key);
    fx.chg.push({ k: b.k, card: b.name, n, q: 1 });
  }
  for (const [uid, a] of after) {
    if (before.has(uid)) continue;
    fx.up.push({ k: a.k, card: a.name, p: a.p, b: a.base, self: a.uid === c.uid ? 1 : 0 });
  }
  // Погода и возврат карты в руку силой юнитов не видны — берём из событий самого хода.
  for (const e of st.log.slice(mark)) {
    if (e.t === 'heart') fx.back = e.card;
    if (e.t === 'storm') { fx.storm = e.card; fx.wx = WEATHER_LINE[e.card]; }
  }
  if (c.kind === 'погода') fx.wx = WEATHER_LINE[c.name];
  if (c.name === 'Ясное небо') fx.clear = 1;
  return fx;
}

export function move(st, k, m) {
  if (st.over) return st;
  if (st.phase !== 'play') throw new Error('идёт муллиган');
  if (st.turn !== k) throw new Error('не ваш ход');
  const p = st.p[k];
  if (p.passed) throw new Error('вы уже спасовали');

  if (m.type === 'pass') {
    p.passed = true;
    st.log.push({ t: 'pass', k });
  } else if (m.type === 'leader') {
    useLeader(st, k);
  } else if (m.type === 'play') {
    const i = p.hand.findIndex((c) => c.uid === m.uid);
    if (i < 0) throw new Error('нет такой карты в руке');
    const c = p.hand[i];
    const isBoard = c.kind === 'unit' || c.kind === 'general';
    const line = isBoard ? (c.line === 'любая' ? (m.line || 'ближний') : c.line) : m.line;
    if (isBoard && p.board[line].length >= R.slots) throw new Error('линия занята');
    p.hand.splice(i, 1);
    // Карта встаёт на стол внутри effects: иначе она попадёт в «до» и её сила не будет видна.
    const fx = effects(st, c, () => {
      if (isBoard) p.board[line].push(c);
      onPlay(st, k, c, line, m.line);
    });
    st.log.push({ t: 'play', k, card: c.name, fx });
  } else throw new Error('неизвестный ход');

  advance(st, k);
  return st;
}

function advance(st, k) {
  const foe = other(k);
  const outOfCards = (kk) => !st.p[kk].hand.length;
  if (outOfCards(k)) st.p[k].passed = true;
  if (st.p.a.passed && st.p.b.passed) return endRound(st);
  st.turn = st.p[foe].passed ? k : foe;
}

// Взгляд в руку соперника: одна случайная карта, обновляется каждый раунд.
function peek(st, k) {
  const p = st.p[k];
  if (p.nft < 3) { p.peek = null; return; }
  const foe = st.p[k === 'a' ? 'b' : 'a'];
  if (!foe.hand.length) { p.peek = null; return; }
  const c = foe.hand[Math.floor(roll(st) * foe.hand.length)];
  p.peek = { name: c.name, tier: c.tier };
}

function endRound(st) {
  const ta = total(st, 'a'), tb = total(st, 'b');
  // Сумма очков за все раунды нужна как решающий довод: в турнире с призовым
  // фондом матч не может закончиться ничем, кто-то должен пройти дальше.
  st.score.a += ta; st.score.b += tb;
  if (ta > tb) { st.wins.a++; st.log.push({ t: 'round', k: 'a', a: ta, b: tb }); }
  else if (tb > ta) { st.wins.b++; st.log.push({ t: 'round', k: 'b', a: tb, b: ta }); }
  else st.log.push({ t: 'roundTie', a: ta });

  const loser = ta > tb ? 'b' : tb > ta ? 'a' : st.turn;
  for (const k of ['a', 'b']) {
    const p = st.p[k];
    for (const l of LINES) {
      for (const c of p.board[l]) { c.mods = 0; c.doubled = false; p.grave.push(c); }
      p.board[l] = [];
    }
    p.passed = false;
    p.nftUnits = 0; p.nftGeneral = false;
  }
  st.weather = {};

  if (st.wins.a >= R.winRounds || st.wins.b >= R.winRounds || st.round >= R.rounds) {
    st.over = true;
    st.winner = st.wins.a > st.wins.b ? 'a' : st.wins.b > st.wins.a ? 'b' : null;
    if (!st.winner) {
      st.winner = st.score.a > st.score.b ? 'a' : st.score.b > st.score.a ? 'b' : null;
      if (st.winner) st.log.push({ t: 'byScore', a: st.score.a, b: st.score.b });
    }
    st.log.push({ t: 'match', k: st.winner });
    return st;
  }
  st.round++;
  for (const k of ['a', 'b']) for (let i = 0; i < R.drawPerRound; i++) draw(st, k);
  for (const k of ['a', 'b']) peek(st, k);
  st.turn = loser;
  st.log.push({ t: 'newRound', n: st.round });
  return st;
}

// ── взгляд игрока: чужая рука и колода не показываются ───────────────────────
export function view(st, k) {
  const foe = other(k);
  // Линия обязана уезжать клиенту: без неё нельзя показать, куда карту можно
  // положить, а «любая» у генералов вообще перестаёт работать.
  const cardOut = (kk) => (c, l) => ({
    uid: c.uid, name: c.name, kind: c.kind, line: c.line, tier: c.tier, text: c.text,
    icon: c.icon || '', base: c.base, power: power(st, kk, c, l),
  });
  const boardOut = (kk) => {
    const o = {};
    for (const l of LINES) o[l] = st.p[kk].board[l].map((c) => cardOut(kk)(c, l));
    return o;
  };
  return {
    round: st.round, wins: st.wins, over: st.over, winner: st.winner, phase: st.phase,
    yourTurn: st.turn === k && !st.over, weather: st.weather,
    you: {
      side: st.p[k].side, hand: st.p[k].hand.map((c) => cardOut(k)(c, c.line)),
      board: boardOut(k), total: total(st, k), deck: st.p[k].deck.length,
      grave: st.p[k].grave.length, passed: st.p[k].passed,
      leaderUsed: st.p[k].leaderUsed, leaderLeft: st.p[k].leaderLeft,
      nft: st.p[k].nft, wxImmune: st.p[k].wxImmune || '',
      peek: st.p[k].peek || null, leader: DATA.leaders[st.p[k].side],
      mulliganLeft: st.p[k].mulliganLeft,
    },
    foe: {
      side: st.p[foe].side, hand: st.p[foe].hand.length, board: boardOut(foe),
      total: total(st, foe), deck: st.p[foe].deck.length, grave: st.p[foe].grave.length,
      passed: st.p[foe].passed, leaderUsed: st.p[foe].leaderUsed,
      leader: DATA.leaders[st.p[foe].side],
    },
    // Журнал разворачивается относительно смотрящего: «вы» это он, а не место «a».
    // Какая карта вернулась в руку соперника, игроку знать не положено.
    log: st.log.slice(-12).map((e) => {
      const o = { ...e, mine: e.k ? e.k === k : undefined };
      if (!o.mine) {
        if (o.t === 'heart') o.card = '';
        if (o.fx && o.fx.back) o.fx = { ...o.fx, back: '' };
      }
      return o;
    }),
  };
}
