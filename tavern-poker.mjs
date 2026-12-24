// Покер в таверне: техасский холдем, до 6 мест за столом (люди и боты).
// Правила считает сервер, клиент только рисует: чужие карты до вскрытия уходят числом.
// Стол с ботами играется на бесплатные фишки: у кого их не стало, получает новый стек.
// Стол людей — на Голд, бесплатную валюту таверны (tavern-gold.mjs): за стол берут Голд со своего
// счёта, итог раздачи уходит на счёт. К CROWN, кошелькам и общей базе (data/) модуль не подключён.
import express from 'express';
import {appendFile, mkdir} from 'fs/promises';
import {newDeck, shuffle, evaluate, HANDS, botDecide} from './web/tavern-po4zvhf6/poker-rules.js';
import * as gold from './tavern-gold.mjs';
import * as crown from './crownpoker.mjs';   // столы на CROWN (07.12)
import { noteAvatar, avatarOf } from './avatars.mjs';
import { badge as cardBadge } from './cardnft.mjs';     // значок держателя NFT-карт колоды (09.12)
// субботний покерный турнир (saturday.mjs, 08.12): столы турнира — обычные столы на турнирных фишках, r.tour
let TH = null, NOW = () => Date.now();
export function tourHooks(h) { TH = h; }
// Журнал раздач (23.12): logs/hands-ГГГГ-ММ-ДД.jsonl, одна строка на раздачу, только после её конца. Пишется вдогонку, ошибка записи игру не трогает.
// Карты всех игроков внутри — файл лежит вне web/ и наружу не отдаётся.
let HANDLOG = new URL('./logs/', import.meta.url), handQ = Promise.resolve();
export function setHandLog(dir) { HANDLOG = dir; }
export const handLogDone = () => handQ;
function handLog(r, h) {
  try {
    if (!HANDLOG || h.logged) return;
    h.logged = true;
    const at = new Date(NOW()).toISOString(), dir = HANDLOG;
    const line = JSON.stringify({
      at, tour: r.tour ? r.tour.tid : undefined, table: r.tour ? r.tour.no : undefined, room: r.code, hand: h.n,
      money: r.tour ? 'tour' : r.crown ? 'crown' : r.gold ? 'gold' : 'chips', sb: r.sb, bb: r.bb, ante: r.ante || 0, button: h.dealer,
      seats: h.s.map((p, i) => (p ? { seat: i, id: p.id, name: p.name, before: h.start0 ? h.start0[i] : null, after: r.seats[i] && r.seats[i].id === p.id ? r.seats[i].stack : null, cards: ((h.dealt && h.dealt[i]) || []).map(c => c.id), folded: p.folded || undefined, left: p.left || undefined } : null)).filter(Boolean),
      actions: h.acts.map(a => ({ n: a.n, seat: a.seat, street: a.street, act: a.act, amt: a.amt, to: a.bet, allin: a.allin })),
      board: h.board.map(c => c.id), pots: h.result.pots, winners: h.result.winners, uncalled: h.result.uncalled || undefined, uncontested: h.result.uncontested || undefined,
    }) + '\n';
    handQ = handQ.then(() => mkdir(dir, { recursive: true })).then(() => appendFile(new URL('hands-' + at.slice(0, 10) + '.jsonl', dir), line, { mode: 0o600 })).catch(e => { console.error('[журнал раздач]', e.message); });
  } catch (e) { console.error('[журнал раздач]', e.message); }
}
export function setClock(f) { NOW = f; }   // аватарки игроков (07.12)

const SEATS = 6;
const BLINDS = [10, 50, 100];            // малый блайнд бесплатных фишек (стол с ботами); большой вдвое больше, стек — 50 больших блайндов
const GOLD_BLINDS = [1, 5, 10];          // малый блайнд в Голд за столом людей; за стол берут до 50 больших блайндов, сесть можно с пятью
const STREETS = ['preflop', 'flop', 'turn', 'river'];
const BANK_MS = 60e3, BANK_STEP = 20e3;  // тайм-банк: у каждого за столом резерв 60 с, тратится по 20 с, когда вышел основной таймер
const HAND_MS = 30e3;                    // человеку на решение
const SHOW_MS = 8000;                    // столько показываем итог раздачи
const BROKE_MS = 25e3;                   // фишки кончились: столько игроку на решение «докупить / встать», потом встаёт сам
const STAND_MS = 75e3;                   // человек закрыл игру / пропал и не вернулся 75 с (~2 хода по таймеру): его поднимают из-за стола, фишки на баланс, место свободно (11.12)
const AWAY_MS = 20e3;                    // столько можно не отмечаться, потом игрока считают отошедшим
const WAIT_TTL = 30 * 60e3;              // пустой стол ждёт игрока полчаса
const IDLE_TTL = 15 * 60e3;              // начатый стол, где все отошли, закрывается через 15 минут
const LONE_TTL = 2 * 60e3;               // человек закрыл игру и не вернулся: стол, где он один (остальные боты) или все ещё ждут, закрывается через 2 минуты (Дрон 08.12)
const BOT_MS = [700, 1800];              // бот думает от и до
// паузы вскрытия считает сервер (23.12): у всех игроков одинаково, следующая раздача не начинается раньше. Значение — сколько ждать ПЕРЕД шагом.
const PACE0 = { flop: 1400, turn: 1300, river: 1900, show: 1400 };
let PACE = PACE0;
export function setPace(p) { PACE = p === 0 || p === null ? null : { ...PACE0, ...(p || {}) }; }   // 0 — без пауз (юнит-тесты движка)
const RABBIT_MS = 4500;                  // открыли «что было бы дальше» или свои карты — итог держим ещё столько, но не дольше RESULT_MAX
const RESULT_MAX = 14000;
const ABC = 'ACDEFGHJKLMNPQRTUVWXY3479'; // без похожих знаков: код набирают руками
const BOT_NAMES = ['Кузнец', 'Трактирщик', 'Стражник', 'Мельник', 'Гончар', 'Писарь'];
const SUIT = {h: '♥', d: '♦', s: '♠', c: '♣'};
const FACE = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Игрок';
const codeOf = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const card = c => (FACE[c.rank] || c.rank) + SUIT[c.suit];

const rooms = new Map();                 // код → стол
const closed = new Map();                // код расформированного стола турнира → {tour, at}: чтобы отдать moved и итог, а не «стол закрылся»
let DECK = null;                         // тесты: подмена колоды (функция, возвращающая массив карт; сдают с конца)
export function setDeck(f) { DECK = f; }
const TIMEOUTS_TO_SIT = 2;               // два таймаута подряд — игрок «отсиживается» (sitting out), вернуться: /sitin, /join или любой ход
const handName = ev => (ev.cat === 8 && ev.hand.some(c => c.rank === 14) && ev.hand.some(c => c.rank === 13)) ? 'Роял-флеш' : HANDS[ev.cat];

const person = u => ({id: u.id, name: clean(u.name), bot: false, stack: 0, at: NOW(), away: false});
const makeBot = i => ({id: 'bot:' + i, name: BOT_NAMES[i % BOT_NAMES.length], bot: true, stack: 0, at: 0, away: false});

// ── раздача ──────────────────────────────────────────────────────────────────
// Правила: No-Limit Texas Hold'em (TDA / PokerStars). Кнопка ходит на следующего живого игрока по кругу («простое правило»,
// без мёртвой кнопки), блайнды — два следующих живых места за кнопкой; хедз-ап: кнопка = малый блайнд, ходит первой до флопа и последней после.
const inHand = h => h.s.reduce((a, p, i) => (p && !p.folded ? a.concat(i) : a), []);   // кто ещё борется за банк
const name = (r, i) => (r.seats[i] ? r.seats[i].name : '?');
const log = (h, text) => { h.log.push(text); if (h.log.length > 200) h.log.splice(0, h.log.length - 200); };
// запись раздачи этого игрока, только если место не успел занять другой человек
const hs = (h, i, id) => { const p = h && h.s[i]; return p && (id == null || p.id === id) ? p : null; };
// публичный журнал действий (только то, что видно всем за столом: никаких закрытых карт)
function evt(r, h, type, seat) {                                   // события для звуков: растущий id, клиент играет всё, что новее виденного
  r.evId = (r.evId || 0) + 1; (h.events = h.events || []).push({ id: r.evId, t: type, seat }); if (h.events.length > 30) h.events.splice(0, h.events.length - 30);
}
function note(r, h, i, a, amt, extra) {
  const p = h.s[i];
  evt(r, h, a === 'sb' || a === 'bb' ? 'blind' : a === 'bet' || a === 'raise' ? (p && p.allIn ? 'allin' : a) : a === 'call' && p && p.allIn ? 'allin' : a, i);
  h.acts.push({ n: h.acts.length + 1, seat: i, name: name(r, i), act: a, amt: amt || 0, bet: p ? p.bet : 0, street: h.street, allin: Boolean(p && p.allIn) || undefined, ...extra });
  if (h.acts.length > 300) h.acts.splice(0, h.acts.length - 300);
}

