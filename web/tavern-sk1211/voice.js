// Голос за покерным столом Таверны (11.12.2026): WebRTC, сетка «каждый с каждым» (до 9 игроков).
// Сигналинг — свой маленький сервис /api/tavern/voice/* (HTTP, длинный опрос); звук идёт между игроками напрямую или через свой TURN.
// По умолчанию выключено; микрофон спрашивается только по нажатию кнопки «Голос». Ничего не записывается и не сохраняется.
// Модуль самостоятельный: сам берёт стол из window.__tavern.net.debug.room(), сам ставит кнопку в верхнюю панель #bar
// и метки на места игроков ([data-seat]). Панель действий не трогает. Свой звук (не связан с выключателем музыки/звуков игры).
const API = "/api/tavern/voice/";
const tg = window.Telegram && window.Telegram.WebApp;
let INIT = ""; try { INIT = (tg && tg.initData) || ""; } catch (e) {}
let GUEST = ""; try { GUEST = localStorage.getItem("cc_guest") || ""; } catch (e) {}
const RELAY = /[?&]vcrelay=1/.test(location.search);                    // проверка: гнать звук только через TURN
const SPEAK_ON = 0.035, SPEAK_OFF = 0.02;

const S = {on: false, code: "", sid: "", gen: 0, listen: false, mic: true, local: null, ice: [], peers: new Map(), members: [], ver: "", ac: null, abort: null, ctx: null, myLevel: 0, speakingMe: false};
const muted = new Set();                                                 // заглушенные места (у себя), живёт до перезагрузки страницы
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
const net = () => window.__tavern && window.__tavern.net;
const roomNow = () => { try { const r = net() && net().room(); return r && r.game === "poker" ? r : null; } catch (e) { return null; } };

// ── стили ───────────────────────────────────────────────────────────────────
(function css() {
  const s = document.createElement("style");
  s.textContent = `
#vcBox{display:inline-flex;gap:6px;align-items:center;position:relative}
#vcBox button{white-space:nowrap}
#vcBox button.vcon{border-color:#2fbf71!important;color:#9ff0c4!important}
#vcBox button.vcoff{border-color:#c0544f!important;color:#ffb3ae!important}
#vcMenu{position:fixed;z-index:60;min-width:230px;max-width:min(92vw,330px);max-height:70vh;overflow:auto;background:#141b21;color:#e8edf0;border:1px solid #2c3944;border-radius:12px;padding:10px;font:14px system-ui,sans-serif;box-shadow:0 8px 28px #000a}
#vcMenu h4{margin:0 0 8px;font:700 14px system-ui,sans-serif}
#vcMenu .vcr{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #243039}
#vcMenu .vcr b{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#vcMenu .vcr i{font-style:normal;opacity:.7;font-size:12px}
#vcMenu .vcr .dot{width:9px;height:9px;border-radius:50%;background:#46525c}
#vcMenu .vcr.sp .dot{background:#3be37b;box-shadow:0 0 8px #3be37b}
#vcMenu button{background:#1b232a;color:#e8edf0;border:1px solid #2c3944;border-radius:9px;padding:6px 10px;font:600 13px system-ui,sans-serif}
#vcMenu .vcrow{display:flex;gap:8px;margin-top:10px}
#vcMenu .vcrow button{flex:1}
#vcToast{position:fixed;z-index:61;left:50%;transform:translateX(-50%);top:calc(var(--tgtop,0px) + 52px);max-width:88vw;background:#141b21ee;color:#fff;border:1px solid #2c3944;border-radius:10px;padding:8px 12px;font:600 13px system-ui,sans-serif;text-align:center}
[data-seat].vc-in{--vcg:#2fbf71}
[data-seat] .vcb{position:absolute;top:-4px;right:-4px;z-index:5;min-width:20px;height:20px;border-radius:10px;background:#1b232a;border:1px solid #2fbf71;color:#9ff0c4;font:12px/18px system-ui,sans-serif;text-align:center;pointer-events:none}
[data-seat] .vcb.off{border-color:#c0544f;color:#ffb3ae}
[data-seat].vc-sp img.av,[data-seat].vc-sp img.pav{box-shadow:0 0 0 3px #3be37b,0 0 16px 3px #3be37b!important;border-radius:50%}
[data-seat].vc-sp .vcb{background:#2fbf71;color:#04210f;border-color:#3be37b}
`;
  document.head.append(s);
})();

