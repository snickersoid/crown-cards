// Звуки покера для старого стола (Олег 09.12): те же файлы и события, что у нового стола Алекса (poker2.js, p2/snd).
// Звук вкл/выкл и громкость — общие с новым столом (ключ cc_p2_set). Первый звук только после касания.
const SKEY = "cc_p2_set";
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const set = () => { try { return Object.assign({snd: true, vol: .6}, JSON.parse(lsGet(SKEY) || "{}")); } catch (e) { return {snd: true, vol: .6}; } };
const SND = ["deal", "flop", "board", "check", "call", "bet", "raise", "allin", "fold", "win", "turn", "click", "tick", "show"];
const EVS = {deal: "deal", blind: "call", check: "check", call: "call", bet: "bet", raise: "raise", allin: "allin", fold: "fold", flop: "flop", turn: "board", river: "board", win: "win", show: "show"};
let allow = false;   // пока только Олегу (09.12 «выкладывай только для меня»), включает index.js
let actx = null, gainN = null, bufs = {}, lastEv = -1, wasMy = false;
function unlock() {
  if (!allow) return;
  if (actx) { if (actx.state === "suspended") actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)(); gainN = actx.createGain(); gainN.connect(actx.destination);
    if (actx.state === "suspended") actx.resume();
    SND.forEach(k => fetch(new URL("p2/snd/" + k + ".mp3", import.meta.url)).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no))).then(buf => { bufs[k] = buf; }).catch(() => {}));
  } catch (e) { actx = null; }
}
["pointerdown", "touchend", "keydown", "click"].forEach(ev => addEventListener(ev, unlock, {capture: true, passive: true}));
function play(k, delay = 0) {
  const S = set();
  if (!S.snd || !actx || !bufs[k] || document.hidden) return;
  try { gainN.gain.value = Math.max(0, Math.min(1, S.vol)); const src = actx.createBufferSource(); src.buffer = bufs[k]; src.connect(gainN); src.start(actx.currentTime + delay); } catch (e) {}
}
export const psnd = {
  // новые события раздачи от сервера — звуком; свой ход — отдельный сигнал
  hand(h, my) {
    if (!h || !allow) return;
    const ev = h.events || [], mx = ev.reduce((a, e) => Math.max(a, e.id), -1);
    if (lastEv < 0) lastEv = mx; else { ev.filter(e => e.id > lastEv).slice(0, 5).forEach((e, i) => EVS[e.t] && play(EVS[e.t], i * .14)); lastEv = Math.max(lastEv, mx); }
    if (my && !wasMy) play("turn", .3); wasMy = my;
  },
  allow() { allow = true; },
  reset() { lastEv = -1; wasMy = false; },
  get on() { return set().snd; },
  toggle() {
    const S = set(); S.snd = !S.snd;
    try { const all = Object.assign(JSON.parse(lsGet(SKEY) || "{}"), {snd: S.snd}); localStorage.setItem(SKEY, JSON.stringify(all)); } catch (e) {}
    if (S.snd) { unlock(); play("check"); }
    return S.snd;
  },
};
