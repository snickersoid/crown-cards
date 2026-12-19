// Закрытый тест субботнего турнира: журнал «кто сколько внёс» и возврат ВСЕХ CROWN, потраченных в тесте.
// Работает через работающий сервер (токен из saturday.rt.token), сам players.json не трогает.
//   node rt-refund.mjs status                 — кто сколько внёс (вход/ребаи/аддон/итого/возвращено/в удержании)
//   node rt-refund.mjs refund --dry           — показать, что будет возвращено
//   node rt-refund.mjs refund --limit=1       — вернуть одному (проверка), потом без --limit — всем остальным
//   node rt-refund.mjs create [--start=ISO] [--bots=N]   — создать тест, выдаёт ссылку
//   node rt-refund.mjs allow 123 456          — открыть тест этим tg-id
//   node rt-refund.mjs start | abort
// Журнал-файл: logs/saturday-rt-journal.jsonl
import fs from 'fs';
const dir = new URL('.', import.meta.url);
const tok = fs.readFileSync(new URL('./saturday.rt.token', dir), 'utf8').trim();
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n) => { const a = rest.find((x) => x.startsWith('--' + n)); return a ? (a.includes('=') ? a.split('=')[1] : true) : null; };
const body = { op: { status: 'rt-status', refund: 'rt-refund', create: 'rt-create', allow: 'rt-allow', start: 'rt-start', abort: 'rt-abort' }[cmd] };
if (!body.op) { console.log('команды: status | refund [--dry] [--limit=N] | create [--start=ISO] [--bots=N] | allow <id>… | start | abort'); process.exit(1); }
if (cmd === 'refund') { body.dry = flag('dry') === true; body.limit = Number(flag('limit')) || 0; }
if (cmd === 'create') { const st = flag('start'); body.startAt = st ? Date.parse(st) : 0; body.bots = Number(flag('bots')) || 0; }
if (cmd === 'allow') body.uids = rest.filter((x) => /^\d+$/.test(x));
const r = await fetch('http://127.0.0.1:3210/api/sat/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Rt-Token': tok }, body: JSON.stringify(body) });
const j = await r.json();
if (cmd === 'status' && j.players) {
  console.log('тест:', j.status, '· ссылка:', j.link);
  console.log('tg-id'.padEnd(12), 'имя'.padEnd(20), 'вход'.padStart(6), 'ребаи'.padStart(7), 'аддон'.padStart(7), 'итого'.padStart(7), 'возвращено'.padStart(11), 'в удержании'.padStart(12));
  for (const p of j.players) console.log(String(p.uid).padEnd(12), String(p.name).slice(0, 19).padEnd(20), String(p.entry).padStart(6), String(p.rebuy).padStart(7), String(p.addon).padStart(7), String(p.total).padStart(7), String(p.refunded).padStart(11), String(p.held).padStart(12));
  console.log('ИТОГО списано', j.totals.charged, '· возвращено', j.totals.refunded, '· ещё к возврату', j.totals.held);
} else console.log(JSON.stringify(j, null, 1));
