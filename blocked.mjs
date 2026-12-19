// LIDIYA 23.11.2026: заблокированные Telegram id (угнанные аккаунты). Список в data/blocked-ids.json,
// правится без перезапуска (перечитывается раз в 10 с). Вход, мост бота и рефералы для них закрыты.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'blocked-ids.json');
let cache = new Set(); let at = 0;
export function isBlocked(id) {
  if (Date.now() - at > 10000) {
    at = Date.now();
    try { const a = JSON.parse(fs.readFileSync(FILE, 'utf8')); cache = new Set((Array.isArray(a) ? a : (a.ids || [])).map(String)); } catch (e) { /* нет файла — никого не блокируем */ }
  }
  return cache.has(String(id));
}
