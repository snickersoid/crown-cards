// Общий стол: доска лежит на деревянном столе под фонарём (используют шахматы и шашки).
// 09.12 (Олег): камера выше, доска крупнее и почти сверху — фигуры не закрывают клетки, брать и ставить удобно.
// Доску рисуем сами поверх картинки стола; точки — в кадре картинки 1376x768:
// дальний левый, дальний правый, ближний правый, ближний левый.
const QUAD = [[436,206],[940,206],[996,668],[380,668]];
export const CELL = 112, RING = 34;                  // рамка шире — на ней буквы и цифры
const SIZE = CELL*8 + RING*2;
const VIEW = {x:356, y:120, w:664, h:566};           // что обязательно должно быть на экране (с головами дальних фигур); поуже — доска крупнее
const VIEW_TALL = {x:372, y:140, w:632, h:540};      // телефон вертикально: доска на всю ширину
export const PIECE = 1.2;                            // фигуры крупнее клетки по высоте — удобно брать
const LIGHT = "#cdb184", DARK = "#62401f";           // старое дерево, не «новенькое»
const THICK = 15;                                    // толщина доски, видна спереди (кадр стола)

function homography(from, to){
  const A = [];
  from.forEach(([x,y], i) => { const [u,v] = to[i]; A.push([x,y,1,0,0,0,-u*x,-u*y,u], [0,0,0,x,y,1,-v*x,-v*y,v]); });
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c+1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]/A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f*A[c][k]; }
  }
  const h = A.map((row,i) => row[8]/row[i]);
  return ([x,y]) => { const w = h[6]*x + h[7]*y + 1; return [(h[0]*x+h[1]*y+h[2])/w, (h[3]*x+h[4]*y+h[5])/w]; };
}
const CORNERS = [[0,0],[SIZE,0],[SIZE,SIZE],[0,SIZE]];
const toScreen = homography(CORNERS, QUAD), toBoard = homography(QUAD, CORNERS);

export const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(src)); i.src = src; });
// Объём фигуре: свет фонаря слева-сверху, тень справа, чуть больше контраста. Считаем один раз при загрузке.
// Холст в 2 раза крупнее картинки, а width/height — как у картинки, чтобы размеры фигур не поменялись.
export function bake(img){
  const k = 2, c = document.createElement("canvas"); c.width = img.width*k; c.height = img.height*k;
  const b = c.getContext("2d"); b.imageSmoothingQuality = "high";
  b.filter = "contrast(1.18) saturate(1.12)"; b.drawImage(img, 0, 0, c.width, c.height); b.filter = "none";
  b.globalCompositeOperation = "source-atop";
  const side = b.createLinearGradient(0, 0, c.width, 0);
  side.addColorStop(0, "rgba(255,226,170,.30)"); side.addColorStop(.42, "rgba(255,226,170,0)"); side.addColorStop(.62, "rgba(0,0,0,0)"); side.addColorStop(1, "rgba(0,0,0,.38)");
  b.fillStyle = side; b.fillRect(0, 0, c.width, c.height);
  const top = b.createLinearGradient(0, 0, 0, c.height);
  top.addColorStop(0, "rgba(255,240,200,.22)"); top.addColorStop(.35, "rgba(255,240,200,0)"); top.addColorStop(1, "rgba(0,0,0,.22)");
  b.fillStyle = top; b.fillRect(0, 0, c.width, c.height);
  return {img: c, width: img.width, height: img.height};
}
let tableImage;
export const tableReady = load("img/wood.webp").then(i => tableImage = i);

