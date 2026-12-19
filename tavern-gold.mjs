// Голд — бесплатная валюта таверны.
//
// 100 в подарок на первом входе, игры между людьми идут на Голд, с ботом — бесплатно.
// Голд ничего не стоит: купить или вывести её нельзя, к CROWN, кошелькам и общей базе
// (data/) модуль не подключён. Счета лежат в отдельном файле рядом с сервером.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.TAVERN_GOLD_FILE || path.join(HERE, 'tavern-gold.json');
const TMP = FILE + '.tmp';

export const GIFT = 100;      // подарок на первом входе
export const REFILL = 100;    // сколько бесплатно начисляем тому, у кого не хватает на игру
const KEEP = 20000;           // столько счетов храним: старые, к которым давно не заходили, убираются

let db = { v: 1, players: {} };
try { const x = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (x && x.players) db = x; } catch (e) { /* первого входа ещё не было */ }

let dirty = false, size = Object.keys(db.players).length;
function row(uid) {
  let p = db.players[uid];
  if (!p) { p = db.players[uid] = { g: 0, at: Date.now() }; size++; dirty = true; }
  return p;
}

export function balance(uid) { return (db.players[uid] && db.players[uid].g) || 0; }

// первый вход в таверну — подарок, в остальные заходы просто счёт
export function entry(uid) {
  const p = row(uid), first = !p.seen;
  if (first) { p.g = GIFT; p.seen = true; dirty = true; }
  if (Date.now() - p.at > 86400e3) { p.at = Date.now(); dirty = true; }   // отметка «заходил недавно» — раз в сутки
  return { g: p.g, first };
}

export function add(uid, amt) {
  const p = row(uid);
  p.g = Math.max(0, p.g + Math.round(Number(amt) || 0)); p.at = Date.now(); dirty = true;
  return p.g;
}

// у игрока должно быть не меньше min Голд; если меньше — начисляем бесплатно. Возвращает счёт.
export function ensure(uid, min) {
  const p = row(uid);
  if (p.g >= min) return p.g;
  p.g = Math.max(p.g + REFILL, min); p.at = Date.now(); dirty = true;
  return p.g;
}

function prune() {
  const list = Object.entries(db.players).sort((a, b) => a[1].at - b[1].at);
  for (const [uid] of list.slice(0, list.length - KEEP)) delete db.players[uid];
  size = KEEP;
}
function save() {
  if (!dirty) return;
  if (size > KEEP * 2) prune();
  dirty = false;
  try {
    fs.writeFileSync(TMP, JSON.stringify(db));   // через временный файл: обрыв не должен оставить огрызок
    fs.renameSync(TMP, FILE);
  } catch (e) { console.error('не удалось сохранить Голд:', e.message); }
}
export function flush() { dirty = true; save(); }

setInterval(save, 1000).unref();
process.on('exit', save);
// при остановке сервиса (перезапуск) событие 'exit' не приходит — выходим сами, чтобы счёт успел записаться
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
