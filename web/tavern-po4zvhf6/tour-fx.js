/* Важные моменты покерного турнира прямо в мини-приложении (23.12.2026).
   Финальный стол и «вы в призах» — плашка сверху без нажатия (pointer-events:none, панель действий не трогаем).
   Вылет, победа и итоги — полный экран: только когда игрок уже не играет.
   Вход: TourFx.emit(type, data) или window.dispatchEvent(new CustomEvent("cc:tour", {detail: {type, ...data}})).
   Обычный скрипт без зависимостей: подключается на странице стола, в лобби турнира и в зале. */
(() => {
if (window.TourFx) return;
const SRC = (document.currentScript && document.currentScript.src) || new URL("/play/tavern-po4zvhf6/tour-fx.js", location.origin).href;
const BASE = SRC.replace(/[^/]*$/, ""), VER = (SRC.match(/\?v=([\w.-]+)/) || [, "1"])[1];
const img = (n) => BASE + "img/tour/" + n + ".webp?v=" + VER;

// ── языки (как в зале: ru + web/i18n) ──────────────────────────────────────
const K = "finalT finalS itmT itmS outT outPrizeT place beat prizeL noPrize watch lobby winT winS resT close you paid later prizes soon all".split(" ");
const L = {
ru: "Поздравляем, ты за финальным столом|Игроков: {n}|Ты в призах!|Минимум {a} CROWN уже твои|Турнир для тебя окончен|Поздравляем с призом!|{n} место|Игроков позади: {n}|Твой приз|В этот раз без приза. Увидимся за столом!|Досмотреть финал|В лобби|Победа!|Турнир за тобой|Итоги турнира|Закрыть|ты|Приз уже на твоём балансе|Приз придёт на баланс после окончания турнира|Призы|Точное место появится чуть позже|Все места",
en: "Congratulations, you're at the final table|Players: {n}|You're in the money!|At least {a} CROWN is already yours|You're out of the tournament|Congratulations on your prize!|Place {n}|Players you outlasted: {n}|Your prize|No prize this time. See you at the table!|Watch the final|To the lobby|Victory!|You won the tournament|Tournament results|Close|you|The prize is already on your balance|The prize reaches your balance when the tournament ends|Prizes|Your exact place will appear a bit later|All places",
uk: "Вітаємо, ти за фінальним столом|Гравців: {n}|Ти в призах!|Щонайменше {a} CROWN вже твої|Турнір для тебе завершено|Вітаємо з призом!|{n} місце|Гравців позаду: {n}|Твій приз|Цього разу без призу. Побачимось за столом!|Додивитися фінал|До лобі|Перемога!|Турнір за тобою|Підсумки турніру|Закрити|ти|Приз уже на твоєму балансі|Приз надійде на баланс після завершення турніру|Призи|Точне місце зʼявиться трохи пізніше|Усі місця",
de: "Glückwunsch, du bist am Finaltisch|Spieler: {n}|Du bist im Geld!|Mindestens {a} CROWN gehören schon dir|Du bist aus dem Turnier|Glückwunsch zum Preis!|Platz {n}|Spieler, die du hinter dir gelassen hast: {n}|Dein Preis|Diesmal ohne Preis. Bis zum nächsten Mal am Tisch!|Finale ansehen|Zur Lobby|Sieg!|Du hast das Turnier gewonnen|Turnierergebnis|Schließen|du|Der Preis ist schon auf deinem Guthaben|Der Preis wird nach Turnierende gutgeschrieben|Preise|Deine genaue Platzierung folgt in Kürze|Alle Plätze",
es: "¡Enhorabuena, estás en la mesa final!|Jugadores: {n}|¡Estás en premios!|Al menos {a} CROWN ya son tuyos|Has quedado fuera del torneo|¡Enhorabuena por tu premio!|Puesto {n}|Jugadores que has superado: {n}|Tu premio|Esta vez sin premio. ¡Nos vemos en la mesa!|Ver la final|Al lobby|¡Victoria!|Has ganado el torneo|Resultados del torneo|Cerrar|tú|El premio ya está en tu saldo|El premio llegará a tu saldo cuando termine el torneo|Premios|Tu puesto exacto aparecerá un poco más tarde|Clasificación completa",
pt: "Parabéns, você está na mesa final|Jogadores: {n}|Você está na premiação!|Pelo menos {a} CROWN já são seus|Você saiu do torneio|Parabéns pelo prêmio!|{n}º lugar|Jogadores que você superou: {n}|Seu prêmio|Desta vez sem prêmio. Até a próxima mesa!|Ver a final|Ao lobby|Vitória!|Você venceu o torneio|Resultado do torneio|Fechar|você|O prêmio já está no seu saldo|O prêmio entra no saldo quando o torneio terminar|Prêmios|Sua colocação exata aparecerá em breve|Todas as colocações",
tr: "Tebrikler, final masasındasın|Oyuncu: {n}|Ödül sırasındasın!|En az {a} CROWN şimdiden senin|Turnuvadan elendin|Ödülün için tebrikler!|{n}. sıra|Geride bıraktığın oyuncu: {n}|Ödülün|Bu sefer ödül yok. Masada görüşürüz!|Finali izle|Lobiye|Zafer!|Turnuvayı kazandın|Turnuva sonuçları|Kapat|sen|Ödül bakiyene eklendi|Ödül turnuva bitince bakiyene gelecek|Ödüller|Kesin sıran birazdan belli olacak|Tüm sıralama",
ar: "تهانينا، أنت على الطاولة النهائية|اللاعبون: {n}|أنت ضمن الفائزين بالجوائز!|{a} CROWN على الأقل صارت لك|خرجت من البطولة|تهانينا على جائزتك!|المركز {n}|عدد من تفوّقت عليهم: {n}|جائزتك|بلا جائزة هذه المرة. نراك على الطاولة!|شاهد النهائي|إلى الردهة|فوز!|فزت بالبطولة|نتائج البطولة|إغلاق|أنت|الجائزة في رصيدك الآن|تصل الجائزة إلى رصيدك بعد انتهاء البطولة|الجوائز|سيظهر مركزك النهائي بعد قليل|كل المراكز",
hi: "बधाई हो, आप फ़ाइनल टेबल पर हैं|खिलाड़ी: {n}|आप इनाम में हैं!|कम से कम {a} CROWN अब आपके हैं|आप टूर्नामेंट से बाहर हैं|इनाम की बधाई!|स्थान {n}|आपने {n} खिलाड़ियों को पीछे छोड़ा|आपका इनाम|इस बार इनाम नहीं। टेबल पर फिर मिलेंगे!|फ़ाइनल देखें|लॉबी में|जीत!|आपने टूर्नामेंट जीत लिया|टूर्नामेंट के नतीजे|बंद करें|आप|इनाम आपके बैलेंस में आ चुका है|टूर्नामेंट खत्म होने पर इनाम बैलेंस में आएगा|इनाम|आपका सही स्थान थोड़ी देर में दिखेगा|सभी स्थान",
id: "Selamat, kamu di meja final|Pemain: {n}|Kamu masuk zona hadiah!|Minimal {a} CROWN sudah milikmu|Kamu tersingkir dari turnamen|Selamat atas hadiahmu!|Peringkat {n}|Pemain yang kamu lewati: {n}|Hadiahmu|Kali ini tanpa hadiah. Sampai jumpa di meja!|Tonton final|Ke lobi|Menang!|Kamu memenangkan turnamen|Hasil turnamen|Tutup|kamu|Hadiah sudah masuk saldomu|Hadiah masuk saldo setelah turnamen selesai|Hadiah|Peringkat pastimu akan muncul sebentar lagi|Semua peringkat",
ja: "おめでとうございます、ファイナルテーブル進出です|参加者:{n}人|入賞圏に入りました!|最低でも{a} CROWNを獲得|トーナメント敗退|入賞おめでとうございます!|{n}位|あなたより下位の人数:{n}|あなたの賞金|今回は賞金なし。また卓でお会いしましょう!|決勝を観戦|ロビーへ|優勝!|トーナメントを制しました|大会結果|閉じる|あなた|賞金は残高に反映済みです|賞金は大会終了後に残高へ入ります|賞金|正確な順位はまもなく表示されます|全順位",
ko: "축하합니다, 파이널 테이블입니다|참가자: {n}명|상금권에 들었어요!|최소 {a} CROWN 확보|토너먼트에서 탈락했습니다|상금을 축하합니다!|{n}위|당신이 앞선 참가자: {n}명|내 상금|이번에는 상금이 없어요. 테이블에서 또 만나요!|결승 관전|로비로|우승!|토너먼트에서 우승했습니다|대회 결과|닫기|나|상금이 잔액에 들어왔습니다|상금은 대회가 끝나면 잔액에 들어옵니다|상금|정확한 순위는 잠시 후 표시됩니다|전체 순위",
vi: "Chúc mừng, bạn đã vào bàn chung kết|Người chơi: {n}|Bạn đã vào giải thưởng!|Ít nhất {a} CROWN đã là của bạn|Bạn đã bị loại khỏi giải|Chúc mừng phần thưởng của bạn!|Hạng {n}|Số người bạn đã vượt qua: {n}|Phần thưởng của bạn|Lần này chưa có thưởng. Hẹn gặp lại ở bàn!|Xem chung kết|Về sảnh|Chiến thắng!|Bạn đã vô địch giải đấu|Kết quả giải đấu|Đóng|bạn|Thưởng đã vào số dư của bạn|Thưởng sẽ vào số dư khi giải kết thúc|Giải thưởng|Thứ hạng chính xác sẽ hiện sau ít phút|Tất cả thứ hạng",
zh: "恭喜,你已进入决赛桌|玩家:{n}|你已进入奖励圈!|至少 {a} CROWN 已归你|你已被淘汰|恭喜获奖!|第 {n} 名|你超过的玩家:{n}|你的奖金|这次没有奖金,下次牌桌见!|观看决赛|返回大厅|胜利!|你赢得了比赛|比赛结果|关闭|你|奖金已到账|比赛结束后奖金到账|奖金|最终名次稍后显示|全部名次",
};
const tg = () => window.Telegram && window.Telegram.WebApp;
const lang = () => { const t = tg(); const l = ((t && t.initDataUnsafe && t.initDataUnsafe.user && t.initDataUnsafe.user.language_code) || navigator.language || "ru").slice(0, 2); return L[l] ? l : "en"; };
const T = (k, v) => { let s = L[lang()].split("|")[K.indexOf(k)] || k; if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]); return s; };
const fmt = (n) => Number(n || 0).toLocaleString(lang() === "ru" ? "ru-RU" : lang(), {maximumFractionDigits: 2});
const money = (n) => fmt(n) + " CROWN";