// ── сообщения ───────────────────────────────────────────────────────────────
let toastT = 0;
function say(text, ms) {
  let t = $("vcToast"); if (!t) { t = el("div"); t.id = "vcToast"; document.body.append(t); }
  t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 6000);
}

// ── сеть к сигналингу ───────────────────────────────────────────────────────
const hdr = () => ({"Content-Type": "application/json", "X-Tg-Init": INIT, "X-Guest": GUEST});
async function post(path, body) {
  try { const r = await fetch(API + path, {method: "POST", headers: hdr(), body: JSON.stringify(body), keepalive: true}); const j = await r.json().catch(() => ({})); j._st = r.status; return j; }
  catch (e) { return null; }
}

// ── звук: анализатор уровня (подсветка говорящего) ──────────────────────────
function ctx() {
  if (!S.ctx) { try { S.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (S.ctx && S.ctx.state === "suspended") S.ctx.resume().catch(() => {});
  return S.ctx;
}
function meter(stream) {
  const c = ctx(); if (!c) return null;
  try {
    const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 512; src.connect(an);
    return {an, buf: new Uint8Array(an.fftSize), src, lvl: 0, sp: false, until: 0};
  } catch (e) { return null; }
}
function level(m) {
  if (!m) return 0;
  m.an.getByteTimeDomainData(m.buf); let s = 0;
  for (let i = 0; i < m.buf.length; i++) { const x = (m.buf[i] - 128) / 128; s += x * x; }
  return Math.sqrt(s / m.buf.length);
}
function speaking(m, now) {
  if (!m) return false;
  const l = level(m); m.lvl = l;
  if (l > (m.sp ? SPEAK_OFF : SPEAK_ON)) { m.sp = true; m.until = now + 350; } else if (now > m.until) m.sp = false;
  return m.sp;
}

// ── одно соединение с игроком ───────────────────────────────────────────────
function tuneSdp(sdp) { return String(sdp || "").replace(/(a=fmtp:\d+ [^\r\n]*useinbandfec=1)/g, "$1;usedtx=1;stereo=0;maxaveragebitrate=24000"); }
function sendSig(to, type, gen, data) { return post("sig", {code: S.code, sid: S.sid, to, type, gen, data}); }
function newPeer(sid, seat, offerer, gen) {
  const old = S.peers.get(sid); if (old) closePeer(sid);
  const pc = new RTCPeerConnection({iceServers: S.ice, iceTransportPolicy: RELAY ? "relay" : "all", bundlePolicy: "max-bundle"});
  const p = {sid, seat, pc, gen, offerer, pend: [], audio: null, meter: null, lost: 0, tries: 0, state: "new", t0: Date.now()};
  S.peers.set(sid, p);
  if (S.local) S.local.getAudioTracks().forEach(t => { const sn = pc.addTrack(t, S.local); try { const pr = sn.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}]; pr.encodings[0].maxBitrate = 28000; sn.setParameters(pr).catch(() => {}); } catch (e) {} });
  else pc.addTransceiver("audio", {direction: "recvonly"});
  pc.onicecandidate = e => { if (e.candidate) sendSig(sid, "ice", p.gen, e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); };
  pc.ontrack = e => {
    const st = e.streams[0] || new MediaStream([e.track]);
    if (!p.audio) {
      const a = document.createElement("audio"); a.autoplay = true; a.playsInline = true; a.setAttribute("playsinline", ""); a.style.display = "none";
      a.muted = muted.has(p.seat); document.body.append(a); p.audio = a;
    }
    p.audio.srcObject = st; const pl = p.audio.play(); if (pl && pl.catch) pl.catch(() => unlockOnTap());
    if (p.meter) { try { p.meter.src.disconnect(); } catch (x) {} }
    p.meter = meter(st);
  };
  pc.onconnectionstatechange = () => {
    p.state = pc.connectionState;
    if (pc.connectionState === "connected") { p.lost = 0; p.tries = 0; }
    if (pc.connectionState === "failed") retry(p);
    if (pc.connectionState === "disconnected") setTimeout(() => { if (S.peers.get(sid) === p && pc.connectionState === "disconnected") retry(p); }, 8000);
    renderMenu();
  };
  return p;
}
function closePeer(sid) {
  const p = S.peers.get(sid); if (!p) return;
  S.peers.delete(sid);
  try { p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) {}
  if (p.meter) { try { p.meter.src.disconnect(); } catch (e) {} }
  if (p.audio) { try { p.audio.pause(); p.audio.srcObject = null; p.audio.remove(); } catch (e) {} }
}
async function offer(p) {
  try {
    const o = await p.pc.createOffer(); o.sdp = tuneSdp(o.sdp);
    await p.pc.setLocalDescription(o);
    await sendSig(p.sid, "offer", p.gen, {type: "offer", sdp: o.sdp});
  } catch (e) { console.warn("vc offer", e); }
}
function retry(p) {
  if (!S.on || S.peers.get(p.sid) !== p) return;
  if (p.offerer && p.tries < 3) { p.tries++; const n = newPeer(p.sid, p.seat, true, p.gen + 1); n.tries = p.tries; setTimeout(() => S.on && S.peers.get(p.sid) === n && offer(n), 600); }
  else if (!p.offerer) { closePeer(p.sid); }                        // ждём новое предложение от того, кто звал
}
async function onSig(m) {
  if (!S.on) return;
  let p = S.peers.get(m.from);
  if (m.type === "offer") {
    if (!p || p.gen < m.gen || p.pc.signalingState === "closed") p = newPeer(m.from, m.seat, false, m.gen);
    try {
      await p.pc.setRemoteDescription(m.data);
      const a = await p.pc.createAnswer(); a.sdp = tuneSdp(a.sdp);
      await p.pc.setLocalDescription(a);
      await sendSig(m.from, "answer", p.gen, {type: "answer", sdp: a.sdp});
      for (const c of p.pend.splice(0)) p.pc.addIceCandidate(c).catch(() => {});
    } catch (e) { console.warn("vc answer", e); }
  } else if (m.type === "answer") {
    if (!p || p.gen !== m.gen) return;
    try { await p.pc.setRemoteDescription(m.data); for (const c of p.pend.splice(0)) p.pc.addIceCandidate(c).catch(() => {}); } catch (e) { console.warn("vc setanswer", e); }
  } else if (m.type === "ice") {
    if (!p || p.gen !== m.gen) return;
    if (p.pc.remoteDescription) p.pc.addIceCandidate(m.data).catch(() => {}); else p.pend.push(m.data);
  }
}