// 09.12 (Олег): доска «вылизанная» — делаем старую дубовую: волокна, потёртости, царапины, швы между клетками,
// на рамке буквы a–h и цифры 1–8. Рисуем плоско один раз, потом кладём в перспективу полосками.
function rng(seed){ return () => { seed = (seed*16807) % 2147483647; return (seed-1)/2147483646; }; }
function boardTexture(flip){
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const b = c.getContext("2d"), R = rng(7);
  // рамка: тёмный дуб с волокнами
  b.fillStyle = "#3f2312"; b.fillRect(0,0,SIZE,SIZE);
  // настоящая текстура стола — даёт живые волокна и пятна
  b.globalAlpha = .55; b.globalCompositeOperation = "overlay";
  b.drawImage(tableImage, 300, 230, 760, 420, 0, 0, SIZE, SIZE);
  b.globalCompositeOperation = "source-over"; b.globalAlpha = 1;
  // клетки
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
    const x = RING+q*CELL, y = RING+r*CELL, light = (r+q) % 2 === 0;
    b.fillStyle = light ? LIGHT : DARK; b.fillRect(x, y, CELL, CELL);
    b.save(); b.beginPath(); b.rect(x, y, CELL, CELL); b.clip();
    const tone = R(); b.fillStyle = tone < .5 ? "rgba(0,0,0," + (.03 + tone*.12) + ")" : "rgba(255,230,180," + (tone-.5)*.12 + ")"; b.fillRect(x, y, CELL, CELL);   // каждая плашка своего тона
    const along = (r+q) % 2 === 0;                 // волокна у соседних клеток в разные стороны, как в наборной доске
    for (let k = 0; k < 44; k++) {
      const o = R()*CELL, a = .07 + R()*.16, wv = 2 + R()*5;
      b.strokeStyle = (R() < .6 ? "rgba(40,20,5," : "rgba(255,235,190,") + a + ")"; b.lineWidth = .6 + R()*1.6;
      b.beginPath();
      for (let t = 0; t <= CELL; t += 8) {
        const d = o + Math.sin((t + k*13)/(14+wv*3))*wv;
        along ? (t ? b.lineTo(x+t, y+d) : b.moveTo(x+t, y+d)) : (t ? b.lineTo(x+d, y+t) : b.moveTo(x+d, y+t));
      }
      b.stroke();
    }
    b.restore();
  }
  // та же текстура стола поверх клеток — пятна и неровный тон
  b.globalAlpha = .5; b.globalCompositeOperation = "multiply";
  b.drawImage(tableImage, 380, 260, 620, 380, RING, RING, CELL*8, CELL*8);
  b.globalAlpha = .35; b.globalCompositeOperation = "screen";      // вернуть светлым клеткам свет, оставив волокна и пятна
  b.fillStyle = "#6a4a28"; b.fillRect(RING, RING, CELL*8, CELL*8);
  b.globalCompositeOperation = "source-over"; b.globalAlpha = 1;
  // швы между клетками
  b.strokeStyle = "rgba(20,10,3,.45)"; b.lineWidth = 1.4;
  for (let i = 0; i <= 8; i++) { b.beginPath(); b.moveTo(RING+i*CELL, RING); b.lineTo(RING+i*CELL, RING+8*CELL); b.moveTo(RING, RING+i*CELL); b.lineTo(RING+8*CELL, RING+i*CELL); b.stroke(); }
  // потёртости: середина доски затёрта руками светлее, края темнее
  const wear = b.createRadialGradient(SIZE/2, SIZE/2, 60, SIZE/2, SIZE/2, SIZE*.62);
  wear.addColorStop(0, "rgba(255,230,180,.10)"); wear.addColorStop(.7, "rgba(0,0,0,0)"); wear.addColorStop(1, "rgba(0,0,0,.28)");
  b.fillStyle = wear; b.fillRect(0,0,SIZE,SIZE);
  for (let k = 0; k < 26; k++) {                 // пятна: стёртый лак и тёмные следы от кружек
    const x = RING + R()*CELL*8, y = RING + R()*CELL*8, rr = 20 + R()*70, dark = R() < .4, g = b.createRadialGradient(x, y, 2, x, y, rr);
    g.addColorStop(0, dark ? "rgba(30,12,0,.16)" : "rgba(255,235,200,.12)"); g.addColorStop(1, "rgba(0,0,0,0)"); b.fillStyle = g; b.fillRect(x-rr, y-rr, rr*2, rr*2);
  }
  for (let k = 0; k < 140; k++) {                // царапины
    const x = R()*SIZE, y = R()*SIZE, l = 8 + R()*50, a = R()*Math.PI;
    b.strokeStyle = (R() < .5 ? "rgba(255,240,210," : "rgba(20,8,0,") + (.10 + R()*.18) + ")"; b.lineWidth = .5 + R()*1.1;
    b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + Math.cos(a)*l/2 + (R()-.5)*6, y + Math.sin(a)*l/2 + (R()-.5)*6, x + Math.cos(a)*l, y + Math.sin(a)*l); b.stroke();
  }
  // латунная вставка вокруг поля, потёртая
  b.strokeStyle = "rgba(186,146,74,.75)"; b.lineWidth = 3; b.strokeRect(RING-5, RING-5, CELL*8+10, CELL*8+10);
  b.strokeStyle = "rgba(30,14,4,.6)"; b.lineWidth = 1; b.strokeRect(RING-2, RING-2, CELL*8+4, CELL*8+4);
  // скос внешнего края рамки
  b.strokeStyle = "rgba(255,220,160,.18)"; b.lineWidth = 3; b.strokeRect(1.5, 1.5, SIZE-3, SIZE-3);
  // буквы и цифры — выжжены на рамке
  b.font = "600 22px Georgia, serif"; b.textAlign = "center"; b.textBaseline = "middle";
  const put = (s, x, y) => { b.fillStyle = "rgba(10,4,0,.7)"; b.fillText(s, x+1, y+1.5); b.fillStyle = "rgba(226,198,140,.85)"; b.fillText(s, x, y); };
  for (let i = 0; i < 8; i++) {
    const file = "abcdefgh"[flip ? 7-i : i], rank = String(flip ? i+1 : 8-i), m = RING+(i+.5)*CELL;
    put(file, m, SIZE - RING/2); put(file, m, RING/2);
    put(rank, RING/2, m); put(rank, SIZE - RING/2, m);
  }
  return c;
}