function pay(r, h, i, amt) {
  const s = r.seats[i], p = h.s[i], real = Math.min(amt, s.stack);
  s.stack -= real; p.bet += real; p.total += real; h.pot += real;
  if (!s.stack) p.allIn = true;
  return real;
}
// TDA 2026, правило 49 / Robert's Rules, NL п.3: тому, кто уже ходил на этой улице (в том числе чекнул), торговля открывается заново,
// только если к его ходу перед ним не меньше полной ставки / полного повышения (сумма нескольких коротких олл-инов считается).
const shortOnly = (h, p) => p.actedAt != null && h.need > p.actedAt && h.need - p.actedAt < h.minRaise;
// есть ли кому отвечать на повышение: хоть один соперник в раздаче не в ва-банке и с фишками сверх текущей ставки
const responders = (r, h, i) => h.s.some((o, k) => k !== i && o && !o.folded && !o.allIn && r.seats[k] && r.seats[k].stack + o.bet > h.need);
function setTurn(r, h, i) {
  h.toAct = i; h.turnNo = (h.turnNo || 0) + 1;
  const T = (r.tour && r.tour.fast) || {};   // тестовый турнир: свои короткие таймеры (09.12), у обычных турниров T пустой
  const bm = T.botMs || BOT_MS, seat = r.seats[i];
  const quick = !seat.bot && (seat.sit || (r.tour && seat.away));          // отошёл / отсиживается: решаем за него быстро
  h.usingBank = false;
  h.deadline = NOW() + (quick ? (TH && TH.awayMs != null ? TH.awayMs : 1500) : seat.bot ? bm[0] + Math.random() * (bm[1] - bm[0]) : (T.turnMs || HAND_MS));
  h.turnTotal = h.deadline - NOW();                                          // полная длина этого таймера хода, мс (для шкалы)
}
// кто следующий после from, кому ещё есть что сказать (не сбросил, не ва-банк, не ответил или должен уравнять)
function nextToAct(h, from) {
  const actors = h.s.reduce((a, p, i) => (p && !p.folded && !p.allIn ? a.concat(i) : a), []);
  if (!actors.length) return -1;
  if (actors.length === 1 && h.s[actors[0]].bet >= h.need) return -1;       // единственный, у кого есть фишки, уже уравнял: торговаться не с кем
  const N = h.s.length;
  for (let k = 1; k <= N; k++) {
    const i = (from + k + N) % N, p = h.s[i];
    if (p && !p.folded && !p.allIn && (!p.acted || p.bet < h.need)) return i;
  }
  return -1;
}
function advance(r, from) {
  const h = r.hand;
  if (inHand(h).length === 1) return winUncontested(r, inHand(h)[0]);        // все сбросили: банк последнему, он не обязан «проверять»
  const n = nextToAct(h, from);
  if (n >= 0) setTurn(r, h, n); else endOfBetting(r);
}

// ставка, на которую никто не ответил (остальные сбросили или ушли в ва-банк на меньшее), возвращается владельцу до вскрытия
function returnUncalled(r, h) {
  const all = h.s.map((p, i) => (p ? { i, bet: p.bet } : null)).filter(Boolean).sort((a, b) => b.bet - a.bet);
  if (all.length < 2 || all[0].bet <= all[1].bet) return null;
  const diff = all[0].bet - all[1].bet, i = all[0].i, p = h.s[i];
  if (!r.seats[i] || p.id !== r.seats[i].id) return null;                    // ушёл из-за стола: возвращать некому, остаётся в банке
  r.seats[i].stack += diff; p.bet -= diff; p.total -= diff; h.pot -= diff;
  h.uncalled = { seat: i, amt: (h.uncalled ? h.uncalled.amt : 0) + diff };
  log(h, 'Неуравненная ставка ' + diff + ' возвращена: ' + name(r, i));
  return h.uncalled;
}

// ставки на улице закрылись: открываем следующую или вскрываемся
function dealStreet(r, h) {
  h.street = STREETS[STREETS.indexOf(h.street) + 1];
  h.deck.pop();                                                              // сжигаем карту, как в обычных румах
  if (h.street === 'flop') h.board.push(h.deck.pop(), h.deck.pop(), h.deck.pop());
  else h.board.push(h.deck.pop());
  evt(r, h, h.street, -1);
  log(h, (h.street === 'flop' ? 'Флоп: ' : h.street === 'turn' ? 'Тёрн: ' : 'Ривер: ') + h.board.map(card).join(' '));
}
// ── вскрытие по шагам (олл-ин до ривера и обычное вскрытие): карты игроков → флоп → тёрн → ривер → победитель ──
function startRunout(r) {
  const h = r.hand;
  if (!PACE) { while (h.street !== 'river') dealStreet(r, h); return showdown(r); }
  h.toAct = -1; h.runout = true;
  const live = inHand(h), allIn = live.some(i => h.s[i].allIn);
  // при обычном вскрытии открываем только тех, кто всё равно покажет карты (проигравший без ва-банка может не показывать)
  h.open = allIn ? live : judge(h).shown;
  for (const p of h.s) if (p) p.acted = false;
  evt(r, h, 'show', -1);
  if (allIn) log(h, 'Ва-банк, карты на стол: ' + live.map(i => name(r, i) + ' ' + h.s[i].cards.map(card).join(' ')).join(', '));
  h.deadline = NOW() + (h.street === 'river' ? PACE.show : PACE[STREETS[STREETS.indexOf(h.street) + 1]]) + 400;   // +400: чужие клиенты узнают о вскрытии с опросом, до 1 с позже
}
function runStep(r) {
  const h = r.hand;
  if (!h || !h.runout || h.result) return;
  if (h.street === 'river') return showdown(r);
  for (const p of h.s) if (p) p.bet = 0;
  h.need = 0;
  dealStreet(r, h);
  h.deadline = NOW() + (h.street === 'river' ? (PACE ? PACE.show : 0) : PACE ? PACE[STREETS[STREETS.indexOf(h.street) + 1]] : 0);
}
function finishRunout(r) { for (let k = 0; k < 6 && r.hand && r.hand.runout && !r.hand.result; k++) runStep(r); }
// чем закончилась бы доска: остаток той же колоды, в том же порядке, что при обычной сдаче. Колоду не меняет и только после итога раздачи.
function restOfBoard(h) {
  const deck = h.deck.slice(), out = [];
  for (let n = h.board.length; n < 5;) { deck.pop(); const k = n === 0 ? 3 : 1; for (let j = 0; j < k; j++) out.push(deck.pop().id); n += k; }
  return out;
}
function endOfBetting(r) {
  const h = r.hand;
  returnUncalled(r, h);
  const live = inHand(h);
  if (live.length === 1) return winUncontested(r, live[0]);
  const actors = live.filter(i => !h.s[i].allIn);
  const next = STREETS[STREETS.indexOf(h.street) + 1];
  if (!next || actors.length < 2) return startRunout(r);      // торговаться некому или негде: вскрытие по шагам
  for (const p of h.s) if (p) { p.bet = 0; p.acted = false; p.noRaise = false; p.actedAt = null; }
  h.need = 0; h.minRaise = r.bb; h.fullNeed = 0; h.toAct = -1;
  dealStreet(r, h);
  h.aggr = -1;                                             // торговля на новой улице: «последний агрессор» отсчитываем заново
  let first = -1;
  const N = h.s.length;
  for (let k = 1; k <= N && first < 0; k++) { const i = (h.dealer + k + N) % N; if (actors.includes(i)) first = i; }
  setTurn(r, h, first);
}