// ── вход и выход ────────────────────────────────────────────────────────────
function micError(e) {
  const n = e && e.name;
  if (n === "NotAllowedError" || n === "SecurityError") return "Микрофон запрещён. Разреши его для Telegram в настройках телефона, потом снова нажми «Голос». Пока ты слушаешь без микрофона.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "Микрофон не найден. Ты слушаешь без микрофона.";
  if (n === "NotReadableError") return "Микрофон занят другим приложением. Ты слушаешь без микрофона.";
  return "Не получилось включить микрофон. Ты слушаешь без микрофона.";
}
async function join() {
  if (S.on || S.busy) return;
  const r = roomNow(); if (!r) return;
  if (!window.RTCPeerConnection) return say("Эта версия приложения не поддерживает голос. Обнови Telegram.");
  S.busy = true; btn();
  ctx();                                                                // создаём аудио-контекст по нажатию (нужно для iOS)
  let local = null, note = "";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) note = "В этой версии Telegram нет доступа к микрофону — обнови Telegram или открой стол в браузере. Ты слушаешь без микрофона.";
  else {
    try { local = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1}}); }
    catch (e) { note = micError(e); }
  }
  const code = r.code;
  const j = await post("join", {code, mic: Boolean(local)});
  if (!j || !j.sid) {
    if (local) local.getTracks().forEach(t => t.stop());
    S.busy = false; btn();
    return say(j && j.error ? j.error : "Голос недоступен, нет связи");
  }
  Object.assign(S, {on: true, busy: false, code, sid: j.sid, ice: j.ice || [], local, listen: !local, mic: true, ver: "", members: j.members || [], gen: S.gen + 1});
  if (local) { S.myMeter = meter(local); S.local.getAudioTracks().forEach(t => { t.enabled = true; }); }
  if (note) say(note, 9000);
  for (const m of j.members || []) { const p = newPeer(m.sid, m.seat, true, 1); offer(p); }
  loop(S.gen);
  btn(); renderMenu();
}
async function leave(msg) {
  if (!S.on) return;
  const code = S.code, sid = S.sid;
  S.on = false;
  try { S.abort && S.abort.abort(); } catch (e) {}
  for (const sd of [...S.peers.keys()]) closePeer(sd);
  if (S.local) S.local.getTracks().forEach(t => t.stop());
  if (S.myMeter) { try { S.myMeter.src.disconnect(); } catch (e) {} }
  Object.assign(S, {local: null, sid: "", code: "", members: [], myMeter: null, listen: false, speakingMe: false});
  post("leave", {code, sid});
  if (msg) say(msg);
  btn(); closeMenu(); marks();
}
async function loop(gen) {
  let fails = 0;
  while (S.on && S.gen === gen) {
    S.abort = new AbortController();
    let j = null;
    try {
      const r = await fetch(API + "poll?code=" + encodeURIComponent(S.code) + "&sid=" + encodeURIComponent(S.sid) + "&v=" + encodeURIComponent(S.ver), {headers: hdr(), signal: S.abort.signal});
      if (r.status === 410 || r.status === 403) return leave(r.status === 403 ? "Голос закрыт: ты больше не за этим столом" : "Голос отключился, нажми «Голос» ещё раз");
      j = await r.json();
    } catch (e) { if (!S.on || S.gen !== gen) return; }
    if (!j || j.error) { if (++fails > 6) return leave("Нет связи с голосом"); await new Promise(ok => setTimeout(ok, 1500)); continue; }
    fails = 0; S.ver = j.v || "";
    S.members = j.members || [];
    for (const sd of [...S.peers.keys()]) if (!S.members.some(m => m.sid === sd)) closePeer(sd);   // игрок вышел из голоса
    for (const m of j.msgs || []) await onSig(m);
    renderMenu();
  }
}
function setMic(on) {
  if (!S.local) return;
  S.mic = on; S.local.getAudioTracks().forEach(t => { t.enabled = on; });
  post("state", {code: S.code, sid: S.sid, mic: on}); btn(); renderMenu();
}

