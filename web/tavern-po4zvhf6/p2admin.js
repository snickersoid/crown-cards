// Покер v2: настройки оформления, колод, рубашек и панели для ВСЕХ игроков (только админам).
// Хранятся отдельным лёгким сервисом crowncards-p2cfg (порт 3213, /api/tavern/p2cfg) — перезапуск игры не нужен.
// Отдельно для кэш-столов («cash») и турниров («tour»). Игрок выбирает у себя в «Опциях» только то, что тут разрешено.
const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };

const GROUPS = [
  ["design", "Оформление", [["std", "Стандартный"], ["skin", "Скин (Таверна)"]]],
  ["panel", "Панель ходов", [["pro", "Профессиональная"], ["simple", "Упрощённая"]]],
  ["deck", "Колода", [["auto", "Как в оформлении"], ["classic", "2 цвета"], ["four", "4 цвета"], ["tavern", "Таверна"]]],
  ["back", "Рубашка", [["auto", "Как в оформлении"], ["blue", "Синяя"], ["red", "Красная"], ["crown", "Корона"]]],
];
const clone = o => JSON.parse(JSON.stringify(o));

export function mount(box, ctx) {
  const draft = clone(ctx.cfg);
  box.replaceChildren();
  const status = el("p", "", "");
  status.style.cssText = "margin:8px 0;font-size:13px;color:#ffd978";
  ["cash", "tour"].forEach(mode => {
    const c = draft[mode];
    const head = el("h4", "", mode === "cash" ? "Кэш-столы" : "Турниры");
    box.append(head);
    GROUPS.forEach(([key, title, opts]) => {
      const lk = key + "s";
      const row = el("div", "row"); row.append(el("span", "", title + ": по умолчанию"));
      const seg = el("div", "seg");
      let refresh = () => {};
      const draw = () => {
        seg.replaceChildren();
        opts.forEach(([v, lab]) => {
          const b = el("button", c[key] === v ? "on" : "", lab);
          b.onclick = () => { c[key] = v; if (c[lk] && !c[lk].includes(v)) c[lk].push(v); draw(); refresh(); };
          seg.append(b);
        });
      };
      row.append(seg); box.append(row);
      draw();
      if (key !== "panel") {                                  // панели включены обе всегда; у остального можно отключать варианты
        const r2 = el("div", "row"); r2.append(el("span", "", "включены"));
        const g = el("div", "seg");
        const drawEn = () => {
          g.replaceChildren();
          opts.forEach(([v, lab]) => {
            const on = !c[lk] || c[lk].includes(v);
            const b = el("button", on ? "on" : "", lab);
            b.onclick = () => {
              const cur = c[lk] || opts.map(o => o[0]);
              const nx = on ? cur.filter(x => x !== v) : cur.concat(v);
              if (!nx.length || v === c[key]) return;           // нельзя убрать единственный и тот, что по умолчанию
              c[lk] = nx; drawEn();
            };
            g.append(b);
          });
        };
        r2.append(g); box.append(r2);
        drawEn(); refresh = drawEn;
      }
    });
    const rc = el("div", "row"); rc.append(el("span", "", "Игроки могут менять"));
    const gc = el("div", "seg");
    [["design", "оформление"], ["panel", "панель"], ["deck", "колоду"], ["back", "рубашку"]].forEach(([k, lab]) => {
      const b = el("button", "tg" + (c.allow[k] ? " on" : ""), lab);
      b.onclick = () => { c.allow[k] = !c.allow[k]; b.classList.toggle("on", c.allow[k]); };
      gc.append(b);
    });
    rc.append(gc); box.append(rc);
  });
  const save = el("button", "act", "Сохранить для всех");
  save.onclick = async () => {
    status.textContent = "Сохраняю…";
    const ok = await ctx.save(draft);
    status.textContent = ok ? "Сохранено. Игроки увидят при следующем открытии стола." : "Не сохранилось: нужен вход из Telegram админом";
    if (ok && ctx.onSaved) ctx.onSaved();
  };
  box.append(save, status);
}
