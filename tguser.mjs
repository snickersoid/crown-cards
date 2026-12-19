// Подписанные initData для тестов: часть возможностей доступна только из
// Телеграма, и проверять их гостевым ключом нельзя. Подпись делаем тем же
// ключом бота, что и Телеграм, поэтому сервер видит настоящего игрока.
import crypto from 'crypto';
import fs from 'fs';

const TOKEN = (fs.readFileSync('/root/.secrets/crowncards-bot.env', 'utf8')
  .match(/CROWNCARDS_BOT_TOKEN\s*=\s*(\S+)/) || [])[1];

export function initDataFor(id, name) {
  const user = JSON.stringify({ id: Number(id), first_name: name || ('Тест' + id) });
  const params = { auth_date: String(Math.floor(Date.now() / 1000)), user };
  const check = Object.keys(params).sort().map((k) => k + '=' + params[k]).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const hash = crypto.createHmac('sha256', secret).update(check).digest('hex');
  const q = new URLSearchParams(params);
  q.set('hash', hash);
  return q.toString();
}

export function headersFor(id, name) {
  return { 'Content-Type': 'application/json', 'X-Tg-Init': initDataFor(id, name) };
}