// ── память «уже показано» и незакрытый экран (переживают перезагрузку) ─────
const SEEN = "cc_tfx_seen", OPEN = "cc_tfx_open";
const seenList = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "[]"); } catch (e) { return []; } };
const seen = (k) => seenList().includes(k);
const mark = (k) => { try { const a = seenList().filter((x) => x !== k); a.push(k); localStorage.setItem(SEEN, JSON.stringify(a.slice(-60))); } catch (e) {} };
const keyOf = (type, d) => d.key || [d.run || "t", type].join(":");
const setOpen = (v) => { try { v ? sessionStorage.setItem(OPEN, JSON.stringify(v)) : sessionStorage.removeItem(OPEN); } catch (e) {} };

// ── звук и вибрация: молчим, если в игре выключен звук ─────────────────────
const soundOn = () => { try { return JSON.parse(localStorage.getItem("cc_p2_set") || "{}").snd !== false; } catch (e) { return true; } };
function chime(vol) {
  if (!soundOn() || document.hidden) return;
  try { const a = new Audio(new URL("p2/snd/win.mp3", BASE).href); a.volume = vol; const p = a.play(); if (p) p.catch(() => {}); } catch (e) {}
}
function buzz(kind) { try { const t = tg(); if (t && t.isVersionAtLeast("6.1")) t.HapticFeedback.notificationOccurred(kind); } catch (e) {} }

