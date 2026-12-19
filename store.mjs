// Память игроков: колоды и счёт побед.
//
// Партии живут в оперативной памяти и переживать перезапуск не обязаны, а вот
// собранная колода обязана: потерять её из-за перезапуска сервиса нельзя.
// Файл, а не база: игроков десятки, а лишний сервис на этом хосте не нужен.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(HERE, 'data', 'players.json');
const TMP = FILE + '.tmp';

let db = { players: {}, prints: {}, lastCardId: 0, invoices: {}, txs: {} };
try {
  db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (!db.players) db.players = {};
  if (!db.prints) db.prints = {};
  if (!db.lastCardId) db.lastCardId = 0;
  if (!db.invoices) db.invoices = {};
  if (!db.txs) db.txs = {};
} catch (e) { /* первого запуска ещё не было */ }

// Счета на оплату и журнал обработанных транзакций живут здесь же: терять их
// нельзя, иначе оплаченный пак выдадут второй раз или не выдадут вовсе.
export function invoices() { return db.invoices; }

// Счета CrownPay (пополнение баланса CROWN): ждущие и зачисленные — по номеру счёта хаба.
export function crownpay() {
  if (!db.crownpay) db.crownpay = { pending: {}, done: {} };
  return db.crownpay;
}

// Реестр закреплений Гидр: индекс NFT -> игрок. Один NFT = один аккаунт.
export function hydraOwners() {
  if (!db.hydra) { db.hydra = {}; dirty = true; }
  return db.hydra;
}
export function processedTx() { return db.txs; }

// Идущие партии и история законченных. Партия в памяти умирала при перезапуске,
// а разбирать жалобу «меня засчитали проигравшим» было нечем.
export function matches() {
  if (!db.matches) { db.matches = {}; dirty = true; }
  return db.matches;
}

export function pushHistory(uid, rec) {
  if (!db.history) db.history = {};
  const list = db.history[uid] || (db.history[uid] = []);
  list.unshift(rec);
  if (list.length > 20) list.length = 20;
  dirty = true;
}

export function history(uid) { return (db.history && db.history[uid]) || []; }

// Сезоны турнира.
export function seasons() {
  if (!db.seasons) { db.seasons = {}; dirty = true; }
  return db.seasons;
}

// Предложения обмена между игроками.
export function offers() {
  if (!db.offers) { db.offers = {}; dirty = true; }
  return db.offers;
}

// Номер выпуска сквозной по всей игре и назад не откатывается: он и есть та
// ценность, ради которой карту показывают другим.
export function nextPrint(name) {
  db.prints[name] = (db.prints[name] || 0) + 1;
  dirty = true;
  return db.prints[name];
}

export function nextCardId() {
  db.lastCardId += 1;
  dirty = true;
  return db.lastCardId;
}

export function touch() { dirty = true; }

// Адрес TON в любой записи (UQ/EQ/raw) → «wc:hash»: так сравниваем кошельки при смене.
export function walletRaw(a) {
  a = String(a || '').trim();
  const m = a.match(/^(-?\d+):([0-9a-fA-F]{64})$/);
  if (m) return Number(m[1]) + ':' + m[2].toLowerCase();
  try {
    const b = Buffer.from(a.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (b.length !== 36) return '';
    return b.readInt8(1) + ':' + b.subarray(2, 34).toString('hex');
  } catch (e) { return ''; }
}

// Подарочные/бонусные CROWN (p.crownBonus) лежат в общем балансе, но НЕ выводятся и тратятся первыми.
// Начислять подарок — только withdraw.grantBonus(). Возвращает, сколько бонуса ушло в трату.
export function useBonus(p, amt) {
  const b = Math.min(p.crownBonus || 0, Math.max(0, Number(amt) || 0));
  if (b > 0) { p.crownBonus = Math.round(((p.crownBonus || 0) - b) * 100) / 100; dirty = true; }
  return b;
}
export function withdrawable(p) {
  const c = p.crown || 0;
  return Math.max(0, Math.round((c - Math.min(p.crownBonus || 0, c)) * 100) / 100);
}

let dirty = false;
export function save() {
  if (!dirty) return;
  dirty = false;
  try {
    // Пишем через временный файл: обрыв на середине не должен оставить огрызок.
    fs.writeFileSync(TMP, JSON.stringify(db));
    fs.renameSync(TMP, FILE);
  } catch (e) { console.error('не удалось сохранить игроков:', e.message); }
}
setInterval(save, 5000).unref();
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { save(); process.exit(0); });

export function player(uid, name) {
  let p = db.players[uid];
  if (!p) {
    p = { name: name || 'Игрок', decks: {}, stats: { games: 0, wins: 0, losses: 0 }, at: Date.now() };
    db.players[uid] = p;
    dirty = true;
  }
  if (name && p.name !== name) { p.name = name; dirty = true; }
  return p;
}

export function setDeck(uid, side, names) {
  const p = player(uid);
  p.decks[side] = names;
  dirty = true;
}

export function getDeck(uid, side) {
  const p = db.players[uid];
  return (p && p.decks && p.decks[side]) || null;
}

export function recordResult(uid, won) {
  const p = player(uid);
  p.stats.games++;
  if (won) p.stats.wins++; else p.stats.losses++;
  dirty = true;
}

// Число Гидр за игроком: пока проставляется только мостом, сам игрок его
// назначить не может, иначе лига без NFT перестанет быть лигой без NFT.
export function nft(uid) {
  const p = db.players[uid];
  return (p && p.nft) || 0;
}

export function setNft(uid, n) {
  const p = player(uid);
  p.nft = Math.max(0, Math.min(3, Number(n) || 0));
  dirty = true;
}

// Кто платил: адреса в цепочке приходят в другой форме записи, поэтому
// сравниваем по хвосту, который у всех форм одинаковый.
export function byWallet(addr) {
  const tail = String(addr || '').slice(-40);
  if (tail.length < 20) return null;
  for (const [uid, p] of Object.entries(db.players)) {
    if (p.wallet && String(p.wallet).slice(-40) === tail) return uid;
  }
  return null;
}

// все id игроков (субботний турнир: анонс)
export function allIds() { return Object.keys(db.players); }

export function stats(uid) {
  const p = db.players[uid];
  return (p && p.stats) || { games: 0, wins: 0, losses: 0 };
}

export function top(n = 10) {
  return Object.values(db.players)
    .filter((p) => p.stats.games >= 3)
    .sort((a, b) => b.stats.wins - a.stats.wins)
    .slice(0, n)
    .map((p) => ({ name: p.name, wins: p.stats.wins, games: p.stats.games }));
}