// ход. a: {act: fold|check|call|bet|raise|allin, amount — подъём сверх уравнивания, либо to — до какой суммы довести ставку на улице}.
// Возвращает текст ошибки или ''.
function act(r, i, a) {
  const h = r.hand, p = h && h.s[i], type = String((a && a.act) || '');
  if (!h || !p || h.toAct !== i) return 'Сейчас не ваш ход';
  const stack = r.seats[i].stack, call = Math.max(0, h.need - p.bet), max = stack - call;
  let kind = type, x = 0;
  if (kind === 'allin') { kind = max > 0 ? 'raise' : 'call'; if (call <= 0 && stack <= 0) return 'Нет фишек'; x = max; if (max > 0 && call <= 0) kind = 'bet'; }
  else if (kind === 'raise' || kind === 'bet') {
    if (a.to != null && a.to !== '') { const to = Math.floor(Number(a.to)); x = Number.isFinite(to) ? to - h.need : 0; }
    else x = Math.floor(Number(a.amount));
    if (!Number.isFinite(x)) return 'Неверная сумма';
  }
  if (kind === 'fold' && call <= 0 && !(a && a.force)) { kind = 'check'; h.foldToCheck = true; }          // R1: фолд без подтверждения, когда можно бесплатно чекнуть, = чек (хоткей, пред-действие, таймаут); force:true — игрок подтвердил «точно сбросить», сбрасываем по-настоящему
  if (kind === 'fold') {
    p.folded = true; p.acted = true; log(h, name(r, i) + ' сбросил'); note(r, h, i, 'fold', 0);
  } else if (kind === 'check') {
    if (call > 0) return 'Ставку подняли: ответьте, поднимите или сбросьте';
    p.acted = true; log(h, name(r, i) + ' — чек'); note(r, h, i, 'check', 0, type === 'fold' ? { fromFold: true } : undefined);
  } else if (kind === 'call') {
    if (call <= 0) return 'Отвечать не на что';
    const real = pay(r, h, i, call); p.acted = true;
    log(h, name(r, i) + (p.allIn ? ' ва-банк ' + p.bet : ' уравнял ' + p.bet)); note(r, h, i, 'call', real);
  } else if (kind === 'raise' || kind === 'bet') {
    if (kind === 'bet' && call > 0) return 'Ставка уже есть: ответьте или поднимите';
    if (kind === 'raise' && call <= 0) kind = 'bet';
    if (max <= 0) return 'Поднять больше нельзя';
    if (p.noRaise) return 'Торговля не открыта заново (неполный олл-ин): можно только ответить или сбросить';
    if (!responders(r, h, i)) return 'Отвечать на повышение некому: ответьте или сбросьте';
    if (x < Math.min(h.minRaise, max) || x > max) return 'Неверная сумма';
    const was = h.need, full = x >= h.minRaise;
    pay(r, h, i, call + x);
    h.need = p.bet; p.acted = true; h.aggr = i;
    if (full) h.minRaise = x;                                 // минимальный следующий рейз — всегда последняя ПОЛНАЯ ставка или повышение
    log(h, name(r, i) + (p.allIn ? ' ва-банк ' + p.bet : kind === 'bet' ? ' ставит ' + p.bet : ' поднял до ' + p.bet));
    note(r, h, i, kind, call + x, { to: p.bet, raiseBy: h.need - was, full: full || undefined });
  } else return 'Неизвестное действие';
  if (kind !== 'fold') p.actedAt = h.need;                       // до какой ставки игрок уже «доходил» на этой улице
  for (const o of h.s) if (o) o.noRaise = !o.folded && !o.allIn && shortOnly(h, o);
  if (r.seats[i]) { r.seats[i].tmo = 0; r.seats[i].sit = false; }
  advance(r, i);
  return '';
}

function startHand(r) {
  if (r.tour && TH && TH.beforeHand(r) === false) { r.hand = null; r.rev++; return; }   // турнир: блайнды, выбывшие, пересадка
  r.hand = null;
  if (r.crown) r.seats.forEach((p, i) => { if (p && !p.bot && p.stack < r.bb) { crown.stand(p.id, p.stack); r.seats[i] = null; } });   // CROWN: проигрался — встаёт, остаток на баланс
  if (r.crown && r.host >= 0 && !r.seats[r.host]) r.host = r.seats.findIndex(p => p && !p.bot);
  if (!r.crown && !r.tour) for (const p of r.seats) {   // фишки кончились: боту долив, человеку — выбор «докупить / встать» (25 с), автодокупки нет
    if (!p) continue;
    if (p.bot) { if (p.stack < r.bb) p.stack = r.buyin; }
    else if (p.stack < r.bb) { if (!p.broke) p.broke = { until: NOW() + BROKE_MS }; }
    else p.broke = null;
  }
  const live = [];
  r.seats.forEach((p, i) => { if (p && (r.tour ? p.stack > 0 : (!p.away && !p.sit && !p.broke))) live.push(i); });   // турнир: отошедшему всё равно сдают, карты сбрасываются сами
  r.rev++;
  if (live.length < 2) return;
  r.n++;
  const order = [];                                                          // по кругу от кнопки дилера
  const N = r.seats.length;
  for (let k = 1; k <= N; k++) { const i = (r.dealer + k + N) % N; if (live.includes(i)) order.push(i); }
  const two = order.length === 2, dealer = order[0], sbI = two ? order[0] : order[1], bbI = two ? order[1] : order[2];
  r.dealer = dealer;
  const deck = DECK ? DECK().slice() : shuffle(newDeck());
  const h = r.hand = { n: r.n, deck, board: [], street: 'preflop', dealer, sb: sbI, bb: bbI, pot: 0, need: r.bb, minRaise: r.bb, fullNeed: r.bb, aggr: -1, toAct: -1, deadline: 0, endAt: 0, result: null, log: [], acts: [],
    s: r.seats.map((p, i) => (p && live.includes(i) ? { id: p.id, name: p.name, cards: null, bet: 0, total: 0, folded: false, allIn: false, acted: false, noRaise: false, actedAt: null } : null)) };
  for (let k = 0; k < 2; k++) for (const i of order) { const p = h.s[i]; p.cards = p.cards || []; p.cards.push(deck.pop()); }   // по кругу, по одной карте, начиная с малого блайнда
  const refilled = [];
  if (r.gold) for (const i of live) { if (topUp(r, i)) refilled.push(name(r, i)); h.s[i].start = r.seats[i].stack; }   // Голд: докладываем со счёта и запоминаем, с чем сел
  h.dealt = h.s.map(p => (p ? p.cards.slice() : null));
  h.start0 = r.seats.map(p => (p ? p.stack : null)); evt(r, h, 'deal', -1);
  if (r.ante > 0) for (const i of live) { const real = Math.min(r.ante, r.seats[i].stack), p = h.s[i]; r.seats[i].stack -= real; p.total += real; h.pot += real; if (!r.seats[i].stack) p.allIn = true; }   // анте: «мёртвые» деньги в банк, не ставка
  for (const i of live) { const q = r.seats[i]; if (q.joinBB) { q.joinBB = false; if (i !== bbI) { const real = Math.min(r.bb, q.stack), p = h.s[i]; q.stack -= real; p.total += real; h.pot += real; if (!q.stack) p.allIn = true; log(h, q.name + ' подсел и ставит большой блайнд ' + real); } } }   // подсел за идущий стол: со следующей раздачи ставит BB («мёртвый», если не на большом блайнде)
  const sbPaid = pay(r, h, sbI, r.sb), bbPaid = pay(r, h, bbI, r.bb);
  log(h, 'Раздача ' + r.n + '. Блайнды ' + r.sb + '/' + r.bb + (r.ante > 0 ? ', анте ' + r.ante : ''));
  note(r, h, sbI, 'sb', sbPaid); note(r, h, bbI, 'bb', bbPaid);
  for (const nm of refilled) log(h, nm + ' — бесплатные ' + gold.REFILL + ' Голд');
  const n = nextToAct(h, bbI);                                               // первым ходит следующий за большим блайндом (хедз-ап — кнопка), пропуская ва-банк
  if (n >= 0) setTurn(r, h, n); else endOfBetting(r);
}

// стол на Голд: перед раздачей игрок докладывает за стол со своего счёта (не больше лимита стола),
// а у кого не хватает на большой блайнд — бесплатно начисляем 100 Голд. Возвращает true, если начислили.
function topUp(r, i) {
  const p = r.seats[i];
  if (p.bot || p.stack < r.bb) return false;
  let free = gold.balance(p.id) - p.stack;                 // счёт уже включает то, что лежит за столом
  let refilled = false;
  if (p.stack + Math.max(0, free) < r.bb) { gold.add(p.id, gold.REFILL); free = gold.balance(p.id) - p.stack; refilled = true; }
  p.stack += Math.max(0, Math.min(r.cap - p.stack, free));
  return refilled;
}
// итог раздачи на Голд: у кого сколько осталось за столом против того, с чем сел, — столько ушло со счёта или пришло на него
function settle(r, h, i) {
  const s = h && h.s[i], p = r.seats[i];
  if (r.crown && p && !p.bot) crown.sync(p.id, p.stack);           // CROWN: записываем, сколько у игрока за столом
  if (!r.gold || !s || s.start == null || !p || p.bot) return;
  gold.add(p.id, p.stack - s.start);
  s.start = null;
}

