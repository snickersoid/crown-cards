// Зал и переключение между столами.
import {chess} from "./chess.js?v=t6";
import {checkers} from "./checkers.js?v=t6";
import {durak} from "./durak.js?v=d2";
import {domino} from "./domino.js?v=m5";
import {poker} from "./poker.js?v=c13";
import {poker2} from "./poker2.js?v=1223a";
import {net} from "./net.js?v=c6";
import {psnd} from "./psnd.js?v=1";
import {radio} from "../radio.js?v=r2";   // музыка Радиолы, общая с залом

const $ = id => document.getElementById(id);
const ROOTS = ["lobby", "chess", "durak", "poker", "domino", "p2"];
// новый интерфейс покера (09.12): пока только админам по Telegram ID; ?pk=old — вернуть старый, ?pk=new — принудительно новый (тоже только админам)
// Олег 09.12: по умолчанию и админам старый стол со звуками («Прод»); тумблер «Тест/Прод» в шапке стола — только админам (cc_pk_mode)
const PK_ADMINS = ["<ADMIN_TG_ID>", "<ADMIN_TG_ID>", "446223925"];
const tgId = (() => { try { const w = window.Telegram && window.Telegram.WebApp; return String((w && w.initDataUnsafe && w.initDataUnsafe.user && w.initDataUnsafe.user.id) || ""); } catch (e) { return ""; } })();
const pkMode = (() => { try { return localStorage.getItem("cc_pk_mode"); } catch (e) { return null; } })();
const pkQ = new URLSearchParams(location.search).get("pk");
const isPkAdmin = PK_ADMINS.includes(tgId);
const PK_ME = isPkAdmin;   // Олег 09.12: звуки и тумблер всем троим админам; пока режим не выбран — Олегу «Прод», Алексею и Дрону «Тест», как было
let newPoker = PK_ME && (pkQ === "new" || (pkQ !== "old" && (pkMode ? pkMode === "test" : tgId !== "<ADMIN_TG_ID>")));
if (PK_ME) psnd.allow();
const TABLES = {chess, checkers, durak, poker: newPoker ? poker2 : poker, domino};
const Q = new URLSearchParams(location.search);
const HALL = (location.pathname.match(/^\/play\/(stage-[a-z0-9]+)\//) || [])[1] ? "/play/" + location.pathname.split("/")[2] + "/hall/" : "/play/hall-k7r2xq9m/";
const fromHall = true;                        // старого лобби Таверны больше нет: выход из-за стола всегда в зал со столами
const toHall = () => { location.href = HALL + location.hash; };
if (fromHall) $("lobby").hidden = true;          // не мелькать лобби Таверны, пока садимся за стол
let current = null, live = null;           // live: вид стола от сервера, когда играем с человеком

function show(root){
  ROOTS.forEach(id => $(id).hidden = id !== root);
  $("bar").hidden = root === "lobby";
  net.hall(root === "lobby");                   // в зале отмечаемся, за столом — нет
}
async function sit(game){
  current = game;
  show(game.root || "chess");                  // шахматы и шашки играют на одной доске
  const pvp = Boolean(live);
  $("undo").hidden = Boolean(game.noUndo) || pvp;
  $("level").hidden = pvp || Boolean(game.noLevel);
  $("rival").hidden = !pvp || Boolean(game.noLevel);
  $("restart").textContent = pvp ? "Ещё партию" : "Заново";
  bar(live);
  pkBar(game);
  $("status").textContent = "Расставляю…";
  try { await (pvp ? game.pvp.open(live, net.link) : game.open()); }
  catch (e) { $("status").textContent = "Не загрузилось, вернись в зал и попробуй ещё"; console.error(e); }
}
// за столом человека выход в зал — это сдача, пока партия идёт
function bar(v){
  $("restart").hidden = Boolean(v && v.game === "domino" && !v.over);   // домино с людьми: «Ещё партию» — только после конца игры
  $("back").textContent = !v || v.over || v.waiting ? "В зал" : v.game === "poker" || v.game === "domino" ? "Выйти" : "Сдаться";
}
$("back").onclick = () => {
  if (live) return live.over || live.waiting ? net.leave()
    : live.game === "domino" ? net.ask("Выйти из-за стола? За тебя доиграет бот", net.leave)
    : net.ask(live.game === "poker" ? (live.money === "gold" ? "Выйти из-за стола? Голд, поставленное в раздаче, не вернётся" : "Выйти из-за стола? Твоя раздача будет сброшена")
      : live.stake > 0 ? "Сдаться и выйти в зал? Ставка " + live.stake + " Голд уйдёт сопернику" : "Сдаться и выйти в зал?", net.leave);
  current?.close(); current = null; fromHall ? toHall() : show("lobby");
};
// покер: звук у старого стола и тумблер режима «Тест» (новый стол Алекса) / «Прод» (стол, как у всех) для админов
function pkBar(game){
  const pk = game === TABLES.poker && !(live && live.tour);   // на турнирном столе интерфейс один для всех, тумблер не нужен
  $("pkSnd").hidden = !pk || newPoker || !PK_ME;
  $("pkSnd").textContent = psnd.on ? "🔊" : "🔇";
  $("pkMode").hidden = !pk || !PK_ME;
  $("pkMode").textContent = newPoker ? "Режим: Тест" : "Режим: Прод";
}
$("pkSnd").onclick = () => { $("pkSnd").textContent = psnd.toggle() ? "🔊" : "🔇"; };
// Олег 09.12: стол и раздача те же, меняется только вид — пересаживаем тот же вид от сервера в другой интерфейс без перезагрузки
$("pkMode").onclick = () => {
  if (live && live.game === "poker" && current === TABLES.poker) {
    newPoker = !newPoker;
    try { localStorage.setItem("cc_pk_mode", newPoker ? "test" : "prod"); } catch (e) {}
    current.close();
    TABLES.poker = newPoker ? poker2 : poker;
    window.__tavern.poker = TABLES.poker.debug;
    return sit(TABLES.poker);
  }
  const go = () => {
    try { localStorage.setItem("cc_pk_mode", newPoker ? "prod" : "test"); } catch (e) {}
    const u = new URL(location.href); u.searchParams.delete("pk"); location.replace(u.href);
  };
  if (live && !live.over && !live.waiting) net.ask("Сменить режим покера? Стол откроется заново, текущая раздача будет сброшена", go); else go();
};
$("restart").onclick = () => live ? net.rematch() : current?.restart();
$("undo").onclick = () => current?.undo?.();
$("level").onclick = () => { if (current) $("level").textContent = "Бот: " + current.level(); };
// 09.12 (Олег): фигуру можно тапнуть (тап — фигура, тап — клетка) или взять пальцем/мышью и перетащить.
// Попасть легко: годится и клетка, и сама картинка фигуры (её голова часто стоит на клетке позади).
{
  const board = $("board"), same = (a, b) => Boolean(a && b && a[0] === b[0] && a[1] === b[1]);
  let down = null;
  const pick = (g, e) => {
    const t = g.debug.table, c = t.cellAt(e), s = t.spriteAt(e);
    if (c && (g.mine(c) || g.canGo(c))) return c;
    if (s && (g.mine(s) || g.canGo(s))) return s;
    return c;
  };
  board.addEventListener("pointerdown", e => {
    const g = current; if (!g?.tap) return;
    if (!g.sel) return g.tap(g.debug.table.cellAt(e));
    const c = pick(g, e), again = same(g.sel(), c);
    if (!again) g.tap(c);                             // тап по уже выбранной фигуре решим на отпускании: снять выбор или тащить
    down = {id: e.pointerId, x: e.clientX, y: e.clientY, c, again, drag: false};
    try { board.setPointerCapture(e.pointerId); } catch (x) {}
  });
  board.addEventListener("pointermove", e => {
    const g = current; if (!down || e.pointerId !== down.id || !g?.sel) return;
    if (!down.drag) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 || !same(g.sel(), down.c)) return;
      down.drag = true;
    }
    const t = g.debug.table; t.drag = t.toFrame(e); t.over = t.cellAt(e); g.draw();
  });
  const up = (e, cancel) => {
    const g = current, d = down; if (!d || e.pointerId !== d.id) return;
    down = null; if (!g?.sel) return;
    const t = g.debug.table;
    if (d.drag) {
      t.drag = null; t.over = null;
      const c = cancel ? null : t.cellAt(e);
      if (c && g.canGo(c)) g.tap(c); else g.draw();    // не туда — фигура возвращается на место и остаётся выбранной
    } else if (d.again && !cancel) g.tap(d.c);         // второй тап по выбранной — снять выбор
  };
  board.addEventListener("pointerup", e => up(e, false));
  board.addEventListener("pointercancel", e => up(e, true));
  board.style.touchAction = "none";
}
addEventListener("resize", () => current?.draw());
window.__tavern = {chess: chess.debug, checkers: checkers.debug, durak: durak.debug, domino: domino.debug, poker: (newPoker ? poker2 : poker).debug, net: net.debug};   // для проверки роботом

