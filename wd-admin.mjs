// Заявки на вывод CROWN из консоли сервера (то же, что кнопки владельцу в @CrownCards_game).
//   node wd-admin.mjs list [all]       — открытые и свежие заявки
//   node wd-admin.mjs ok <id>          — одобрить (review) / отправить снова (check)
//   node wd-admin.mjs no <id>          — отклонить, сумма вернётся игроку
//   node wd-admin.mjs paid <id>        — отметить отправленным (check, если CROWN уже дошли)
// Стоп-кран: touch data/WITHDRAW_OFF (всё стоит) · touch data/WITHDRAW_MANUAL (всё на ручное); rm — вернуть.
// Лимиты и правила (withdraw.mjs) меняет только владелец.
import fs from 'fs';
import crypto from 'crypto';

const TOKEN = (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8').match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1] || '';
const INTERNAL = crypto.createHmac('sha256', 'cc-internal').update(TOKEN).digest('hex');
const API = process.env.CC_API || 'http://127.0.0.1:3210';
const [cmd, arg] = process.argv.slice(2);
const H = { 'Content-Type': 'application/json', 'X-Internal': INTERNAL };

if (!cmd || cmd === 'list') {
  const r = await (await fetch(API + '/api/internal/wd/list' + (arg === 'all' ? '?all=1' : ''), { headers: H })).json();
  console.log('выключен:', r.off, '· ручной режим:', r.manual, '· отправлено всего:', r.sentTotal, 'CROWN · комиссия:', r.feeTotal, 'CROWN');
  for (const w of r.list || []) {
    console.log('#' + w.id, new Date(w.at).toISOString().slice(0, 16), w.uid, w.name, w.amount, '→', w.send, 'CROWN', w.status, w.to, w.err || '');
  }
} else if (['ok', 'no', 'paid'].includes(cmd) && arg) {
  const r = await (await fetch(API + '/api/internal/wd/act', { method: 'POST', headers: H, body: JSON.stringify({ id: Number(arg), act: cmd, by: 'cli' }) })).json();
  console.log(r);
} else {
  console.log('node wd-admin.mjs list [all] | ok <id> | no <id> | paid <id>');
}