// банк делится по уровням взносов: каждый играет за ту часть, на которую хватает его фишек (основной банк и сайд-поты)
function potsOf(h) {
  const live = inHand(h), out = []; let prev = 0;
  for (const L of [...new Set(h.s.filter(Boolean).map(p => p.total).filter(x => x > 0))].sort((a, b) => a-b)) {
    let amt = 0;
    for (const p of h.s) if (p) amt += Math.max(0, Math.min(p.total, L) - prev);
    const eligible = live.filter(i => h.s[i].total >= L || !h.s[i].allIn), last = out[out.length-1];
    if (last && last.eligible.length === eligible.length) last.amt += amt;
    else if (!eligible.length && last) last.amt += amt;                      // деньги ушедшего из-за стола сверх всех живых — к последнему банку
    else out.push({ amt, eligible });
    prev = L;
  }
  return out;
}
function give(r, i, amt) { r.seats[i].stack += amt; }
// CROWN: с выигрыша 5% комиссии (как ставки Турнира); возвращает, сколько игрок получил
function award(r, i, amt) { const f = r.crown ? crown.fee(amt, r.code) : 0; give(r, i, amt - f); return amt - f; }
// кто показывает карты первым: последний, кто ставил/поднимал на последней торговле; если ставок не было — первый слева от кнопки
function showOrder(h, live) {
  const N = h.s.length, from = live.includes(h.aggr) ? h.aggr : (h.dealer + 1) % N;
  const out = [];
  for (let k = 0; k < N; k++) { const i = (from + k) % N; if (live.includes(i)) out.push(i); }
  return out;
}
const potName = k => (k === 0 ? 'Основной банк' : 'Сайд-пот ' + k);
// кто что выигрывает и кто показывает карты; ничего не платит и не меняет (зовётся и перед паузой, и при расчёте)
function judge(h) {
  const live = inHand(h), ev = {};
  for (const i of live) ev[i] = evaluate(h.s[i].cards.concat(h.board));
  const pots = potsOf(h).filter(pot => pot.eligible.length).map(pot => {
    const best = Math.max(...pot.eligible.map(i => ev[i].score)), ws = pot.eligible.filter(i => ev[i].score === best);
    ws.sort((a, b) => ((a - h.dealer - 1 + h.s.length) % h.s.length) - ((b - h.dealer - 1 + h.s.length) % h.s.length));   // лишняя фишка — первому слева от кнопки, кнопке — в последнюю очередь
    return { amt: pot.amt, eligible: pot.eligible, ws };
  });
  const winSet = new Set(pots.flatMap(p => p.ws));
  // порядок показа; проигравший без ва-банка может не показывать (muck), если слабее уже показавших
  const anyAllIn = live.some(i => h.s[i].allIn), shown = [], muck = []; let top = -1;
  for (const i of showOrder(h, live)) {
    if (ev[i].score < top && !anyAllIn && !winSet.has(i)) { muck.push(i); continue; }
    top = Math.max(top, ev[i].score); shown.push(i);
  }
  return { ev, pots, shown, muck };
}
function showdown(r) {
  const h = r.hand;
  returnUncalled(r, h);
  const j = judge(h), ev = j.ev, pots = [], won = {};
  j.pots.forEach((pot, k) => {
    const share = Math.floor(pot.amt / pot.ws.length); let rest = pot.amt - share * pot.ws.length;
    const wins = [];
    for (const i of pot.ws) { const amt = award(r, i, share + (rest-- > 0 ? 1 : 0)); wins.push({ seat: i, amt }); won[i] = (won[i] || 0) + amt; }
    pots.push({ name: potName(k), amt: pot.amt, eligible: pot.eligible, winners: wins, hand: handName(ev[pot.ws[0]]), best: ev[pot.ws[0]].hand.map(c => c.id) });
  });
  const shown = j.shown.map(i => ({ seat: i, cards: h.s[i].cards.map(c => c.id), name: handName(ev[i]), cat: ev[i].cat, best: ev[i].hand.map(c => c.id), win: Boolean(won[i]) }));
  const winners = Object.keys(won).map(Number).map(i => ({ seat: i, amt: won[i] }));
  h.result = { winners, pots, shown, muck: j.muck, board: h.board.map(c => c.id), uncalled: h.uncalled, order: shown.map(x => x.seat) };
  h.runout = false;
  r.last = h; evt(r, h, 'win', winners.length ? winners[0].seat : -1);
  h.pot = 0; h.toAct = -1; h.resAt = NOW(); h.endAt = NOW() + ((r.tour && r.tour.fast && r.tour.fast.showMs) || SHOW_MS);            // банк роздан, на столе его больше нет
  log(h, 'Вскрытие: ' + shown.map(x => name(r, x.seat) + ' — ' + x.name).join(', ') + '. ' + winners.map(w => name(r, w.seat) + ' забирает ' + w.amt).join(', '));
  for (let i = 0; i < r.seats.length; i++) settle(r, h, i);
  handLog(r, h);
}
function winUncontested(r, i) {
  const h = r.hand;
  returnUncalled(r, h);
  const gross = h.pot, amt = award(r, i, gross);
  h.pot = 0;
  h.result = { winners: [{ seat: i, amt }], pots: [{ name: potName(0), amt: gross, eligible: [i], winners: [{ seat: i, amt }] }], shown: [], muck: [], board: h.board.map(c => c.id), uncalled: h.uncalled, uncontested: true, order: [] };
  r.last = h; evt(r, h, 'win', i);
  h.toAct = -1; h.runout = false; h.resAt = NOW(); h.endAt = NOW() + ((r.tour && r.tour.fast && r.tour.fast.showMs) ? Math.round(r.tour.fast.showMs * 0.6) : 4000);
  log(h, name(r, i) + ' забирает ' + amt + ' без вскрытия');
  for (let k = 0; k < r.seats.length; k++) settle(r, h, k);
  handLog(r, h);
}
// ход бота: решает по своим картам, столу и ставкам — то же, что видит человек за этим местом
function botTurn(r) {
  const h = r.hand, i = h.toAct, p = h.s[i], call = Math.max(0, h.need - p.bet), max = Math.max(0, r.seats[i].stack - call);
  const d = botDecide({ cards: p.cards, board: h.board, pot: h.pot, need: call, min: Math.min(h.minRaise, max), max, bb: r.bb });
  if (act(r, i, d) && act(r, i, { act: call > 0 ? 'call' : 'check' })) act(r, i, { act: call > 0 ? 'fold' : 'check' });   // не вышло поднять — отвечаем
}
// время вышло: чек, если можно, иначе сброс; два таймаута подряд — игрок отсиживается (sitting out)
function timeout(r) {
  const h = r.hand, i = h.toAct, s = r.seats[i];
  if (s && !s.bot && !h.usingBank && !(r.tour && s.away) && !s.sit && !(r.tour && r.tour.fast) && (s.bank == null ? BANK_MS : s.bank) > 0) {   // основной таймер вышел: включается тайм-банк
    const give = Math.min(BANK_STEP, s.bank == null ? BANK_MS : s.bank);
    s.bank = (s.bank == null ? BANK_MS : s.bank) - give; h.usingBank = true; h.deadline = NOW() + give; h.turnTotal = give; h.bankLeft = s.bank; return;
  }
  const fold = h.need > h.s[i].bet, t = ((s && s.tmo) || 0) + 1;
  const nm = name(r, i);
  act(r, i, { act: fold ? 'fold' : 'check' });
  log(h, 'Время вышло: ' + nm + (fold ? ' сбросил' : ' — чек'));
  if (s && !s.bot) { s.tmo = t; if (t >= TIMEOUTS_TO_SIT && !s.sit) { s.sit = true; log(h, nm + ' пропускает раздачи (sitting out)'); } }
}

