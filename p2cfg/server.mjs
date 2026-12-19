// Настройки оформления/колод/рубашек/панели покера v2 для всех игроков (11.12.2026).
// Отдельный маленький сервис (pm2 crowncards-p2cfg, порт 3213): игру crowncards-api не трогает, столы не сбрасывает.
// GET /cfg — всем; POST /cfg — только админам: личность проверяет основной сервер (GET /api/me с тем же X-Tg-Init),
// ключей бота здесь нет.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(HERE, 'p2cfg.json');
const ADMINS = new Set(['<ADMIN_TG_ID>', '<ADMIN_TG_ID>', '446223925']);
const MAIN = 'http://127.0.0.1:3210';
const OPT = {
  design: ['std', 'skin'], panel: ['pro', 'simple'],
  deck: ['auto', 'classic', 'four', 'tavern'], back: ['auto', 'blue', 'red', 'crown'],
};
const DEF = () => ({ design: 'std', panel: 'pro', deck: 'auto', back: 'auto',
  allow: { design: true, panel: true, deck: true, back: true },
  designs: ['std', 'skin'], decks: OPT.deck.slice(), backs: OPT.back.slice() });
function clean(c) {
  const o = DEF(); c = c && typeof c === 'object' ? c : {};
  for (const k of Object.keys(OPT)) {
    const lk = k + 's';
    if (Array.isArray(c[lk])) { const l = OPT[k].filter(v => c[lk].includes(v)); if (l.length) o[lk] = l; }
    if (typeof c[k] === 'string' && OPT[k].includes(c[k])) o[k] = c[k];
    if (k === 'design' || k === 'deck' || k === 'back') { if (!o[lk].includes(o[k])) o[lk].push(o[k]); }
    if (c.allow && typeof c.allow[k] === 'boolean') o.allow[k] = c.allow[k];
  }
  return o;
}
let CFG = { v: 1, cash: DEF(), tour: DEF(), at: 0 };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); CFG = { v: 1, cash: clean(j.cash), tour: clean(j.tour), at: j.at || 0 }; } catch (e) {}
async function adminId(init) {
  if (!init || init === 'mock') return '';
  try {
    const r = await fetch(MAIN + '/api/me', { headers: { 'X-Tg-Init': init }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return '';
    const j = await r.json(); if (!j.tg) return '';
    const u = JSON.parse(new URLSearchParams(init).get('user') || '{}');
    return String(u.id || '');
  } catch (e) { return ''; }
}
const srv = http.createServer(async (req, res) => {
  const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (req.url.split('?')[0] !== '/cfg') return send(404, { error: 'нет' });
  if (req.method === 'GET') return send(200, CFG);
  if (req.method === 'POST') {
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 20000) return send(413, { error: 'много' }); }
    const id = await adminId(req.headers['x-tg-init'] || '');
    if (!ADMINS.has(id)) return send(403, { error: 'только админам' });
    let j; try { j = JSON.parse(b); } catch (e) { return send(400, { error: 'json' }); }
    CFG = { v: 1, cash: clean(j.cash), tour: clean(j.tour), at: Date.now() };
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(CFG, null, 1)); fs.renameSync(FILE + '.tmp', FILE);
    console.log('[p2cfg] сохранено админом', id);
    return send(200, CFG);
  }
  send(405, { error: 'метод' });
});
srv.listen(3213, '127.0.0.1', () => console.log('[p2cfg] порт 3213'));
