// NFT-карты колоды «Crown Cards: Hydra Deck» (74 шт., выпущены 02.12.2026) — значок за столом.
//
// Владельцев смотрим прямо в цепочке (tonapi), список всей коллекции держим в памяти
// и обновляем раз в 10 минут: 74 предмета — один запрос.
// Правило экосистемы то же, что у Гидр: ОДИН NFT = ОДИН аккаунт. Карта закрепляется
// за первым игроком, который привязал кошелёк с ней; твинки с того же кошелька её не получат.
// Продал карту — значок пропадает сам при следующем обновлении списка.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as store from './store.mjs';

export const COLLECTION = 'EQByud3CLoyyXWC_BfKwHW69TJ2udmDSd80CdF1dTKtDh08Y';
const API = 'https://tonapi.io/v2/nfts/collections/' + COLLECTION + '/items?limit=100&offset=';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(DIR, 'data', 'cardnft.json');
const EVERY = 10 * 60 * 1000;
const LEGEND = { 0: 'king', 1: 'surmag' };   // индекс 0 — Король Crownville 1/1, 1 — Сурмаг 1/1

let owners = {};          // индекс → владелец в цепочке ('0:hex')
let loadedAt = 0, loading = null;
let reg = {};             // индекс → uid, за кем карта закреплена
try { reg = JSON.parse(fs.readFileSync(FILE, 'utf8')).reg || {}; } catch (e) { reg = {}; }

function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify({ reg, at: Date.now() }));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) { console.log('[cardnft] не сохранил', e.message); }
}

async function load() {
  const next = {};
  for (let off = 0; off < 1000; off += 100) {
    const r = await fetch(API + off, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('tonapi ' + r.status);
    const d = await r.json();
    const items = (d && d.nft_items) || [];
    for (const it of items) {
      const idx = Number(it.index), own = it.owner && it.owner.address;
      if (Number.isFinite(idx) && own) next[String(idx)] = String(own).toLowerCase();
    }
    if (items.length < 100) break;
  }
  if (!Object.keys(next).length) throw new Error('пустой список');
  owners = next; loadedAt = Date.now();
}

// Обновить список владельцев, если устарел. force — при привязке кошелька.
export async function refresh(force) {
  if (!force && Date.now() - loadedAt < EVERY) return;
  if (!loading) loading = load().catch((e) => console.log('[cardnft] сверка не прошла:', e.message)).finally(() => { loading = null; });
  await loading;
}

// Привязка/перепроверка кошелька: закрепить карты с этого кошелька за игроком.
export async function sync(uid, wallet) {
  uid = String(uid);
  await refresh(true);
  if (!loadedAt) return { cards: 0, taken: 0, error: 'Карты сейчас не проверить, попробуйте позже' };
  const raw = store.walletRaw(wallet);
  let mine = 0, taken = 0, changed = false;
  for (const [idx, own] of Object.entries(owners)) {
    if (!raw || own !== raw) continue;
    const cur = reg[idx];
    if (!cur) { reg[idx] = uid; mine++; changed = true; continue; }
    if (cur === uid) { mine++; continue; }
    taken++;                                   // карта уже закреплена за другим аккаунтом
  }
  for (const [idx, who] of Object.entries(reg)) {   // карты, которых на кошельке больше нет, отпускаем
    if (who === uid && owners[idx] !== raw) { delete reg[idx]; changed = true; }
  }
  if (changed) save();
  return { cards: mine, taken };
}

// Значок для стола: только карты, которые сейчас и закреплены за игроком, и лежат на его кошельке.
// Без сети — по последнему известному списку. Нет карт — null.
export function badge(uid) {
  if (!uid || !loadedAt) return null;
  uid = String(uid);
  const held = Object.keys(reg).filter((idx) => reg[idx] === uid);
  if (!held.length) return null;                     // сначала дешёвая проверка — store.player() завёл бы лишнюю запись
  const raw = store.walletRaw(store.player(uid).wallet || '');
  if (!raw) return null;
  let n = 0, lg = '';
  for (const idx of held) {
    if (owners[idx] !== raw) continue;
    n++;
    if (LEGEND[idx]) lg = LEGEND[idx];
  }
  return n ? (lg ? { n, lg } : { n }) : null;
}

refresh(true);
setInterval(() => refresh(false), EVERY).unref();