function newRoom(u, b, taken) {
  const free = Number(b.bots) > 0;                                     // стол с ботами — бесплатный, на фишках
  if (!free && b.money === 'crown') return crownRoom(u, b, taken);
  const sb = (free ? BLINDS : GOLD_BLINDS).includes(Number(b.sb)) ? Number(b.sb) : (free ? BLINDS[0] : GOLD_BLINDS[0]);
  let code;
  do { code = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (rooms.has(code) || (taken && taken(code)));
  const r = { code, open: b.open !== false, gold: !free, sb, bb: sb * 2, buyin: sb * 100, cap: sb * 100, minBuy: sb * 10, fill: true, solo: false,
    seats: Array(SEATS).fill(null), host: 0, dealer: -1, rev: 1, n: 0, hand: null, started: false };
  if (r.gold) gold.ensure(u.id, r.minBuy);
  r.seats[0] = person(u); r.seats[0].stack = free ? r.buyin : Math.min(gold.balance(u.id), r.cap);   // за стол Голд берут свой счёт, не больше лимита стола
  rooms.set(code, r);
  return r;
}
// стол людей на CROWN: ботов нет, за стол — от 10 до 100 больших блайндов своими выводимыми CROWN
function crownRoom(u, b, taken) {
  if (!crown.ok(u.id)) return { error: 'Играть на CROWN можно, только зайдя через Телеграм' };
  const sb = crown.BLINDS.includes(Number(b.sb)) ? Number(b.sb) : crown.BLINDS[0], bb = sb * 2;
  const amt = crown.sit(u.id, bb * 100, bb * 10);
  if (!amt) return { error: 'Чтобы сесть, нужно не меньше ' + bb * 10 + ' CROWN (подарочные не считаются)' };
  let code;
  do { code = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (rooms.has(code) || (taken && taken(code)));
  const r = { code, open: b.open !== false, gold: false, crown: true, sb, bb, buyin: bb * 100, cap: bb * 100, minBuy: bb * 10, fill: false, solo: false,
    seats: Array(SEATS).fill(null), host: 0, dealer: -1, rev: 1, n: 0, hand: null, started: false };
  r.seats[0] = person(u); r.seats[0].stack = amt;
  rooms.set(code, r);
  return r;
}
// стол закрывается: CROWN всех, кто за ним сидел, — на балансы
function dropRoom(r) {
  const h = r.hand && !r.hand.result ? r.hand : null;       // раздача не доиграна — ставки из банка тоже возвращаем
  if (r.crown) r.seats.forEach((p, i) => { if (p && !p.bot) crown.stand(p.id, p.stack + (hs(h, i, p.id) ? h.s[i].total : 0)); });
  rooms.delete(r.code);
}
// за столом появились боты — игра бесплатная, на фишках: Голд за этим столом не разыгрывается (до начала игры)
function toFree(r) {
  r.gold = false;
  r.sb = BLINDS[GOLD_BLINDS.indexOf(r.sb)] || BLINDS[0];
  r.bb = r.sb * 2; r.buyin = r.sb * 100;
  for (const p of r.seats) if (p && !p.bot) p.stack = r.buyin;
}
function addBots(r, count) {
  if (r.crown) return;                                     // за столом на CROWN ботов нет
  let added = 0;
  r.seats.forEach((p, i) => { if (!p && count > 0) { r.seats[i] = makeBot(i); count--; added++; } });
  if (!added) return;
  if (r.gold) toFree(r);                                   // за столом появился бот — игра бесплатная, на фишках
  for (const p of r.seats) if (p && p.bot) p.stack = r.buyin;
}
function begin(r) { r.started = true; startHand(r); }
function leave(r, i) {
  if (r.hand && r.hand.runout) finishRunout(r);             // идёт вскрытие по шагам: сначала доигрываем и платим, потом выпускаем
  const h = r.hand, wasTurn = Boolean(h) && h.toAct === i;
  settle(r, h, i);                                          // Голд: ушедшего рассчитываем по тому, что лежит за столом
  if (r.crown && r.seats[i] && !r.seats[i].bot) crown.stand(r.seats[i].id, r.seats[i].stack);   // CROWN: остаток стека — на баланс
  if (hs(h, i, r.seats[i] && r.seats[i].id)) { h.s[i].folded = true; h.s[i].cards = []; h.s[i].left = true; }
  if (h && h.result) { h.result.winners = h.result.winners.filter(w => w.seat !== i); h.result.shown = h.result.shown.filter(x => x.seat !== i); }   // итог прошлой раздачи без вышедшего
  r.seats[i] = null;
  r.host = r.seats.findIndex(p => p && !p.bot);
  if (r.host < 0) { dropRoom(r); return; }
  if (!h) { r.rev++; return; }
  if (wasTurn) { h.toAct = -1; if (inHand(h).length === 1) winUncontested(r, inHand(h)[0]); else advance(r, i); }   // остался один — банк сразу ему
  else if (!h.result && inHand(h).length === 1) winUncontested(r, inHand(h)[0]);
  r.rev++;
}

// итог на экране: дать прочитать только что открытое, но не держать стол дольше RESULT_MAX
function hold(h) { if (h.result && h.resAt != null && h.endAt > NOW()) h.endAt = Math.max(h.endAt, Math.min(h.resAt + RESULT_MAX, NOW() + RABBIT_MS)); }

// «фишки закончились»: что предложить игроку (сумма и из какого баланса)
function brokeOf(r, uid, p) {
  const left = Math.max(0, p.broke.until - NOW());
  if (r.gold) { const bal = gold.balance(uid), amt = Math.min(r.cap, Math.max(bal, r.minBuy)); return { left, total: BROKE_MS, amt, src: 'gold', bal, gift: bal < r.minBuy ? gold.REFILL : undefined }; }
  return { left, total: BROKE_MS, amt: r.buyin, src: 'chips', bal: undefined };
}

// ── что видит игрок ──────────────────────────────────────────────────────────
// реакции игроков (11.12): последние эмодзи живут 6 с в памяти стола и уходят в обычном виде стола; нагрузки сверх опроса нет
const REACTS = ['\u{1F602}', '\u{1F44D}', '\u{1F62E}', '\u{1F621}', '\u{1F525}', '\u{1F44F}', '\u{1F91D}', 'GG', '\u{1F60E}', '\u{1F62D}', '\u{1F914}', '\u{1F4AA}'];
function reactsOf(r) { const t = NOW(); return (r.reacts || []).filter(q => t - q.t < 6000).map(q => ({ id: q.id, seat: q.seat, e: q.e })); }
function reactsKeep(r, t) { return (r.reacts || []).filter(q => t - q.t < 6000).slice(-7); }
function view(r, u) {
  const me = r.seats.findIndex(s => s && s.id === u.id), h = r.hand, now = NOW(), mine = me >= 0 ? hs(h, me, u.id) : null;
  const stack = mine ? r.seats[me].stack : 0;
  const need = mine ? Math.max(0, h.need - mine.bet) : 0, room = mine ? Math.max(0, stack - need) : 0;   // на сколько можно поднять сверх уравнивания
  const myTurn = Boolean(mine) && !h.result && h.toAct === me;
  // почему рейз закрыт: неполный олл-ин перед уже ходившим, либо отвечать на повышение некому
  const why = !mine || h.result || h.runout || mine.folded || mine.allIn || room <= 0 ? undefined : mine.noRaise ? 'short' : !responders(r, h, me) ? 'nobody' : undefined;
  const canRaise = room > 0 && !why;
  const minAmt = canRaise ? Math.min(h.minRaise || 0, room) : 0, maxAmt = canRaise ? room : 0;
  const base = mine ? mine.bet + need : 0, minTo = base + minAmt, maxTo = mine ? mine.bet + stack : 0;
  let presets;                                              // кнопки ставки: доля банка (банк после ответа), всё в «до какой суммы довести»
  if (myTurn && canRaise) {
    presets = [];
    for (const [key, f] of [['1/3', 1/3], ['1/2', 1/2], ['2/3', 2/3], ['3/4', 3/4], ['pot', 1]]) {
      const to = Math.max(minTo, Math.min(maxTo, base + Math.round(f * (h.pot + need))));
      if (!presets.some(p => p.to === to)) presets.push({ key, to, amt: to - base });
    }
    presets.push({ key: 'allin', to: maxTo, amt: maxTo - base });
  }
  let best;                                                 // моя лучшая комбинация (только мне)
  if (mine && mine.cards && mine.cards.length === 2 && h.board.length >= 3) {       // и после сброса: видит только сам игрок
    const ev = evaluate(mine.cards.concat(h.board));
    best = { name: handName(ev), cat: ev.cat, cards: ev.hand.map(c => c.id) };
  }
  const posOf = i => (!h ? undefined : i === h.dealer && i === h.sb ? 'BTN/SB' : i === h.dealer ? 'BTN' : i === h.sb ? 'SB' : i === h.bb ? 'BB' : undefined);
  const lastAct = i => { for (let k = h.acts.length - 1; k >= 0; k--) { const a = h.acts[k]; if (a.street !== h.street) break; if (a.seat === i && a.act !== 'sb' && a.act !== 'bb') return a.act; } return undefined; };
  return {
    reacts: reactsOf(r),
    tour: r.tour && TH ? TH.view(r, u.id) : undefined, code: r.code, game: 'poker', n: 0, rev: r.rev, seat: me, open: r.open, waiting: !r.started, over: false,
    sb: r.sb, bb: r.bb, ante: r.ante || undefined, buyin: r.buyin, host: me === r.host, fill: r.fill, solo: Boolean(r.solo),
    money: r.crown ? 'crown' : r.gold ? 'gold' : 'chips', cap: r.cap, minBuy: r.minBuy, crown: r.crown ? crown.free(u.id) : undefined,          // 'gold' — стол людей играет на Голд, 'chips' — бесплатные фишки
    gold: { g: gold.balance(u.id), first: Boolean(u.first) },
    sit: me >= 0 && r.seats[me].sit || undefined,
    broke: me >= 0 && r.seats[me].broke ? brokeOf(r, u.id, r.seats[me]) : undefined,
    seats: r.seats.map((p, i) => {
      if (!p) return null;
      const s = hs(h, i, p.id), part = s && h.reveal && h.reveal[i], show = s && (i === me || (h.result && h.result.shown.some(x => x.seat === i)) || (h.runout && h.open && h.open.includes(i) && !s.folded));   // чужие закрытые карты не уходят никогда: только свои и вскрытые
      return { name: p.name, av: p.bot ? undefined : avatarOf(p.id), nft: p.bot ? undefined : cardBadge(p.id) || undefined, bot: p.bot, stack: p.stack, away: p.away || undefined, sit: p.sit || undefined, bet: s ? s.bet : 0,
        folded: s && s.folded || undefined, allin: s && s.allIn || undefined, skip: !s || undefined,
        shows: s && i === me && ((h.reveal && h.reveal[i] && h.reveal[i].length) || (h.result && h.result.shown.some(x => x.seat === i))) ? true : undefined,   // мои карты уже видны всем
        dealer: Boolean(h) && h.dealer === i || undefined, pos: s ? posOf(i) : undefined, last: s && !h.result ? lastAct(i) : undefined, cards: show ? s.cards.map(c => c.id) : part ? s.cards.map((c, k) => (part.includes(k) ? c.id : null)) : undefined };
    }),
    hand: h ? { id: h.n, turnNo: h.turnNo || 0, runout: h.runout || undefined, why: myTurn || why === 'short' ? why : undefined,
      rabbit: h.result && h.rabbit ? h.rabbit : undefined, canRabbit: h.result && h.board.length < 5 && !h.rabbit && me >= 0 && h.s[me] && h.s[me].id === u.id && !h.s[me].left ? true : undefined,
      street: h.street, board: h.board.map(c => c.id), pot: h.pot, toAct: h.toAct, left: Math.max(0, h.deadline - now),
      need, min: minAmt, max: maxAmt, log: h.log.slice(-4), result: h.result,
      next: h.result ? Math.max(0, h.endAt - now) : 0,
      // для клиента (docs/poker-api.md)
      myTurn, call: mine ? Math.min(need, stack) : 0, canCheck: myTurn ? need === 0 : undefined, canRaise: myTurn ? canRaise : undefined, noRaise: mine && mine.noRaise || undefined,
      minTo: myTurn && canRaise ? minTo : undefined, maxTo: myTurn && canRaise ? maxTo : undefined, presets, potAfterCall: mine ? h.pot + need : undefined,
      lastRaise: h.minRaise, bet: h.need, toCall: mine ? Math.min(need, stack) : 0, minRaiseTo: myTurn && canRaise ? minTo : undefined, maxRaiseTo: myTurn && canRaise ? maxTo : undefined,
      bank: me >= 0 ? (r.seats[me].bank == null ? BANK_MS : r.seats[me].bank) : undefined, bankLeft: h.toAct >= 0 && r.seats[h.toAct] && !r.seats[h.toAct].bot ? (r.seats[h.toAct].bank == null ? BANK_MS : r.seats[h.toAct].bank) : undefined, bankTotal: BANK_MS, usingBank: h.usingBank || undefined,
      turnTotal: h.toAct >= 0 ? h.turnTotal : undefined, events: (h.events || []).slice(-12), canShow: h.result && me >= 0 && h.s[me] && !h.s[me].left && h.s[me].cards && h.s[me].cards.length === 2 && !h.result.shown.some(x => x.seat === me) ? ((h.reveal && h.reveal[me]) || []).length < 2 : undefined, pots: h.result ? undefined : potsOf(h).filter(p => p.eligible.length).map((p, k) => ({ name: potName(k), amt: p.amt, eligible: p.eligible })), sidePots: h.result ? undefined : potsOf(h).filter(p => p.eligible.length).slice(1).map((p, k) => ({ name: potName(k + 1), amt: p.amt, eligible: p.eligible })),
      acts: h.acts.slice(-60), history: h.log, best, button: h.dealer, sbSeat: h.sb, bbSeat: h.bb } : null,
  };
}

export function tick() {
  const now = NOW();
  for (const [code, r] of rooms) {
    for (const p of r.seats) if (p && !p.bot) p.away = now - p.at > AWAY_MS;
    if (r.tour) {                                            // стол турнира не закрывается, пока идёт турнир
      const h = r.hand;
      if (h && h.runout && !h.result) { if (now >= h.deadline) { runStep(r); r.rev++; } }
      else if (h && h.toAct >= 0 && now >= h.deadline) { if (r.seats[h.toAct] && r.seats[h.toAct].bot) botTurn(r); else timeout(r); r.rev++; }
      else if (!h || (h.result && now >= h.endAt)) startHand(r);
      continue;
    }
    const humans = r.seats.filter(p => p && !p.bot);
    if (!humans.length || humans.every(p => now - p.at > (r.started ? IDLE_TTL : WAIT_TTL))) { dropRoom(r); continue; }
    if (!r.started && humans.every(p => now - p.at > LONE_TTL)) { dropRoom(r); continue; }
    if (r.started && humans.length === 1 && now - humans[0].at > LONE_TTL) { leave(r, r.seats.indexOf(humans[0])); if (!rooms.has(code)) continue; }
    let gone = false;
    for (let i = 0; i < r.seats.length; i++) { const p = r.seats[i]; if (p && p.broke && now >= p.broke.until) { leave(r, i); if (!rooms.has(code)) { gone = true; break; } } }   // не ответил — встаёт из-за стола без докупки
    for (let i = 0; i < r.seats.length && r.started; i++) { const p = r.seats[i]; if (p && !p.bot && now - p.at > STAND_MS) { leave(r, i); if (!rooms.has(code)) { gone = true; break; } } }   // не отмечался 75 с: встаёт сам (в турнир не заходит — там r.tour отдельная ветка)
    if (gone) continue;
    const h = r.hand;
    if (h && h.runout && !h.result) { if (now >= h.deadline) { runStep(r); r.rev++; } }
    else if (h && h.toAct >= 0 && now >= h.deadline) { if (r.seats[h.toAct].bot) botTurn(r); else timeout(r); r.rev++; }
    else if (h && h.result && now >= h.endAt) startHand(r);
  }
}
setInterval(tick, 300).unref();

// простой счётчик запросов в минуту по игроку
function limiter() {
  const m = new Map();
  return (key, max) => {
    const min = Math.floor(NOW() / 60000), b = m.get(key);
    if (m.size > 5000) m.clear();
    if (!b || b.m !== min) { m.set(key, { m: min, n: 1 }); return true; }
    return ++b.n <= max;
  };
}

export function pokerApi({ who, taken, touch }) {
  crown.restore();                                         // после перезапуска: CROWN, числившиеся за столами, — обратно на балансы
  const R = express.Router();
  const hit = limiter();
  const me = (req, res) => {
    const u = who(req);
    if (!u) { res.status(401).json({ error: 'не удалось опознать игрока' }); return null; }
    u.name = clean(u.name);
    u.first = gold.entry(u.id).first;     // первый вход в таверну — подарок 100 Голд
    noteAvatar(req, u.id);
    if (touch) touch(u);
    return u;
  };
  const tooFast = res => res.status(429).json({ error: 'Слишком часто. Подождите минуту.' });
  const mine = req => rooms.get(codeOf(req.params.code));
  // стол, за которым игрок имеет право сидеть; не покерный код — null без ответа, им займётся таверна
  const table = (req, res, u) => {
    const r = mine(req); if (!r) return null;
    const i = r.seats.findIndex(s => s && s.id === u.id);
    if (i < 0) { res.status(403).json({ error: (r.tour && TH && TH.bustMsg(u.id)) || 'Это не ваш стол', moved: (r.tour && TH && TH.moved && TH.moved(u.id)) || undefined,
      tour: (r.tour && TH && TH.after && TH.after(u.id, r.tour)) || undefined }); return null; }
    r.seats[i].at = NOW(); r.seats[i].away = false;
    return { r, i };
  };

  R.post('/create', (req, res, next) => {
    const b = req.body || {};
    if (b.game !== 'poker') return next();
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    if (live(u.id)) return res.status(400).json({ error: 'Вы уже за столом' });
    const r = newRoom(u, b, taken);
    if (r.error) return res.status(400).json({ error: r.error });
    if (Number(b.bots) > 0) { r.solo = true; r.open = false; addBots(r, Math.min(SEATS - 1, Math.max(1, Math.floor(Number(b.bots))))); begin(r); }
    res.json({ code: r.code, game: 'poker', open: r.open });
  });

  // расформированный стол турнира (23.12): не «стол закрылся» и зал, а сразу moved — игрок идёт за новый стол.
  // 403 + moved ловит mtt-follow.js; без moved (турнир окончен, игрок выбыл) — 404. В обоих случаях tour с местом и призом.
  const gone = (req, res, next, code) => {
    const g = closed.get(code); if (!g) return next();
    const u = me(req, res); if (!u) return;
    if (!hit('poll' + u.id, 400)) return tooFast(res);
    const moved = (TH && TH.moved && TH.moved(u.id)) || undefined;
    res.status(moved ? 403 : 404).json({ error: (TH && TH.bustMsg(u.id)) || 'Стол расформирован', moved, tour: (TH && TH.after && TH.after(u.id, g.tour)) || undefined });
  };

  R.post('/join', (req, res, next) => {
    const r = rooms.get(codeOf((req.body || {}).code)); if (!r) return gone(req, res, next, codeOf((req.body || {}).code));    // код покера — в теле запроса
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    let i = r.seats.findIndex(s => s && s.id === u.id);
    if (i >= 0) { r.seats[i].sit = false; r.seats[i].tmo = 0; r.seats[i].at = NOW(); if (r.started && !r.hand && !r.tour) startHand(r); }   // вернулся к столу: снова в игре
    if (i < 0) {
      if (r.tour) return res.status(400).json({ error: (TH && TH.bustMsg(u.id)) || 'Это стол турнира' });
      if (r.solo) return res.status(400).json({ error: 'За этим столом уже играют' });
      i = r.seats.findIndex(s => !s);
      if (i < 0) return res.status(400).json({ error: 'За покерным столом нет свободных мест' });
      if (r.crown) {                                         // CROWN: только Телеграм, не со второго аккаунта того же кошелька, от 10 больших блайндов
        if (!crown.ok(u.id)) return res.status(400).json({ error: 'Играть на CROWN можно, только зайдя через Телеграм' });
        if (r.seats.some(p => p && !p.bot && crown.sameOwner(p.id, u.id))) return res.status(400).json({ error: 'С этого кошелька за столом уже сидят' });
        const amt = crown.sit(u.id, r.cap, r.minBuy);
        if (!amt) return res.status(400).json({ error: 'Чтобы сесть, нужно не меньше ' + r.minBuy + ' CROWN (подарочные не считаются)' });
        r.seats[i] = person(u); r.seats[i].stack = amt; if (r.started) r.seats[i].joinBB = true;
      } else {
      r.seats[i] = person(u); if (r.started) r.seats[i].joinBB = true;   // подсел за идущий стол
      r.seats[i].stack = r.gold ? Math.min(gold.ensure(u.id, r.minBuy), r.cap) : r.buyin;   // за стол Голд берут свой счёт, не больше лимита стола
      }
      r.rev++;
      if (r.started && !r.hand) startHand(r);
    }
    res.json(view(r, u));
  });

  R.get('/room/:code', (req, res, next) => {
    if (!mine(req)) return gone(req, res, next, codeOf(req.params.code));
    const u = me(req, res); if (!u) return;
    if (!hit('poll' + u.id, 400)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    res.json(view(x.r, u));
  });

  R.post('/room/:code/move', (req, res, next) => {
    if (!mine(req)) return gone(req, res, next, codeOf(req.params.code));
    const u = me(req, res); if (!u) return;
    if (!hit('move' + u.id, 150)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    const h = x.r.hand;
    if (!h || h.result || h.toAct !== x.i || !h.s[x.i]) return res.status(400).json({ error: 'Сейчас не ваш ход' });
    x.r.seats[x.i].tmo = 0; x.r.seats[x.i].sit = false;
    const err = act(x.r, x.i, req.body || {});
    if (err) return res.status(400).json({ error: err });
    x.r.rev++;
    res.json(view(x.r, u));
  });

  // добровольный Away: игрока не сдают со следующей раздачи (в турнире — блайнды платятся, ходы за него быстрые и автоматические)
  // реакция-эмодзи у аватара: не чаще раза в 2 с на игрока
  R.post('/room/:code/react', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const e = String((req.body || {}).e || '');
    const t = NOW(), seat = x.r.seats[x.i];
    if (!REACTS.includes(e)) return res.status(400).json({ error: 'Нет такой реакции' });
    if (seat.rxAt && t - seat.rxAt < 1800) return res.json(view(x.r, u));
    seat.rxAt = t;
    const list = (x.r.reacts = reactsKeep(x.r, t));
    list.push({ id: (x.r.reactId = (x.r.reactId || 0) + 1), seat: x.i, e, t });
    x.r.rev++;
    res.json(view(x.r, u));
  });
  R.post('/room/:code/sitout', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    x.r.seats[x.i].sit = true; x.r.seats[x.i].tmo = 0; x.r.rev++;
    res.json(view(x.r, u));
  });
  // показ своих карт после раздачи без вскрытия (или после muck): {cards:[0,1]} или {cards:'all'}; решают только владелец
  R.post('/room/:code/show', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x, h = r.hand || r.last;
    if (!h || !h.result || !hs(h, i, u.id) || !h.s[i].cards || h.s[i].cards.length < 2 || h.s[i].left) return res.status(400).json({ error: 'Показывать нечего' });
    if (h.result.shown.some(z => z.seat === i)) return res.status(400).json({ error: 'Ваши карты уже на столе' });
    const c = (req.body || {}).cards, idx = c === 'all' || c === undefined ? [0, 1] : [].concat(c).map(Number).filter(k => k === 0 || k === 1);
    if (!idx.length) return res.status(400).json({ error: 'Укажите карты: 0, 1 или all' });
    h.reveal = h.reveal || {}; const cur = h.reveal[i] || []; h.reveal[i] = [...new Set([...cur, ...idx])].sort();
    log(h, name(r, i) + ' показал ' + h.reveal[i].map(k => card(h.s[i].cards[k])).join(' '));
    hold(h);
    evt(r, h, 'show', i); r.rev++;
    res.json(view(r, u));
  });
  // «Что было бы дальше»: остаток доски из той же колоды, только после итога раздачи, только участнику; на деньги не влияет
  R.post('/room/:code/rabbit', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 40)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x, h = r.hand;
    if (!h || !h.result || !hs(h, i, u.id) || h.s[i].left || h.board.length >= 5) return res.status(400).json({ error: 'Открывать нечего' });
    if (!h.rabbit) {
      h.rabbit = restOfBoard(h);
      hold(h);
      log(h, name(r, i) + ' открыл, что было бы дальше (не сыграно)');
      r.rev++;
    }
    res.json(view(r, u));
  });
  // реплей последней сыгранной раздачи стола: только публичное + мои карты + вскрытые/показанные
  R.get('/room/:code/lasthand', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const h = x.r.last;
    if (!h) return res.json({ lasthand: null });
    const shownSeat = i => h.result && h.result.shown.some(z => z.seat === i);
    res.json({ lasthand: { n: h.n || undefined, button: h.dealer, sbSeat: h.sb, bbSeat: h.bb, sb: x.r.sb, bb: x.r.bb, ante: x.r.ante || undefined,
      players: h.start0.map((st, i) => (h.s[i] ? { seat: i, name: h.s[i].name || (x.r.seats[i] && x.r.seats[i].name), start: st, folded: h.s[i].folded || undefined } : null)).filter(Boolean),
      board: h.board.map(c => c.id), acts: h.acts, history: h.log,
      cards: Object.fromEntries(h.s.map((p, i) => [i, p && p.cards && p.cards.length === 2 ? (p.id === u.id || shownSeat(i) ? p.cards.map(c => c.id) : (h.reveal && h.reveal[i]) ? p.cards.map((c, k) => (h.reveal[i].includes(k) ? c.id : null)) : null) : null]).filter(e => e[1])),
      result: h.result } });
  });
  // «Докупить»: фишки кончились — игрок сам решает, автодокупки нет
  R.post('/room/:code/rebuy', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x, p = r.seats[i];
    if (!p.broke) return res.status(400).json({ error: 'Докупать сейчас не нужно' });
    if (r.gold) { gold.ensure(u.id, r.minBuy); p.stack = Math.min(r.cap, gold.balance(u.id)); } else p.stack = r.buyin;
    p.broke = null; p.sit = false; p.tmo = 0; p.at = NOW(); r.rev++;
    if (r.started && !r.hand) startHand(r);
    res.json(view(r, u));
  });
  // «Я вернулся»: снимает sitting out, со следующей раздачи игрока снова сдают
  R.post('/room/:code/sitin', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    x.r.seats[x.i].sit = false; x.r.seats[x.i].tmo = 0; x.r.rev++;
    if (x.r.started && !x.r.hand && !x.r.tour) startHand(x.r);
    res.json(view(x.r, u));
  });
  // хозяин запускает стол: пустые места по желанию занимают боты
  R.post('/room/:code/start', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x;
    if (r.started) return res.status(400).json({ error: 'Стол уже играет' });
    if (i !== r.host) return res.status(400).json({ error: 'Стол запускает тот, кто его открыл' });
    r.fill = (req.body || {}).fill !== false;
    if (r.fill) addBots(r, SEATS);
    if (r.seats.filter(Boolean).length < 2) return res.status(400).json({ error: 'Ждите ещё одного игрока или добавьте бота' });
    begin(r);
    res.json(view(r, u));
  });

  R.post('/room/:code/bot', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x;
    if (r.started) return res.status(400).json({ error: 'Стол уже играет' });
    if (i !== r.host) return res.status(400).json({ error: 'Бота добавляет хозяин стола' });
    if (!r.seats.some(s => !s)) return res.status(400).json({ error: 'Свободных мест нет' });
    addBots(r, 1); r.rev++;
    res.json(view(r, u));
  });

  // «Заново» за столом с ботами: новые фишки, раздача с первой; блайнды можно сменить
  R.post('/room/:code/rematch', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const x = table(req, res, u); if (!x) return;
    const r = x.r;
    if (!r.solo) return res.status(400).json({ error: 'Раздачи идут подряд, новая начнётся сама' });
    const sb = BLINDS.includes(Number((req.body || {}).sb)) ? Number(req.body.sb) : r.sb;
    r.sb = sb; r.bb = sb * 2; r.buyin = sb * 100;
    for (const p of r.seats) if (p) p.stack = r.buyin;
    r.n = 0; r.dealer = -1;
    begin(r);
    res.json(view(r, u));
  });

  // список столов людей в зале (Дрон 08.12): открытые столы на Голд или на CROWN, где есть свободное место
  R.get('/poker/tables', (req, res) => {
    const u = who(req);
    if (!u) return res.status(401).json({ error: 'не удалось опознать игрока' });
    if (!hit('list' + u.id, 120)) return tooFast(res);
    const crownT = req.query.money === 'crown', tables = [];
    for (const r of rooms.values()) {
      const mine = r.seats.some(s => s && s.id === u.id);
      if (r.solo || (crownT ? !r.crown : !r.gold) || (!r.open && !mine)) continue;
      if (!mine && r.seats.every(s => !s || s.bot || s.away)) continue;   // все люди за столом отошли или закрыли игру — в списке не показываем
      const taken = r.seats.filter(Boolean).length;
      if (taken >= SEATS && !mine) continue;
      tables.push({ code: r.code, sb: r.sb, bb: r.bb, taken, seats: SEATS, free: SEATS - taken, people: r.seats.filter(s => s && !s.bot).length,
        host: (r.seats[r.host] || {}).name || '', started: r.started, mine });
    }
    tables.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || b.people - a.people);
    res.json({ tables: tables.slice(0, 30) });
  });

  // замок: хозяин закрывает стол — его не видно в списке, сесть можно только по ссылке (Дрон 08.12)
  R.post('/room/:code/lock', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    if (!hit('act' + u.id, 20)) return tooFast(res);
    const x = table(req, res, u); if (!x) return;
    const { r, i } = x;
    if (r.solo) return res.status(400).json({ error: 'Этот стол и так только твой' });
    if (i !== r.host) return res.status(400).json({ error: 'Закрыть стол может только хозяин' });
    r.open = (req.body || {}).open === true; r.rev++;
    res.json(view(r, u));
  });

  R.post('/room/:code/leave', (req, res, next) => {
    if (!mine(req)) return next();
    const u = me(req, res); if (!u) return;
    const r = mine(req), i = r.seats.findIndex(s => s && s.id === u.id);
    if (i >= 0 && r.tour) { r.seats[i].at = 0; r.seats[i].away = true; r.rev++; return res.json({ ok: true }); }   // из турнира не встают: место ждёт, карты сбрасываются сами
    if (i >= 0) {
      if (!r.started) { if (r.host === i) dropRoom(r); else { if (r.crown) crown.stand(r.seats[i].id, r.seats[i].stack); r.seats[i] = null; r.rev++; } }
      else leave(r, i);
    }
    res.json({ ok: true });
  });

  return R;
}