// 12.12: турнирный стол (view.tour) всем открываем новым интерфейсом — старый рассчитан на 6 мест и без ребая
function pickPoker(v) {
  if (!v || v.game !== "poker") return;
  const next = v.tour || newPoker ? poker2 : poker;
  if (current && current !== next && (current === poker || current === poker2)) current.close();
  TABLES.poker = next;
  window.__tavern.poker = next.debug;
}
// окно подарка «С первым входом» не должно закрывать стол турнира и идущую раздачу
const hideGift = v => { if (v && (v.tour || (v.hand && !v.hand.result))) $("gift").hidden = true; };
net.on.enter = v => { pickPoker(v); live = v; hideGift(v); sit(TABLES[v.game]); };             // сели за стол или за тем же столом началась новая партия
net.on.table = g => TABLES[g];
net.on.bar = v => { live = v; hideGift(v); bar(v); };
net.on.leave = () => { current?.close(); current = null; live = null; fromHall ? toHall() : show("lobby"); };
net.start();
radio.mount($("radioHost"));   // переключатель Радиолы в шапке стола

// Вход из зала со столами (/play/hall-…/): ?sit=игра — сразу за стол с ботом, ?online=игра — окно игры с человеком.
// Выход из-за стола в этом случае ведёт обратно в зал, а не в лобби Таверны.
if (!Q.get("room") && !Q.get("sit") && !Q.get("online")) toHall();   // открыли Таверну без стола — в зал
if (!Q.get("room")) {
  const g = Q.get("sit") === "poker" ? "" : Q.get("sit"), o = Q.get("sit") === "poker" ? "poker" : Q.get("online");   // 08.12: покера с ботами «на интерес» нет — старые ссылки ведут на стол людей
  if (g && TABLES[g]) sit(TABLES[g]);
  else if (o && TABLES[o]) {
    document.querySelector('#pvp .games button[data-g="' + o + '"]')?.click();
    if (Q.get("money") === "crown" && o === "poker") {
      window.__money = "crown";
      const st = [...document.querySelectorAll("#stakes button[data-s]")], vals = [0, 1, 5, 25];
      st.forEach((b, k) => { if (!k) b.hidden = true; else { b.dataset.s = vals[k]; b.textContent = vals[k] + "/" + vals[k] * 2; } });
      $("stakeUnit").textContent = "CROWN";
      document.querySelector("#pvp h2").textContent = "Покер на CROWN";
      document.querySelector("#pvp .games").hidden = true;
      st[1].click();
    }
    $("online").click();
    // из списка столов в зале (Дрон 08.12): ?join=КОД — сесть за этот стол, ?new=1 — открыть новый стол
    const jc = (Q.get("join") || "").trim(), crownT = Q.get("money") === "crown" && o === "poker";
    if (/^[A-Z0-9]{5}$/i.test(jc)) {
      if (crownT && !localStorage.getItem("cc_crown18")) {
        if (confirm("Стол на CROWN: играешь на свои настоящие монеты, их можно проиграть. Только 18+. Комиссия 5% с выигрыша. Сесть за стол?")) { localStorage.setItem("cc_crown18", "1"); net.debug.join(jc); }
      } else net.debug.join(jc);
    } else if (Q.get("new") && o === "poker") $("waitBtn").click();
    $("pvpClose").onclick = () => { if (!net.debug.code()) toHall(); else { $("cancelBtn").click(); toHall(); } };
  }
}
if (fromHall) document.querySelectorAll("a.toGame").forEach(a => a.href = HALL + location.hash);
