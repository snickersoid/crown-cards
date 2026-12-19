// Броски карт на стол и отклик вибрацией (Telegram HapticFeedback).
// Карта прилетает от того, кто её положил, и ложится на стол каждый раз по-своему:
// закрученная, скользящая или аккуратно положенная. Угол, под которым она легла, запоминается,
// чтобы при перерисовке стола карта не «прыгала».
const tg = window.Telegram && window.Telegram.WebApp;
const canBuzz = () => { try { return !!(tg && tg.HapticFeedback && tg.isVersionAtLeast && tg.isVersionAtLeast("6.1")); } catch (e) { return false; } };

// kind: light | medium | heavy | soft | rigid — удар; tick — выбор; win | lose — итог партии
export function buzz(kind = "light") {
  if (!canBuzz()) return;
  try {
    if (kind === "tick") tg.HapticFeedback.selectionChanged();
    else if (kind === "win") tg.HapticFeedback.notificationOccurred("success");
    else if (kind === "lose") tg.HapticFeedback.notificationOccurred("warning");
    else tg.HapticFeedback.impactOccurred(kind);
  } catch (e) {}
}

const R = (a, b) => a + Math.random() * (b - a);
const sign = () => (Math.random() < .5 ? -1 : 1);
const angles = new Map();

// карта уже лежит: тот же угол, без анимации
export function settle(img, key) {
  img.style.animation = "none";
  if (angles.has(key)) img.style.rotate = angles.get(key) + "deg";
}

// from: "me" — снизу (своя рука), "foe" — сверху (соперник), "deck" — из колоды/от раздающего, "left" | "right" — сбоку
export function toss(img, key, from = "foe", opts = {}) {
  const kind = Math.random();
  let fx, fy;
  if (from === "me") { fx = R(-14, 14); fy = R(48, 70); }
  else if (from === "deck") { fx = R(-6, 6); fy = R(-60, -42); }
  else if (from === "left") { fx = R(-60, -45); fy = R(-30, -10); }
  else if (from === "right") { fx = R(45, 60); fy = R(-30, -10); }
  else { fx = R(-14, 14); fy = R(-70, -48); }
  const end = opts.level ? 0 : opts.flat ? R(-2.5, 2.5) : R(-11, 11);   // level (11.12): покер — карта ложится строго ровно           // под каким углом легла
  let spin, dur, ease, lift;
  if (kind < .4) { spin = end + sign() * R(320, 620); dur = R(.5, .66); ease = "cubic-bezier(.12,.72,.2,1)"; lift = 1.32; }   // закрутил
  else if (kind < .78) { spin = end + sign() * R(25, 70); dur = R(.4, .52); ease = "cubic-bezier(.2,.8,.25,1)"; lift = 1.18; }  // скользнула
  else { spin = end + R(-6, 6); dur = R(.34, .42); ease = "cubic-bezier(.3,.9,.35,1)"; lift = 1.5; }                           // положил сверху
  angles.set(key, end);
  const s = img.style;
  s.setProperty("--fx", fx + "vw"); s.setProperty("--fy", fy + "vh");
  s.setProperty("--r0", spin + "deg"); s.setProperty("--r1", end + "deg"); s.setProperty("--k", lift);
  s.rotate = end + "deg";
  s.animation = `toss ${dur.toFixed(2)}s ${ease} both`;
  if (opts.delay) s.animationDelay = opts.delay + "s";
  if (opts.quiet !== true) setTimeout(() => buzz(kind < .4 ? "medium" : "light"), (dur * .78 + (opts.delay || 0)) * 1000);
}