// ── кнопка и меню ───────────────────────────────────────────────────────────
function mount() {
  const bar = $("bar"); if (!bar) return null;
  let box = $("vcBox");
  if (!box) {
    box = el("span"); box.id = "vcBox";
    const b = el("button"); b.id = "vcBtn"; b.type = "button"; b.onclick = () => (S.on ? toggleMenu() : join());
    const m = el("button"); m.id = "vcMic"; m.type = "button"; m.hidden = true; m.onclick = () => S.listen ? (leave().then(join)) : setMic(!S.mic);
    box.append(b, m);
    const host = $("radioHost");
    host && host.parentNode === bar ? bar.insertBefore(box, host) : bar.append(box);
  }
  return box;
}
function btn() {
  const box = mount(); if (!box) return;
  const r = roomNow();
  box.hidden = !r && !S.on;
  const b = $("vcBtn"), m = $("vcMic");
  b.textContent = S.busy ? "🎙 …" : S.on ? "🎙 В голосе" : "🎙 Голос";
  b.title = S.on ? "Участники голоса, выход" : "Войти в голосовой чат стола";
  b.className = S.on ? "vcon" : "";
  m.hidden = !S.on;
  m.textContent = S.listen ? "🎤 включить" : S.mic ? "🎤" : "🔇";
  m.title = S.listen ? "Войти с микрофоном" : S.mic ? "Выключить микрофон" : "Включить микрофон";
  m.className = S.listen ? "" : S.mic ? "vcon" : "vcoff";
}
function closeMenu() { const m = $("vcMenu"); if (m) m.remove(); }
function toggleMenu() { if ($("vcMenu")) closeMenu(); else { renderMenu(true); } }
function nameOf(seat) { const r = roomNow(); const s = r && r.seats && r.seats[seat]; return (s && s.name) || "Игрок " + (seat + 1); }
function renderMenu(open) {
  let m = $("vcMenu");
  if (!m && !open) return;
  if (!S.on) return closeMenu();
  if (!m) {
    m = el("div"); m.id = "vcMenu"; document.body.append(m);
    const bb = $("vcBtn").getBoundingClientRect(); m.style.left = Math.max(6, Math.min(bb.left, innerWidth - 240)) + "px"; m.style.top = (bb.bottom + 6) + "px";
    setTimeout(() => document.addEventListener("pointerdown", function h(e) { if (!$("vcMenu")) return document.removeEventListener("pointerdown", h); if (!m.contains(e.target) && e.target.id !== "vcBtn") { closeMenu(); document.removeEventListener("pointerdown", h); } }), 0);
  }
  m.replaceChildren(el("h4", "", "Голос стола"));
  const row = (seat, me, mic, sid) => {
    const r = el("div", "vcr"); r.dataset.seat2 = seat;
    r.append(el("span", "dot"), el("b", "", nameOf(seat) + (me ? " (ты)" : "")), el("i", "", mic ? "" : "без микрофона"));
    if (!me) {
      const k = el("button", "", muted.has(seat) ? "🔇 заглушен" : "🔊"); k.title = "Заглушить у себя";
      k.onclick = () => { if (muted.has(seat)) muted.delete(seat); else muted.add(seat); const p = S.peers.get(sid); if (p && p.audio) p.audio.muted = muted.has(seat); renderMenu(); };
      r.append(k);
    }
    return r;
  };
  S.members.forEach(mb => m.append(row(mb.seat, mb.sid === S.sid, mb.mic, mb.sid)));
  if (S.members.length < 2) m.append(el("p", "", "Пока никого больше нет в голосе"));
  const act = el("div", "vcrow");
  const lv = el("button", "", "Выйти из голоса"); lv.onclick = () => leave();
  act.append(lv); m.append(act);
}

