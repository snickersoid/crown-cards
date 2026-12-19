// Сверка Гидра-NFT по кошельку.
//
// Своей проверки цепочки не пишем: она уже есть в MemberRewards и ей же
// пользуется Crownville. Спрашиваем тот же адрес, что и город, поэтому
// расхождений между играми быть не может.
//
// Главное правило экосистемы: ОДИН NFT = ОДИН аккаунт. Один кошелёк можно
// привязать к нескольким телеграм-аккаунтам, поэтому считаем не «сколько NFT
// на кошельке», а «сколько закреплено именно за этим игроком». Иначе твинки
// заходили бы в лигу NFT всей толпой с одного кошелька.

import * as store from './store.mjs';

const MR = 'https://nft.memberrewards.pro';
const ADDR_RE = /^(UQ|EQ|kQ|0Q)[A-Za-z0-9_-]{46}$/;

export async function holdingsOf(wallet) {
  const r = await fetch(MR + '/api/nft/hydra/holdings?owner=' + encodeURIComponent(wallet),
    { signal: AbortSignal.timeout(12000) });
  const d = await r.json();
  if (!d || !d.ok || !Array.isArray(d.holdings)) throw new Error('сверка не ответила');
  return d.holdings;
}

// Уровень по числу закреплённых Гидр: три и больше дают третий уровень.
export function levelOf(n) { return Math.max(0, Math.min(3, n)); }

export async function bind(uid, wallet) {
  const w = String(wallet || '').trim();
  if (!ADDR_RE.test(w)) return { error: 'Адрес кошелька выглядит неправильно' };

  let holdings;
  try { holdings = await holdingsOf(w); }
  catch (e) { return { error: 'Не удалось проверить кошелёк, попробуйте позже' }; }

  const reg = store.hydraOwners();
  let mine = 0, taken = 0;
  for (const h of holdings) {
    const idx = Number(h && h.index);
    if (!Number.isFinite(idx)) continue;
    const cur = reg[String(idx)];
    if (!cur) { reg[String(idx)] = uid; mine++; continue; }
    if (cur === uid) { mine++; continue; }
    taken++;                       // NFT уже закреплён за другим аккаунтом
  }
  // Закрепления, которых на кошельке больше нет, отпускаем: NFT могли продать.
  const own = new Set(holdings.map((h) => String(Number(h && h.index))));
  for (const [idx, owner] of Object.entries(reg)) {
    if (owner === uid && !own.has(idx)) delete reg[idx];
  }

  const p = store.player(uid);
  // Вывод CROWN идёт только на привязанный кошелёк; после СМЕНЫ кошелька он закрыт на сутки (withdraw.mjs).
  if (p.wallet && store.walletRaw(p.wallet) !== store.walletRaw(w)) p.walletChangedAt = Date.now();
  p.wallet = w;
  store.setNft(uid, levelOf(mine));
  store.touch(); store.save();
  return {
    wallet: w, hydras: mine, taken, nft: levelOf(mine),
    league: mine > 0 ? 'nft' : 'open',
  };
}

// Перепроверка: NFT могли продать или докупить, лига не должна застревать.
export async function refresh(uid) {
  const p = store.player(uid);
  if (!p.wallet) return { error: 'Кошелёк не привязан' };
  return bind(uid, p.wallet);
}