// ── разметка ───────────────────────────────────────────────────────────────
function css() {
  if (document.getElementById("tfx-css")) return;
  const l = document.createElement("link"); l.id = "tfx-css"; l.rel = "stylesheet"; l.href = BASE + "tour-fx.css?v=" + VER; document.head.appendChild(l);
}
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const pic = (name, cls) => { const i = el("img", cls); i.src = img(name); i.alt = ""; i.decoding = "async"; return i; };
function medal(place, cls) {                                   // эмблема 1–3 места: картинка + число вёрсткой
  const m = el("span", "tfx-medal " + (cls || "") + " p" + place);
  m.append(pic("p" + place), el("b", null, String(place)));
  return m;
}
function coins(box, n) {
  const c = el("div", "tfx-coins"); c.setAttribute("aria-hidden", "true");
  for (let i = 0; i < n; i++) { const s = el("i"); s.style.cssText = `--x:${(i * 61 + 7) % 100}%;--d:${(i % 9) * .31}s;--t:${2.4 + (i % 5) * .35}s;--s:${9 + (i % 4) * 3}px`; c.append(s); }
  box.append(c);
}
// три призёра: [{place, name, amt, me}]; порядок на пьедестале 2-1-3
function podium(list) {
  css();
  const top = (list || []).filter((p) => p.place >= 1 && p.place <= 3);
  const box = el("div", "tfx-podium n" + top.length);
  [2, 1, 3].forEach((pl) => {
    const p = top.find((x) => x.place === pl); if (!p) return;
    const c = el("div", "tfx-pod p" + pl + (p.me ? " me" : ""));
    const nm = el("span", "tfx-nm", p.name || "—"); nm.dir = "auto";
    c.append(medal(pl), nm);
    if (p.me) c.append(el("span", "tfx-you", T("you")));
    const a = el("span", "tfx-amt"); a.append(el("b", null, fmt(p.amt)), el("small", null, "CROWN")); c.append(a);
    box.append(c);
  });
  return box;
}