export function createTable(canvas){
  const ctx = canvas.getContext("2d");
  let view = {s:1, ox:0, oy:0}, flip = false;     // flip: играющий Ордой видит доску со своей стороны
  let back = null, backKey = "";                  // размытые края экрана — считаем один раз на размер
  let hits = [];                                  // где нарисованы фигуры: тап по голове фигуры тоже берёт её
  const xy = (col,row) => flip ? [7-col, 7-row] : [col,row];
  const poly = pts => { ctx.beginPath(); pts.map(toScreen).forEach(([u,v],i) => ctx[i?"lineTo":"moveTo"](u,v)); ctx.closePath(); };
  const rect = (x,y,w,h) => poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);

  function cellPath(col,row,inset=0){
    [col,row] = xy(col,row);
    rect(RING+col*CELL+inset, RING+row*CELL+inset, CELL-2*inset, CELL-2*inset);
  }
  // Доска целиком (тень, торец, верх в перспективе, свет фонаря) — один слой в кадре стола, пересчёт только при перевороте.
  let layer = null, layerFlip = null;
  const LK = 1.5, LX = 300, LY = 170, LW = 780, LH = 540;   // слой: кусок кадра вокруг доски, в 1,5 раза чётче
  function buildLayer(){
    const L = document.createElement("canvas"); L.width = LW*LK; L.height = LH*LK;
    const b = L.getContext("2d"); b.setTransform(LK, 0, 0, LK, -LX*LK, -LY*LK);
    const [fl, ft] = toScreen([0,0]), [fr] = toScreen([SIZE,0]), [nr, nb] = toScreen([SIZE,SIZE]), [nl] = toScreen([0,SIZE]);
    // тень на столе
    b.save(); b.shadowColor = "rgba(0,0,0,.75)"; b.shadowBlur = 30; b.shadowOffsetY = 14;
    b.beginPath(); b.moveTo(fl, ft); b.lineTo(fr, ft); b.lineTo(nr, nb+THICK); b.lineTo(nl, nb+THICK); b.closePath(); b.fillStyle = "#1c0e06"; b.fill(); b.restore();
    // торец доски спереди и по бокам — видно толщину
    const face = b.createLinearGradient(0, nb, 0, nb+THICK); face.addColorStop(0, "#5a321a"); face.addColorStop(1, "#24120a");
    b.beginPath(); b.moveTo(nl, nb); b.lineTo(nr, nb); b.lineTo(nr, nb+THICK); b.lineTo(nl, nb+THICK); b.closePath(); b.fillStyle = face; b.fill();
    b.globalAlpha = .35; b.globalCompositeOperation = "overlay"; b.drawImage(tableImage, 300, 600, 700, 40, nl, nb, nr-nl, THICK); b.globalCompositeOperation = "source-over"; b.globalAlpha = 1;
    b.fillStyle = "#2b160b";
    b.beginPath(); b.moveTo(fl, ft); b.lineTo(nl, nb); b.lineTo(nl, nb+THICK); b.lineTo(fl, ft+THICK*.55); b.closePath(); b.fill();
    b.beginPath(); b.moveTo(fr, ft); b.lineTo(nr, nb); b.lineTo(nr, nb+THICK); b.lineTo(fr, ft+THICK*.55); b.closePath(); b.fill();
    b.strokeStyle = "rgba(255,214,150,.35)"; b.lineWidth = 1.2; b.beginPath(); b.moveTo(nl, nb+.5); b.lineTo(nr, nb+.5); b.stroke();   // блик на ребре
    // верх доски: плоскую текстуру кладём в перспективу горизонтальными полосками
    const tex = boardTexture(flip), N = 160;
    for (let i = 0; i < N; i++) {
      const y0 = SIZE*i/N, y1 = SIZE*(i+1)/N, [a, sy0] = toScreen([0, y0]), [z] = toScreen([SIZE, y0]), [a1, sy1] = toScreen([0, y1]), [z1] = toScreen([SIZE, y1]);
      const l = Math.min(a, a1), w = Math.max(z, z1) - l;
      b.drawImage(tex, 0, y0, SIZE, y1-y0+.6, l, sy0, w, sy1-sy0+.4);
    }
    // свет фонаря: ярче у дальнего края под фонарём, темнее к углам
    const g = b.createRadialGradient((fl+fr)/2, ft+(nb-ft)*.25, 30, (fl+fr)/2, ft+(nb-ft)*.45, (nr-nl)*.78);
    g.addColorStop(0, "rgba(255,210,130,.16)"); g.addColorStop(.6, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.38)");
    b.beginPath(); b.moveTo(fl, ft); b.lineTo(fr, ft); b.lineTo(nr, nb); b.lineTo(nl, nb); b.closePath(); b.fillStyle = g; b.fill();
    layer = L; layerFlip = flip;
  }
  function drawBoard(){
    if (!layer || layerFlip !== flip) buildLayer();
    ctx.drawImage(layer, LX, LY, LW, LH);
  }
  function backdrop(W,H,dpr){                      // экран шире или выше стола — края той же картинкой, размытой
    const key = canvas.width + "x" + canvas.height;
    if (key !== backKey) {
      backKey = key; back = document.createElement("canvas"); back.width = canvas.width; back.height = canvas.height;
      const b = back.getContext("2d"), k = Math.max(W/1376, H/768)*dpr;
      b.filter = "blur(14px) brightness(.45)";
      b.drawImage(tableImage, (back.width-1376*k)/2, (back.height-768*k)/2, 1376*k, 768*k);
      b.filter = "none"; b.fillStyle = "rgba(10,6,3,.45)"; b.fillRect(0,0,back.width,back.height);
    }
    ctx.drawImage(back, 0, 0);
  }
  const toFrame = e => { const box = canvas.getBoundingClientRect(); return [(e.clientX-box.left-view.ox)/view.s, (e.clientY-box.top-view.oy)/view.s]; };
  return {
    ctx,
    drag: null,                                    // палец тащит фигуру: точка в кадре стола
    over: null,                                    // клетка под пальцем, пока тащит
    view: () => view,
    setFlip(f){ flip = Boolean(f); },
    // куда ставить подошву фигуры и её масштаб
    anchor(col,row,depth=.8){
      [col,row] = xy(col,row);
      const y = RING + (row+depth)*CELL;
      const [x, sy] = toScreen([RING+(col+.5)*CELL, y]);
      const w = toScreen([RING+(col+1)*CELL, y])[0] - toScreen([RING+col*CELL, y])[0];
      return {x, y:sy, s:w/CELL, w};
    },
    // масштаб и подошва для фигуры под пальцем
    anchorAt([fx,fy]){
      const [bx,by] = toBoard([fx,fy]);
      const w = toScreen([bx+CELL/2, by])[0] - toScreen([bx-CELL/2, by])[0];
      return {x:fx, y:fy, s:w/CELL, w};
    },
    // очистить и нарисовать зал, стол и доску; экран заполняется, доска не обрезается
    begin(){
      const dpr = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W*dpr) || canvas.height !== Math.round(H*dpr)) { canvas.width = Math.round(W*dpr); canvas.height = Math.round(H*dpr); }
      const bar = document.getElementById("bar"), top = bar && !bar.hidden ? Math.max(0, bar.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top) : 0;
      const tall = H > W, V = tall ? VIEW_TALL : VIEW, h = H - top;   // шапку не закрываем доской
      const s = Math.min(Math.max(W/1376, H/768), W/V.w, h/V.h);
      view = {s, ox: W/2 - (V.x+V.w/2)*s, oy: top + h/2 - (V.y+V.h/2)*s};
      if (1376*s >= W) view.ox = Math.min(0, Math.max(W-1376*s, view.ox));
      if (768*s >= H) view.oy = Math.min(0, Math.max(H-768*s, view.oy));
      ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,canvas.width,canvas.height);
      if (1376*s < W - 1 || 768*s < H - 1) backdrop(W,H,dpr);
      ctx.setTransform(dpr*s, 0, 0, dpr*s, dpr*view.ox, dpr*view.oy);
      ctx.drawImage(tableImage, 0, 0, 1376, 768);
      if (768*s < H - 1) for (const [y0, y1] of [[0, 90], [768, 650]]) {   // телефон вертикально: края картинки мягко уходят в темноту
        const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "rgba(16,10,6,1)"); g.addColorStop(1, "rgba(16,10,6,0)");
        ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), 1376, Math.abs(y1 - y0));
      }
      drawBoard();
      hits = [];
    },
    mark(col,row,color){ cellPath(col,row); ctx.fillStyle = color; ctx.fill(); },
    dot(col,row){ cellPath(col,row,CELL*.34); ctx.fillStyle = "rgba(60,230,110,.9)"; ctx.fill(); },
    ring(col,row,color){ cellPath(col,row,6); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke(); },
    shadow(at, k=.36){ const rw = at.w*k; ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.beginPath(); ctx.ellipse(at.x, at.y, rw, rw*.32, 0, 0, 7); ctx.fill(); return rw; },
    // нарисовать фигуру (из bake) и запомнить, где она: по ней тоже можно попасть пальцем
    piece(p, x, y, w, h, cell){
      ctx.drawImage(p.img, x, y, w, h);
      if (cell) hits.push({col:cell[0], row:cell[1], x, y, w, h});
    },
    // клетка под пальцем: считаем по доске, а не по картинке фигуры
    cellAt(event){
      const [bx,by] = toBoard(toFrame(event));
      const col = Math.floor((bx-RING)/CELL), row = Math.floor((by-RING)/CELL);
      return col < 0 || col > 7 || row < 0 || row > 7 ? null : xy(col,row);
    },
    // фигура под пальцем (ближние нарисованы позже — они сверху)
    spriteAt(event){
      const [fx,fy] = toFrame(event);
      for (let i = hits.length-1; i >= 0; i--) { const h = hits[i]; if (fx >= h.x && fx <= h.x+h.w && fy >= h.y && fy <= h.y+h.h) return [h.col,h.row]; }
      return null;
    },
    toFrame
  };
}
