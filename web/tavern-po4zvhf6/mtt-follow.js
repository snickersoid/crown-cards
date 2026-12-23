// Автопереход за стол после пересадки в мультистоловом турнире (09.12.2026).
// Сервер отвечает 403 «Это не ваш стол» с полем moved:{code,no}, когда игрока пересадили. Этот файл подключается тегом
// <script src="mtt-follow.js"></script> на странице стола и ничего не знает о клиенте покера: перехватывает fetch и
// перезагружает страницу на новый код стола. poker2.js не трогаем.
(() => {
  const orig = window.fetch;
  if (!orig || window.__mttFollow) return; window.__mttFollow = true;
  // код стола запоминаем до того, как index.js уберёт его из адреса: зал по нему отличает пересадку от выхода игрока
  try { const c = new URLSearchParams(location.search).get("join"); if (c) localStorage.setItem("cc_last_table", c.toUpperCase()); } catch (e) {}
  let busy = false;
  window.fetch = async function () {
    const res = await orig.apply(this, arguments);
    try {
      if (res.status === 403 && !busy) {
        const j = await res.clone().json();
        if (j && j.moved && j.moved.code) {
          busy = true;
          const bar = document.createElement("div");
          bar.textContent = "Вас пересадили за стол " + j.moved.no + "…";
          bar.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;background:#2a2412;border:1px solid #e0b24a;color:#fff3cf;padding:10px 16px;border-radius:12px;font:600 14px system-ui,sans-serif;box-shadow:0 8px 24px #000a";
          document.body.appendChild(bar);
          const u = new URL(location.href); u.searchParams.set("online", "poker"); u.searchParams.set("join", j.moved.code);
          setTimeout(() => location.replace(u.toString()), 700);
          return new Promise(() => {});   // 23.12: ответ клиенту не отдаём, иначе net.js сразу делает leave() и уводит в зал, обрывая переход
        }
      }
    } catch (e) {}
    return res;
  };
})();