// ── плашка сверху ──────────────────────────────────────────────────────────
const queue = []; let bannerOn = false;
function banner(type, d) {
  queue.push([type, d]);
  nextBanner();
}
function nextBanner() {
  if (bannerOn || !queue.length) return;
  if (document.querySelector(".tfx-full")) { queue.length = 0; return; }   // уже не играет — плашки не нужны
  const [type, d] = queue.shift();
  bannerOn = true; css();
  const b = el("div", "tfx-banner tfx-b-" + type); b.setAttribute("role", "status"); if (lang() === "ar") b.dir = "rtl";
  const txt = el("div", "tfx-btxt");
  if (type === "final") {
    b.append(pic("final", "tfx-bimg"));
    txt.append(el("strong", null, T("finalT")));
    const pr = (d.prizes || []).filter((p) => p.amt > 0).slice(0, 3);
    txt.append(el("span", null, T("finalS", {n: d.players}) + (pr.length ? " · " + T("prizes") + ", CROWN:" : "")));
    if (pr.length) {
      const row = el("span", "tfx-bprz");
      pr.forEach((p) => { const i = el("em", "p" + p.place); i.append(el("u", null, String(p.place)), document.createTextNode(fmt(p.amt))); row.append(i); });
      txt.append(row);
    }
  } else {
    b.append(pic("cup", "tfx-bimg"));
    txt.append(el("strong", null, T("itmT")));
    if (d.amt > 0) txt.append(el("span", null, T("itmS", {a: fmt(d.amt)})));
  }
  b.append(txt);
  document.body.appendChild(b);
  buzz("success"); chime(.35);
  setTimeout(() => b.classList.add("out"), 3600);
  setTimeout(() => { b.remove(); bannerOn = false; nextBanner(); }, 4000);
}

