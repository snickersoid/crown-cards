// Аватарки игроков Crown Cards: 12 портретов таверны (Flow, Nano Banana Pro), файлы av/a_<id>.webp рядом с этим модулем.
// Свою выбирает игрок (запоминается на телефоне), при первом входе — случайная.
// Ботам и соперникам аватарка подбирается по имени: у одного имени всегда одна и та же.
export const AVATARS = ["fox", "owl", "bear", "wolf", "dwarf", "elf", "cat", "raven", "knight", "pirate", "goblin", "witch"];
const KEY = "cc_avatar";
export const src = id => new URL(`av/a_${AVATARS.includes(id) ? id : "fox"}.webp`, import.meta.url).href;

export function mine() {
  let a = "";
  try { a = localStorage.getItem(KEY) || ""; } catch (e) {}
  if (!AVATARS.includes(a)) { a = AVATARS[Math.floor(Math.random() * AVATARS.length)]; try { localStorage.setItem(KEY, a); } catch (e) {} }
  return a;
}
export function setMine(id) { if (AVATARS.includes(id)) try { localStorage.setItem(KEY, id); } catch (e) {} }

export function forName(name) {
  let h = 0; for (const ch of String(name || "")) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}

// окно выбора: сетка 6×2, текущая подсвечена; onPick(id) — после выбора
const CSS = `.avpick{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(5,3,2,.72)}
.avpick .box{padding:14px 16px 16px;border-radius:16px;background:linear-gradient(#2a1d10f7,#160f08fa);border:1px solid rgba(233,196,106,.5);box-shadow:0 10px 40px #000a;text-align:center}
.avpick h3{margin:0 0 10px;font:700 20px Georgia,serif;color:#e9c46a}
.avpick .grid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.avpick button{width:min(15vh,68px);height:min(15vh,68px);padding:0;border:0;border-radius:50%;background:none;cursor:pointer;transition:transform .15s}
.avpick button img{width:100%;height:100%;display:block;border-radius:50%}
.avpick button.on{box-shadow:0 0 0 3px #f0c75e,0 0 18px rgba(240,199,94,.7);transform:scale(1.06)}
.avpick button:active{transform:scale(.94)}`;
export function picker(title, onPick) {
  if (!document.getElementById("avpick-css")) { const s = document.createElement("style"); s.id = "avpick-css"; s.textContent = CSS; document.head.appendChild(s); }
  const wrap = document.createElement("div"); wrap.className = "avpick";
  const box = document.createElement("div"); box.className = "box";
  const h = document.createElement("h3"); h.textContent = title;
  const grid = document.createElement("div"); grid.className = "grid";
  const cur = mine();
  AVATARS.forEach(id => {
    const b = document.createElement("button"); if (id === cur) b.className = "on";
    const i = document.createElement("img"); i.src = src(id); i.alt = id; b.appendChild(i);
    b.onclick = e => { e.stopPropagation(); setMine(id); try { window.Telegram.WebApp.HapticFeedback.selectionChanged(); } catch (x) {} wrap.remove(); onPick && onPick(id); };
    grid.appendChild(b);
  });
  wrap.onclick = () => wrap.remove();
  box.onclick = e => e.stopPropagation();
  box.append(h, grid); wrap.appendChild(box); document.body.appendChild(wrap);
}