// ── метки на местах: значок «в голосе» и подсветка говорящего ──────────────
function marks() {
  const inV = new Map();                                                // место -> {mic, sp}
  const now = performance.now();
  if (S.on) {
    for (const mb of S.members) {
      const mine = mb.sid === S.sid, p = S.peers.get(mb.sid);
      const sp = mine ? (S.mic && !S.listen && speaking(S.myMeter, now)) : Boolean(p && p.meter && !muted.has(mb.seat) && speaking(p.meter, now));
      inV.set(mb.seat, {mic: mb.mic && (mine ? S.mic : true), sp});
    }
  }
  document.querySelectorAll("[data-seat]").forEach(d => {
    const seat = Number(d.dataset.seat), v = inV.get(seat);
    d.classList.toggle("vc-in", Boolean(v)); d.classList.toggle("vc-sp", Boolean(v && v.sp));
    let b = d.querySelector(":scope > .vcb");
    if (!v) { if (b) b.remove(); return; }
    if (!b) { b = el("span", "vcb"); d.append(b); }
    const t = v.mic ? "🎙" : "🔇"; if (b.textContent !== t) b.textContent = t;
    b.classList.toggle("off", !v.mic);
  });
}

// ── сторож: ушёл со стола / сменил стол — закрываем голос ────────────────────
let lastCode = "";
setInterval(() => {
  const r = roomNow();
  if (S.on && (!r || r.code !== S.code)) leave();
  if ((r ? r.code : "") !== lastCode) { lastCode = r ? r.code : ""; btn(); }
  else if (!$("vcBox") || $("vcBox").hidden === Boolean(r || S.on)) btn();
  marks();
}, 150);
addEventListener("pagehide", () => { if (S.on) leave(); });
function unlockOnTap() {
  const h = () => { document.removeEventListener("pointerdown", h, true); ctx(); S.peers.forEach(p => p.audio && p.audio.play().catch(() => {})); };
  document.addEventListener("pointerdown", h, true);
}

// для проверки роботом
window.__vc = {state: S, join, leave, setMic, muted,
  async stats() {
    const out = [];
    for (const p of S.peers.values()) {
      const st = await p.pc.getStats(); let rx = 0, lvl = 0, cand = "";
      st.forEach(x => { if (x.type === "inbound-rtp" && x.kind === "audio") { rx += x.bytesReceived || 0; lvl = Math.max(lvl, x.audioLevel || 0); } if (x.type === "candidate-pair" && x.state === "succeeded" && x.nominated) { const lc = st.get(x.localCandidateId); cand = lc ? lc.candidateType : ""; } });
      out.push({sid: p.sid, seat: p.seat, state: p.pc.connectionState, rx, lvl, cand, muted: p.audio ? p.audio.muted : null});
    }
    return out;
  }};