// ── полный экран ───────────────────────────────────────────────────────────
let cur = null, curKey = "";
const waiting = [];                                            // ответы стола, придержанные, пока открыт экран
function shut() { if (cur) cur.remove(); cur = null; curKey = ""; setOpen(null); document.documentElement.classList.remove("tfx-lock"); waiting.splice(0).forEach((r) => r()); }
function button(label, cls, fn) { const b = el("button", "tfx-btn " + cls, label); b.type = "button"; b.disabled = true; b.onclick = fn; return b; }
function full(type, d, k) {
  css();
  if (cur) cur.remove();
  queue.length = 0; document.querySelectorAll(".tfx-banner").forEach((x) => x.remove()); bannerOn = false;
  curKey = k; setOpen({type, d, k}); document.documentElement.classList.add("tfx-lock");
  const win = type === "winner", out = type === "place", prize = out && d.amt > 0;
  const s = el("section", "tfx-full tfx-" + type + (out && !prize ? " calm" : "")); s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); if (lang() === "ar") s.dir = "rtl";
  s.style.setProperty("--tfx-bg", `url("${img(innerWidth > innerHeight ? "exit-wide" : "exit")}")`);
  const card = el("div", "tfx-card");
  const art = el("div", "tfx-art"), body = el("div", "tfx-body");
  if (win) {
    art.append(el("i", "tfx-rays"), pic("cup", "tfx-hero"));
    body.append(el("h2", null, T("winT")), el("p", "tfx-sub", T("winS")));
    if (d.amt > 0) body.append(prizeBox(d));
    if (d.total > 1) body.append(el("p", "tfx-note", T("beat", {n: d.total - 1})));
    if (d.prizes && d.prizes.length > 1) body.append(podium(d.prizes));
    coins(s, 36);
  } else if (out) {
    if (d.place >= 1 && d.place <= 3) { art.append(el("i", "tfx-rays"), medal(d.place, "tfx-hero")); }
    else if (prize) art.append(pic("cup", "tfx-hero"));
    if (d.place) body.append(el("p", "tfx-kicker", prize ? T("outPrizeT") : T("outT")), el("h2", null, T("place", {n: d.place})));
    else body.append(el("h2", null, T("outT")), el("p", "tfx-note", T("soon")));
    if (prize) body.append(prizeBox(d));
    if (d.place && d.total > d.place) body.append(el("p", "tfx-note", T("beat", {n: d.total - d.place})));
    if (!prize && d.place) body.append(el("p", "tfx-note", T("noPrize")));
    if (d.over && d.prizes && d.prizes.length) body.append(el("p", "tfx-kicker", T("resT")), podium(d.prizes));
    if (prize) coins(s, 18);
  } else {                                                      // итоги турнира
    art.append(pic("cup", "tfx-hero"));
    body.append(el("h2", null, T("resT")), podium(d.prizes));
    coins(s, 14);
  }
  const acts = el("div", "tfx-acts");
  if (out) {
    if (!d.over && d.onWatch) acts.append(button(T("watch"), "gold", () => go(d.onWatch)));
    acts.append(button(T("lobby"), d.over || !d.onWatch ? "gold" : "plain", () => go(d.onLobby)));
  } else {
    acts.append(button(T("lobby"), "gold", () => go(d.onLobby)), button(T("close"), "plain", shut));
  }
  body.append(acts);
  card.append(art, body); s.append(card);
  if (!art.firstChild) art.remove();
  document.body.appendChild(s); cur = s;
  setTimeout(() => s.querySelectorAll(".tfx-btn").forEach((b) => (b.disabled = false)), 700);   // защита от случайного нажатия: палец мог идти на кнопку хода
  if (win || prize || type === "results") { buzz("success"); chime(win ? .6 : .4); }
}
function prizeBox(d) {
  const p = el("div", "tfx-prize");
  p.append(el("small", null, T("prizeL")), el("b", null, money(d.amt)));
  // призы турнира 23.12.2026 ушли сразу на кошельки игроков, а не остались на балансе
  if (d.paid === true && !String(d.run).includes("2026-12-23")) p.append(el("em", null, T("paid")));
  else if (d.paid === true) return p;
  else if (d.paid === false) p.append(el("em", null, T("later")));
  return p;
}
// действия кнопок описаны строкой (переживают перезагрузку): адрес или пусто
function go(u) { if (typeof u !== "string" || !u || u === "close") return shut(); setOpen(null); location.href = u; }
addEventListener("pageshow", (e) => { if (e.persisted) shut(); });

// ── вход ───────────────────────────────────────────────────────────────────
const RANK = {place: 3, winner: 3, results: 1};
function emit(type, d = {}) {
  if (!d) return false;
  const k = keyOf(type, d);
  if (type === "final" || type === "itm") {
    if (seen(k)) return false;
    mark(k); banner(type, d); return true;
  }
  if (type === "prize") {                                       // сумма пришла позже экрана вылета — дописываем
    if (cur && cur.classList.contains("tfx-place") && d.place) {
      const o = JSON.parse(sessionStorage.getItem(OPEN) || "null");
      if (o && o.d.place === d.place && d.amt > 0 && !(o.d.amt === d.amt && o.d.paid === d.paid)) full("place", {...o.d, amt: d.amt, paid: d.paid}, o.k);
      return true;
    }
    return false;
  }
  if (!RANK[type] || seen(k)) return false;
  if (type === "results" && cur) return false;                  // свой вылет или победа важнее общих итогов — итоги покажем после
  mark(k); full(type, d, k); return true;
}
addEventListener("cc:tour", (e) => { const d = e.detail; if (d && d.type) emit(d.type, d); });
function restore() {
  try { const o = JSON.parse(sessionStorage.getItem(OPEN) || "null"); if (o && o.d) full(o.type, o.d, o.k); } catch (e) {}
}