// ── субботний турнир: столы ведёт saturday.mjs ──────────────────────────────
export function tourOpen(meta, players, sb) {
  let code;
  do { code = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (rooms.has(code));
  const r = { code, open: false, gold: false, crown: false, tour: meta, sb, bb: sb * 2, buyin: 0, cap: 0, minBuy: 0, fill: false, solo: false,
    seats: Array(meta.seats || SEATS).fill(null), host: -1, dealer: -1, rev: 1, n: 0, hand: null, started: true };
  players.forEach((p, i) => { const bot = String(p.id).startsWith('bot:'); r.seats[i] = { id: p.id, name: clean(p.name), bot, stack: p.stack, at: p.at || 0, away: !bot && !p.at }; });   // 'bot:' — боты тестового турнира
  rooms.set(code, r);
  return r;
}
export function tourRooms(tid) { return [...rooms.values()].filter(r => r.tour && r.tour.tid === tid); }
export function tourClose(r) {
  rooms.delete(r.code);
  closed.set(r.code, { tour: r.tour, at: NOW() });
  for (const [k, g] of closed) { if (closed.size <= 100 && NOW() - g.at < 3600e3) break; closed.delete(k); }
}
export function tourSeat(r, p) {
  const i = r.seats.findIndex(s => !s);
  if (i < 0) return false;
  const bot = String(p.id).startsWith('bot:');
  r.seats[i] = { id: p.id, name: clean(p.name), bot, stack: p.stack, at: p.at || 0, away: !bot && !p.at }; r.rev++;
  return true;
}
export const _botTurn = r => botTurn(r);   // для симуляции
export const _t = { rooms, closed, restOfBoard, leave, startHand, act, view, tick, showdown, potsOf, handName, newRoomRaw: r => { rooms.set(r.code, r); return r; } };   // для юнит-тестов (tests/poker-engine.test.mjs)

// ── для зала и приглашений в tavern.mjs ─────────────────────────────────────
export function live(uid) { for (const r of rooms.values()) if (r.seats.some(s => s && s.id === uid)) return r; return null; }
export function statusOf(uid) {
  const r = live(uid);
  if (!r) return null;
  if (r.started) return { playing: 'poker' };
  return r.open ? { waiting: 'poker', code: r.code, stake: r.sb, money: r.crown ? 'crown' : r.gold ? 'gold' : 'chips' } : { waiting: 'link' };    // стол по ссылке в зале виден, но сесть по кнопке нельзя
}
export function summary(uid) {
  const r = live(uid);
  return r ? { code: r.code, game: 'poker', open: r.open, ready: true } : null;
}
// ответ на приглашение: обоих сажаем за новый стол, начинает хозяин; stake — малый блайнд в Голд
export function accept(host, guest, stake) {
  const r = newRoom(host, { open: false, sb: stake }, null);
  r.seats[1] = person(guest);
  r.seats[1].stack = r.gold ? Math.min(gold.ensure(guest.id, r.minBuy), r.cap) : r.buyin; r.rev++;
  return r.code;
}
