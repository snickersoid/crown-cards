# Что клиенту покера ещё нужно от сервера (обновлено 09.12 после docs/poker-api.md)
Уже использованы новые поля: canCheck, toCall, minTo/maxTo, canRaise, presets, pots, best, history, pos, usingBank, sit, noRaise, result.shown[].best/win, result.uncalled, ход `bet/raise/allin` с `to`, POST /sitin.
Утечки карт нет, ничего менять не нужно.
Ещё нужно:
1. `tour.nextSb`, `tour.nextBb`, `tour.nextAnte`, `tour.ante` — для строки «NEXT BLIND: 100/200 (A:10) IN 04:32» (сейчас есть только tour.next в мс).
2. Показ карт владельцем: POST /room/:code/show {cards:[0,1]|all} после раздачи без вскрытия или при muck — кнопки «SHOW ALL CARDS» и «показать каждую карту».
3. Добровольный Away: POST /room/:code/sitout (кнопка «Away» слева сверху); возврат уже есть (/sitin).
4. `hand.turnTotal` (полная длина текущего таймера хода, мс) — для шкалы таймера; пока клиент берёт первый `left`.
5. Реплей последней раздачи: GET /room/:code/lasthand (карты, действия по улицам).
6. Чат/звуки (опционально): чат стола, события для звуков (ваш ход, чек, ставка, фолд, победа) — клиент пока без звука.