// ── события сервера (docs/tour-events.md): tour в ответах стола и /api/sat/ в зале и лобби ──
const nativeFetch = window.fetch.bind(window);      // fetch до нас (на столе — с автопересадкой mtt-follow)
const FOLLOW = "cc_tfx_follow";
const follows = () => { try { return JSON.parse(localStorage.getItem(FOLLOW) || "[]"); } catch (e) { return []; } };
const follow = (k) => { try { const a = follows(); if (a.includes(k)) return; a.push(k); localStorage.setItem(FOLLOW, JSON.stringify(a.slice(-6))); } catch (e) {} };
function forget(run) {                                         // у теста id один на все запуски: новый запуск — всё показываем заново
  try {
    localStorage.setItem(SEEN, JSON.stringify(seenList().filter((k) => !k.startsWith(run + ":"))));
    localStorage.setItem(FOLLOW, JSON.stringify(follows().filter((k) => k !== run)));
  } catch (e) {}
}
const isTest = (k) => k === "test" || k === "rt";
const tidOf = (k) => (isTest(k) ? k : k.split(":").pop());
const STAGE = (location.pathname.match(/^\/play\/(stage-[a-z0-9]+)\//) || [])[1];
const lobbyUrl = (k, watch) => new URL("mtt.html?tid=" + tidOf(k) + (watch ? "&watch=1" : ""), STAGE ? new URL("/play/" + STAGE + "/tavern/", location.origin) : BASE).href + location.hash;
const hallUrl = () => (STAGE ? "/play/" + STAGE + "/hall/" : "/play/hall-k7r2xq9m/") + "?sat=1" + location.hash;
const isTable = () => Boolean(document.getElementById("p2"));
async function satView() {
  try {
    let guest = ""; try { guest = localStorage.getItem("cc_guest") || ""; } catch (e) {}
    const t = tg();
    const r = await nativeFetch("/api/sat/", {headers: {"X-Tg-Init": (t && t.initData) || "", "X-Guest": guest, "X-Lang": lang()}});
    return await r.json();
  } catch (e) { return null; }
}
function tiersOf(v) {
  const a = [];
  if (!v || !v.ev) return a;
  (v.tiers || []).forEach((t) => a.push([v.ev.id + ":" + t.fee, t]));
  if (v.last && v.now - Date.parse(v.last.id) < 3 * 864e5) v.last.tiers.forEach((t) => a.push([v.last.id + ":" + t.fee, t]));
  if (v.test) a.push(["test", v.test]);
  if (v.rt) a.push(["rt", v.rt]);
  return a;
}
const tierOfKey = (v, key) => (tiersOf(v).find((x) => x[0] === key) || [])[1];
const planAmt = (plan, place) => (((plan || []).find((p) => p.place === place) || {}).amt || 0);
const busy = new Set();                                        // один и тот же момент не обрабатываем дважды, пока ждём сервер
async function state(s, ctx = {}) {
  if (!s || !s.key) return;
  const k = s.key, done = s.status === "done", test = isTest(k);
  if (test && !done && s.place == null && !s.final && !s.itm) forget(k);
  follow(k);
  if (!done && s.place == null) {                              // ещё играю: только короткие плашки
    if (ctx.runout) return;                                    // идёт вскрытие или виден итог раздачи — не отвлекаем, придёт со следующим ответом
    const needF = s.final && !seen(k + ":final"), needI = s.itm && !seen(k + ":itm");
    if ((!needF && !needI) || busy.has(k)) return;
    busy.add(k);
    try {
      const plan = s.plan || ((tierOfKey(await satView(), k) || {}).plan) || [];
      if (needF) emit("final", {run: k, players: s.left, prizes: plan.slice(0, 3)});
      if (needI) emit("itm", {run: k, amt: planAmt(plan, Math.min(s.left, s.paid))});
    } finally { busy.delete(k); }
    return;
  }
  let pod = s.podium || null;
  if (done && !pod) pod = ((tierOfKey(await satView(), k) || {}).prizes) || (s.winner ? [{place: 1, name: s.winner.name, amt: s.winner.prize, me: s.winner.me}] : []);
  if (s.place == null) {                                       // турнир окончен, а я не в нём — итоги только вне стола
    if (!ctx.table && pod && pod.length) emit("results", {run: k, prizes: pod, onLobby: hallUrl()});
    return;
  }
  if (s.provisional && !done) { emit("place", {run: k, key: k + ":out", place: null, amt: 0, onWatch: lobbyUrl(k, true), onLobby: lobbyUrl(k)}); return; }
  if (done && s.place === 1) {
    if (emit("winner", {run: k, total: s.entries, amt: s.prize, paid: test ? undefined : true, prizes: pod, onLobby: hallUrl()})) mark(k + ":results");
    return;
  }
  const shown = emit("place", {run: k, place: s.place, total: s.entries, amt: s.prize, paid: test ? undefined : done, over: done, prizes: done ? pod : null,
    onWatch: done ? "" : lobbyUrl(k, true), onLobby: done ? hallUrl() : lobbyUrl(k)});
  if (done && shown) mark(k + ":results");
  else if (done && !ctx.table && pod && pod.length) emit("results", {run: k, prizes: pod, onLobby: hallUrl()});   // своё место уже видел — теперь итоги
}
// зал и лобби: тот же набор из вида турнира (/api/sat/)
function fromSat(v) {
  for (const [k, t] of tiersOf(v)) {
    if (isTest(k) && t.status === "reg") { forget(k); continue; }
    if (t.status !== "poker" && t.status !== "done") continue;
    const mine = (a) => (a || []).find((x) => x.me);
    const out = mine(t.out), playing = mine(t.chips);
    if (!out && !playing && !follows().includes(k)) continue;
    const done = t.status === "done", place = out ? out.place : null, late = Boolean(t.mtt && t.mtt.late > 0);
    state({key: k, status: done ? "done" : "run", place, entries: t.n, left: t.left, paid: t.paid, plan: t.plan,
      final: Boolean(playing && t.mtt && t.mtt.tables === 1 && !late), itm: Boolean(playing && t.mtt && !late && t.left <= t.paid),
      prize: place == null ? null : done ? ((mine(t.prizes) || {}).amt || 0) : planAmt(t.plan, place),
      provisional: !done && late, podium: done ? t.prizes : null});
  }
}
// стол: читаем tour из ответов /api/tavern/. Если игрок выбыл, ответ держим, пока открыт экран, — иначе net.js сразу уводит в зал
window.fetch = async function (input) {
  const res = await nativeFetch.apply(null, arguments);
  try {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    if (!url.includes("/api/tavern/")) return res;
    const j = await res.clone().json();
    if (!j || j.moved || !j.tour || !j.tour.key) return res;
    const done = state(j.tour, {table: true, runout: Boolean(j.hand && (j.hand.runout || j.hand.result))});
    if (!res.ok) {
      await Promise.race([done, new Promise((r) => setTimeout(r, 4000))]);
      if (cur) await new Promise((r) => waiting.push(r));
    }
  } catch (e) {}
  return res;
};
// зал и лобби сами следят за турниром, в котором игрок участвовал или за которым смотрит
function watchHall() {
  if (isTable() || document.hidden || !follows().some((k) => !seen(k + ":results") || isTest(k))) return;
  satView().then(fromSat);
}
// «Досмотреть финал»: в лобби сразу открываем наблюдение за столом
function autoWatch() {
  if (!/mtt\.html$/.test(location.pathname) || !new URLSearchParams(location.search).get("watch")) return;
  let n = 0;
  const h = setInterval(() => {
    const b = [...document.querySelectorAll("#mtBody button")].find((x) => /👁/.test(x.textContent));
    if (b) b.click();
    if (b || ++n > 30) clearInterval(h);
  }, 400);
}
if (/mtt\.html$/.test(location.pathname)) satView().then((v) => { if (v) { const a = tiersOf(v).filter((x) => x[1].status === "poker" && tidOf(x[0]) === new URLSearchParams(location.search).get("tid")); a.forEach((x) => follow(x[0])); } });
setInterval(watchHall, 7000);
autoWatch();
window.TourFx = {state, fromSat, emit, podium, medal, close: shut, seen, t: T, fmt, isOpen: () => Boolean(cur), openType: () => (cur ? (cur.className.match(/tfx-(place|winner|results)/) || [])[1] : ""), lang};
if (document.body) restore(); else addEventListener("DOMContentLoaded", restore);
})();
