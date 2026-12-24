/* Субботний турнир Crown Cards — плашка на столе Турнира и экран турнира (08.12.2026).
   Отдельный файл, чтобы не трогать hall.js: берёт зал через window.__hall. Сервер — /api/sat (saturday.mjs). */
(() => {
const K = "title plaque sat19 in fee fund players join adult avail topup youIn here hereOk hereWhen leave rules r1 r2 r3 r4 r5 r6 yourGame play waitNext table bracket round qf sf final bronze prizes cancelled pts checkin live done notg closed e_no_money e_same_wallet e_already e_closed e_need18 left win loss draw lastRes noshow empty d h m".split(" ");
const L = {
ru: "Субботний турнир|Субботний турнир · записаться|Суббота 19:00 МСК|через {t}|Взнос|Фонд|Игроков|Записаться за {fee} CROWN|Мне есть 18 лет. Понимаю, что взнос в CROWN можно потерять, и участвую по своей воле. Это разрешено в моей стране.|Можно внести: {n} CROWN (подарочные не считаются)|Пополнить|Ты записан · взнос {fee} CROWN|Я здесь|✓ Участие подтверждено|«Я здесь» — с 18:30 до 18:55 МСК|Выйти и вернуть взнос|Правила|Три турнира: взнос 10, 50 или 200 CROWN — выбери один.|С 18:30 до 18:55 МСК нажми «Я здесь». Не нажал — выбываешь, взнос возвращается.|Меньше 8 подтвердивших — турнир отменяется, взнос возвращается целиком.|Швейцарская система 4–5 туров, затем топ-8 на выбывание. Партия — дуэль Турнира Короны до 2 выигранных раундов.|Не пришёл на партию за 3 минуты — техническое поражение.|Фонд = взносы − 5%. Призы: 1 место 50%, 2 — 30%, 3 — 20%, сразу на баланс.|Твоя партия · {r}: против {name}|Играть|Ждём, пока доиграют остальные|Таблица|Плей-офф|тур {n}|1/4 финала|1/2 финала|Финал|За 3-е место|Призы|Отменён: подтвердили меньше 8. Взносы возвращены.|оч.|Идёт подтверждение|Идёт турнир|Турнир завершён|Запись — только через Telegram.|Скоро откроется|Не хватает выводимых CROWN|Уже записан игрок с этим кошельком|Ты уже записан|Запись закрыта|Отметь галочку 18+|осталось {s} с|победа|поражение|ничья|Итоги прошлого турнира|неявка|Никто не записан|д|ч|мин",
en: "Saturday Tournament|Saturday Tournament · sign up|Saturday 19:00 Moscow time|in {t}|Entry|Pool|Players|Sign up for {fee} CROWN|I am 18 or older. I understand the CROWN entry can be lost and I take part of my own free will. This is legal in my country.|Available for entry: {n} CROWN (gift CROWN don't count)|Top up|You're in · entry {fee} CROWN|I'm here|✓ Check-in confirmed|“I'm here” — 18:30 to 18:55 Moscow time|Leave and get entry back|Rules|Three tournaments: entry 10, 50 or 200 CROWN — pick one.|Tap “I'm here” between 18:30 and 18:55 Moscow time. If you don't, you drop out and get your entry back.|Fewer than 8 checked in — the tournament is cancelled and entries are refunded in full.|Swiss system, 4–5 rounds, then top-8 knockout. Each game is a Crown Tournament duel, best of 3 rounds.|Not at your game within 3 minutes — technical loss.|Pool = entries − 5%. Prizes: 1st 50%, 2nd 30%, 3rd 20%, straight to your balance.|Your game · {r}: vs {name}|Play|Waiting for the others to finish|Standings|Playoff|round {n}|Quarterfinal|Semifinal|Final|3rd place|Prizes|Cancelled: fewer than 8 checked in. Entries refunded.|pts|Check-in is on|Tournament in progress|Tournament finished|Sign-up only via Telegram.|Opening soon|Not enough withdrawable CROWN|A player with this wallet is already in|You're already in|Sign-up closed|Tick the 18+ box|{s} s left|win|loss|draw|Last tournament results|no-show|No one yet|d|h|min",
uk: "Суботній турнір|Суботній турнір · записатися|Субота 19:00 за Москвою|через {t}|Внесок|Фонд|Гравців|Записатися за {fee} CROWN|Мені є 18 років. Розумію, що внесок у CROWN можна втратити, і беру участь з власної волі. Це дозволено в моїй країні.|Можна внести: {n} CROWN (подарункові не рахуються)|Поповнити|Ти записаний · внесок {fee} CROWN|Я тут|✓ Участь підтверджено|«Я тут» — з 18:30 до 18:55 за Москвою|Вийти й повернути внесок|Правила|Три турніри: внесок 10, 50 або 200 CROWN — обери один.|З 18:30 до 18:55 натисни «Я тут». Не натиснув — вибуваєш, внесок повертається.|Менше 8 підтверджених — турнір скасовано, внесок повертається повністю.|Швейцарська система 4–5 турів, потім топ-8 на вибування. Партія — дуель Турніру Корони до 2 виграних раундів.|Не прийшов на партію за 3 хвилини — технічна поразка.|Фонд = внески − 5%. Призи: 1 місце 50%, 2 — 30%, 3 — 20%, одразу на баланс.|Твоя партія · {r}: проти {name}|Грати|Чекаємо, поки дограють інші|Таблиця|Плей-оф|тур {n}|1/4 фіналу|1/2 фіналу|Фінал|За 3-тє місце|Призи|Скасовано: підтвердили менше 8. Внески повернуто.|оч.|Йде підтвердження|Йде турнір|Турнір завершено|Запис — лише через Telegram.|Незабаром відкриється|Не вистачає CROWN для виводу|Уже записаний гравець з цим гаманцем|Ти вже записаний|Запис закрито|Постав галочку 18+|залишилось {s} с|перемога|поразка|нічия|Підсумки минулого турніру|неявка|Ще ніхто|д|год|хв",
de: "Samstagsturnier|Samstagsturnier · anmelden|Samstag 19:00 Moskauer Zeit|in {t}|Einsatz|Topf|Spieler|Für {fee} CROWN anmelden|Ich bin mindestens 18. Mir ist klar, dass der CROWN-Einsatz verloren gehen kann, und ich nehme freiwillig teil. In meinem Land ist das erlaubt.|Verfügbar: {n} CROWN (Geschenk-CROWN zählen nicht)|Aufladen|Du bist dabei · Einsatz {fee} CROWN|Ich bin da|✓ Teilnahme bestätigt|„Ich bin da“ — 18:30 bis 18:55 Moskauer Zeit|Austreten und Einsatz zurück|Regeln|Drei Turniere: Einsatz 10, 50 oder 200 CROWN — wähle eins.|Tippe zwischen 18:30 und 18:55 auf „Ich bin da“. Sonst scheidest du aus und bekommst den Einsatz zurück.|Weniger als 8 bestätigt — Turnier abgesagt, Einsätze voll zurück.|Schweizer System, 4–5 Runden, dann Top-8 im K.-o. Jede Partie ist ein Kronenturnier-Duell auf 2 Rundensiege.|Nicht binnen 3 Minuten zur Partie — technische Niederlage.|Topf = Einsätze − 5 %. Preise: 1. 50 %, 2. 30 %, 3. 20 %, sofort aufs Guthaben.|Deine Partie · {r}: gegen {name}|Spielen|Warten, bis die anderen fertig sind|Tabelle|Playoff|Runde {n}|Viertelfinale|Halbfinale|Finale|Platz 3|Preise|Abgesagt: weniger als 8 bestätigt. Einsätze erstattet.|Pkt.|Bestätigung läuft|Turnier läuft|Turnier beendet|Anmeldung nur über Telegram.|Öffnet bald|Nicht genug auszahlbare CROWN|Ein Spieler mit dieser Wallet ist schon dabei|Du bist schon dabei|Anmeldung geschlossen|Hake 18+ an|noch {s} s|Sieg|Niederlage|Remis|Ergebnis des letzten Turniers|nicht erschienen|Noch niemand|T|Std|Min",
es: "Torneo del sábado|Torneo del sábado · inscribirse|Sábado 19:00 hora de Moscú|en {t}|Entrada|Bote|Jugadores|Inscribirse por {fee} CROWN|Tengo 18 años o más. Entiendo que la entrada en CROWN se puede perder y participo por voluntad propia. Es legal en mi país.|Disponible: {n} CROWN (los CROWN de regalo no cuentan)|Recargar|Estás dentro · entrada {fee} CROWN|Estoy aquí|✓ Participación confirmada|«Estoy aquí» — de 18:30 a 18:55 hora de Moscú|Salir y recuperar la entrada|Reglas|Tres torneos: entrada 10, 50 o 200 CROWN — elige uno.|Pulsa «Estoy aquí» entre las 18:30 y las 18:55. Si no, quedas fuera y recuperas la entrada.|Menos de 8 confirmados — el torneo se cancela y se devuelve todo.|Sistema suizo de 4–5 rondas y luego top-8 eliminatorio. Cada partida es un duelo del Torneo de la Corona a 2 rondas ganadas.|Si no llegas a tu partida en 3 minutos — derrota técnica.|Bote = entradas − 5 %. Premios: 1.º 50 %, 2.º 30 %, 3.º 20 %, directo al saldo.|Tu partida · {r}: contra {name}|Jugar|Esperando a que terminen los demás|Clasificación|Eliminatorias|ronda {n}|Cuartos|Semifinal|Final|3.er puesto|Premios|Cancelado: menos de 8 confirmados. Entradas devueltas.|pts|Confirmación en curso|Torneo en curso|Torneo terminado|Inscripción solo por Telegram.|Abre pronto|No hay suficientes CROWN retirables|Ya hay un jugador con esta cartera|Ya estás inscrito|Inscripción cerrada|Marca la casilla 18+|quedan {s} s|victoria|derrota|empate|Resultados del último torneo|no se presentó|Nadie aún|d|h|min",
pt: "Torneio de sábado|Torneio de sábado · inscrever-se|Sábado 19:00 horário de Moscou|em {t}|Entrada|Prêmio|Jogadores|Inscrever-se por {fee} CROWN|Tenho 18 anos ou mais. Entendo que a entrada em CROWN pode ser perdida e participo por vontade própria. Isso é permitido no meu país.|Disponível: {n} CROWN (CROWN de presente não contam)|Recarregar|Você está dentro · entrada {fee} CROWN|Estou aqui|✓ Participação confirmada|«Estou aqui» — das 18:30 às 18:55 de Moscou|Sair e receber a entrada|Regras|Três torneios: entrada 10, 50 ou 200 CROWN — escolha um.|Toque em «Estou aqui» entre 18:30 e 18:55. Se não tocar, você sai e recebe a entrada de volta.|Menos de 8 confirmados — o torneio é cancelado e tudo é devolvido.|Sistema suíço de 4–5 rodadas e depois top-8 eliminatório. Cada partida é um duelo do Torneio da Coroa até 2 rodadas vencidas.|Não chegou à partida em 3 minutos — derrota técnica.|Prêmio = entradas − 5%. 1º 50%, 2º 30%, 3º 20%, direto no saldo.|Sua partida · {r}: contra {name}|Jogar|Esperando os outros terminarem|Classificação|Mata-mata|rodada {n}|Quartas|Semifinal|Final|3º lugar|Prêmios|Cancelado: menos de 8 confirmados. Entradas devolvidas.|pts|Confirmação em andamento|Torneio em andamento|Torneio encerrado|Inscrição só pelo Telegram.|Abre em breve|CROWN sacáveis insuficientes|Já há um jogador com esta carteira|Você já está inscrito|Inscrições encerradas|Marque a caixa 18+|faltam {s} s|vitória|derrota|empate|Resultados do último torneio|não compareceu|Ninguém ainda|d|h|min",
tr: "Cumartesi Turnuvası|Cumartesi Turnuvası · kaydol|Cumartesi 19:00 Moskova saati|{t} sonra|Giriş|Ödül havuzu|Oyuncu|{fee} CROWN ile kaydol|18 yaşından büyüğüm. CROWN girişinin kaybedilebileceğini biliyorum ve kendi isteğimle katılıyorum. Ülkemde bu yasaldır.|Kullanılabilir: {n} CROWN (hediye CROWN sayılmaz)|Yükle|Kayıtlısın · giriş {fee} CROWN|Buradayım|✓ Katılım onaylandı|«Buradayım» — Moskova saatiyle 18:30–18:55|Çık ve girişi geri al|Kurallar|Üç turnuva: giriş 10, 50 veya 200 CROWN — birini seç.|18:30–18:55 arası «Buradayım»a dokun. Dokunmazsan elenirsin, giriş iade edilir.|8'den az onay — turnuva iptal, girişler tamamen iade.|4–5 turluk İsviçre sistemi, ardından ilk 8 eleme. Her maç 2 tur kazanana kadar Taç Turnuvası düellosu.|3 dakika içinde maça gelmezsen — hükmen mağlubiyet.|Havuz = girişler − %5. Ödüller: 1. %50, 2. %30, 3. %20, doğrudan bakiyene.|Maçın · {r}: rakip {name}|Oyna|Diğerlerinin bitirmesi bekleniyor|Sıralama|Eleme|tur {n}|Çeyrek final|Yarı final|Final|3.lük|Ödüller|İptal: 8'den az onay. Girişler iade edildi.|puan|Onay sürüyor|Turnuva sürüyor|Turnuva bitti|Kayıt yalnızca Telegram ile.|Yakında açılıyor|Çekilebilir CROWN yetmiyor|Bu cüzdanla bir oyuncu zaten kayıtlı|Zaten kayıtlısın|Kayıt kapandı|18+ kutusunu işaretle|{s} sn kaldı|galibiyet|mağlubiyet|beraberlik|Son turnuvanın sonuçları|gelmedi|Henüz kimse yok|g|sa|dk",
ar: "بطولة السبت|بطولة السبت · سجّل|السبت 19:00 بتوقيت موسكو|بعد {t}|رسوم الدخول|الجائزة|اللاعبون|سجّل مقابل {fee} CROWN|عمري 18 عامًا أو أكثر. أفهم أن رسوم CROWN قد تُفقد وأشارك بإرادتي. هذا مسموح في بلدي.|المتاح: {n} CROWN (هدايا CROWN لا تُحتسب)|اشحن|أنت مسجّل · الرسوم {fee} CROWN|أنا هنا|✓ تم تأكيد المشاركة|«أنا هنا» — من 18:30 إلى 18:55 بتوقيت موسكو|انسحب واسترد الرسوم|القواعد|ثلاث بطولات: الرسوم 10 أو 50 أو 200 CROWN — اختر واحدة.|اضغط «أنا هنا» بين 18:30 و18:55. إن لم تضغط تخرج وتُعاد إليك الرسوم.|أقل من 8 مؤكدين — تُلغى البطولة وتُعاد الرسوم كاملة.|نظام سويسري 4–5 جولات ثم خروج المغلوب لأفضل 8. كل مباراة مبارزة بطولة التاج حتى الفوز بجولتين.|لم تحضر مباراتك خلال 3 دقائق — خسارة فنية.|الجائزة = الرسوم − 5%. الأول 50% والثاني 30% والثالث 20%، مباشرة إلى رصيدك.|مباراتك · {r}: ضد {name}|العب|ننتظر انتهاء الآخرين|الترتيب|الأدوار الإقصائية|الجولة {n}|ربع النهائي|نصف النهائي|النهائي|المركز الثالث|الجوائز|أُلغيت: أقل من 8 مؤكدين. أُعيدت الرسوم.|نقاط|التأكيد جارٍ|البطولة جارية|انتهت البطولة|التسجيل عبر Telegram فقط.|تفتح قريبًا|لا يكفي CROWN القابل للسحب|لاعب بهذه المحفظة مسجّل بالفعل|أنت مسجّل بالفعل|التسجيل مغلق|ضع علامة 18+|متبقٍ {s} ث|فوز|خسارة|تعادل|نتائج البطولة الماضية|لم يحضر|لا أحد بعد|ي|س|د",
hi: "शनिवार टूर्नामेंट|शनिवार टूर्नामेंट · नाम लिखाएँ|शनिवार 19:00 मॉस्को समय|{t} में|एंट्री|इनाम कोष|खिलाड़ी|{fee} CROWN में नाम लिखाएँ|मेरी उम्र 18+ है। मैं समझता हूँ कि CROWN एंट्री खो सकती है और मैं अपनी इच्छा से भाग ले रहा हूँ। मेरे देश में यह कानूनी है।|उपलब्ध: {n} CROWN (उपहार CROWN नहीं गिने जाते)|टॉप अप|आप शामिल हैं · एंट्री {fee} CROWN|मैं यहाँ हूँ|✓ भागीदारी पक्की|«मैं यहाँ हूँ» — मॉस्को समय 18:30 से 18:55|बाहर निकलें, एंट्री वापस|नियम|तीन टूर्नामेंट: एंट्री 10, 50 या 200 CROWN — एक चुनें।|18:30 से 18:55 के बीच «मैं यहाँ हूँ» दबाएँ। नहीं दबाया तो बाहर, एंट्री वापस।|8 से कम पुष्टि — टूर्नामेंट रद्द, पूरी एंट्री वापस।|4–5 राउंड स्विस सिस्टम, फिर टॉप-8 नॉकआउट। हर मैच ताज टूर्नामेंट द्वंद्व, 2 राउंड जीत तक।|3 मिनट में मैच पर नहीं आए — तकनीकी हार।|कोष = एंट्री − 5%। इनाम: पहला 50%, दूसरा 30%, तीसरा 20%, सीधे बैलेंस में।|आपका मैच · {r}: {name} के विरुद्ध|खेलें|बाकी के खत्म होने का इंतज़ार|तालिका|प्लेऑफ़|राउंड {n}|क्वार्टर फ़ाइनल|सेमीफ़ाइनल|फ़ाइनल|तीसरा स्थान|इनाम|रद्द: 8 से कम पुष्टि। एंट्री लौटाई गई।|अंक|पुष्टि जारी|टूर्नामेंट जारी|टूर्नामेंट खत्म|नाम केवल Telegram से।|जल्द खुलेगा|निकालने योग्य CROWN कम हैं|इस वॉलेट वाला खिलाड़ी पहले से है|आप पहले से शामिल हैं|पंजीकरण बंद|18+ बॉक्स चुनें|{s} से. बचे|जीत|हार|ड्रॉ|पिछले टूर्नामेंट के नतीजे|नहीं आए|अभी कोई नहीं|दि|घं|मि",
id: "Turnamen Sabtu|Turnamen Sabtu · daftar|Sabtu 19:00 waktu Moskow|dalam {t}|Biaya masuk|Hadiah|Pemain|Daftar dengan {fee} CROWN|Saya berusia 18+. Saya paham biaya CROWN bisa hilang dan ikut atas kemauan sendiri. Ini legal di negara saya.|Tersedia: {n} CROWN (CROWN hadiah tidak dihitung)|Isi saldo|Kamu terdaftar · biaya {fee} CROWN|Saya hadir|✓ Kehadiran dikonfirmasi|«Saya hadir» — 18:30–18:55 waktu Moskow|Keluar dan ambil kembali biaya|Aturan|Tiga turnamen: biaya 10, 50 atau 200 CROWN — pilih satu.|Tekan «Saya hadir» antara 18:30 dan 18:55. Jika tidak, kamu gugur dan biaya dikembalikan.|Kurang dari 8 konfirmasi — turnamen batal, biaya kembali penuh.|Sistem Swiss 4–5 babak, lalu gugur top-8. Tiap laga duel Turnamen Mahkota hingga 2 ronde menang.|Tidak datang ke laga dalam 3 menit — kalah teknis.|Hadiah = biaya − 5%. Juara 1 50%, 2 30%, 3 20%, langsung ke saldo.|Laga kamu · {r}: lawan {name}|Main|Menunggu yang lain selesai|Klasemen|Babak gugur|babak {n}|Perempat final|Semifinal|Final|Juara 3|Hadiah|Batal: kurang dari 8 konfirmasi. Biaya dikembalikan.|poin|Konfirmasi berlangsung|Turnamen berlangsung|Turnamen selesai|Pendaftaran hanya via Telegram.|Segera dibuka|CROWN yang bisa ditarik kurang|Pemain dengan dompet ini sudah terdaftar|Kamu sudah terdaftar|Pendaftaran ditutup|Centang kotak 18+|sisa {s} dtk|menang|kalah|seri|Hasil turnamen lalu|tidak hadir|Belum ada|h|j|mnt",
ja: "土曜トーナメント|土曜トーナメント・参加登録|土曜 19:00(モスクワ時間)|あと{t}|参加費|賞金プール|参加者|{fee} CROWNで参加|18歳以上です。CROWNの参加費を失う可能性を理解し、自分の意思で参加します。私の国では合法です。|使える額:{n} CROWN(ギフトCROWNは除く)|チャージ|参加中・参加費 {fee} CROWN|ここにいます|✓ 参加確認済み|「ここにいます」はモスクワ時間18:30〜18:55|辞退して参加費を返金|ルール|3つの大会:参加費10・50・200 CROWNから1つ選択。|18:30〜18:55に「ここにいます」を押してください。押さないと失格、参加費は返金。|確認が8人未満なら中止、参加費は全額返金。|スイス式4〜5回戦の後、上位8名のトーナメント。各試合はクラウン・トーナメントのデュエル(2ラウンド先取)。|3分以内に試合に来ないと不戦敗。|プール=参加費−5%。賞金:1位50%、2位30%、3位20%、すぐ残高へ。|あなたの試合・{r}:vs {name}|プレイ|他の試合の終了待ち|順位表|決勝トーナメント|{n}回戦|準々決勝|準決勝|決勝|3位決定戦|賞金|中止:確認が8人未満。参加費を返金しました。|点|参加確認中|大会進行中|大会終了|登録はTelegramのみ。|まもなく開始|出金可能なCROWNが不足|このウォレットの参加者が既にいます|既に参加しています|登録終了|18+にチェックしてください|残り{s}秒|勝ち|負け|引き分け|前回の結果|不参加|まだいません|日|時間|分",
ko: "토요 토너먼트|토요 토너먼트 · 참가 신청|토요일 19:00 모스크바 시간|{t} 후|참가비|상금|참가자|{fee} CROWN으로 신청|만 18세 이상입니다. CROWN 참가비를 잃을 수 있음을 알고 자발적으로 참가합니다. 우리나라에서 합법입니다.|사용 가능: {n} CROWN (선물 CROWN 제외)|충전|참가 중 · 참가비 {fee} CROWN|여기 있어요|✓ 참가 확인됨|「여기 있어요」는 모스크바 시간 18:30~18:55|취소하고 참가비 돌려받기|규칙|토너먼트 3개: 참가비 10, 50, 200 CROWN 중 하나.|18:30~18:55에 「여기 있어요」를 누르세요. 안 누르면 탈락, 참가비 환불.|확인 8명 미만이면 취소, 참가비 전액 환불.|스위스 4~5라운드 후 상위 8명 토너먼트. 경기는 왕관 토너먼트 결투, 2라운드 선승.|3분 안에 경기에 오지 않으면 몰수패.|상금 = 참가비 − 5%. 1위 50%, 2위 30%, 3위 20%, 바로 잔액으로.|내 경기 · {r}: vs {name}|플레이|다른 경기 종료 대기 중|순위표|플레이오프|{n}라운드|8강|4강|결승|3위전|상금|취소: 확인 8명 미만. 참가비 환불됨.|점|참가 확인 중|토너먼트 진행 중|토너먼트 종료|신청은 Telegram에서만.|곧 열림|출금 가능한 CROWN 부족|이 지갑의 참가자가 이미 있음|이미 참가 중|신청 마감|18+ 체크하세요|{s}초 남음|승|패|무|지난 토너먼트 결과|불참|아직 없음|일|시간|분",
vi: "Giải đấu thứ Bảy|Giải đấu thứ Bảy · đăng ký|Thứ Bảy 19:00 giờ Moskva|sau {t}|Phí vào|Quỹ thưởng|Người chơi|Đăng ký với {fee} CROWN|Tôi đủ 18 tuổi. Tôi hiểu phí CROWN có thể mất và tự nguyện tham gia. Việc này hợp pháp ở nước tôi.|Có thể dùng: {n} CROWN (CROWN quà tặng không tính)|Nạp|Bạn đã đăng ký · phí {fee} CROWN|Tôi có mặt|✓ Đã xác nhận|«Tôi có mặt» — 18:30 đến 18:55 giờ Moskva|Rút lui và nhận lại phí|Luật|Ba giải: phí 10, 50 hoặc 200 CROWN — chọn một.|Bấm «Tôi có mặt» từ 18:30 đến 18:55. Không bấm — bị loại, phí được hoàn.|Dưới 8 người xác nhận — giải bị hủy, hoàn đủ phí.|Hệ Thụy Sĩ 4–5 vòng, sau đó loại trực tiếp top-8. Mỗi trận là đấu Giải Vương Miện, thắng 2 hiệp.|Không vào trận trong 3 phút — thua kỹ thuật.|Quỹ = phí − 5%. Giải: nhất 50%, nhì 30%, ba 20%, vào số dư ngay.|Trận của bạn · {r}: gặp {name}|Chơi|Đợi các trận khác xong|Bảng xếp hạng|Vòng loại trực tiếp|vòng {n}|Tứ kết|Bán kết|Chung kết|Hạng ba|Giải thưởng|Đã hủy: dưới 8 xác nhận. Đã hoàn phí.|điểm|Đang xác nhận|Đang thi đấu|Giải đã kết thúc|Chỉ đăng ký qua Telegram.|Sắp mở|Không đủ CROWN rút được|Đã có người chơi dùng ví này|Bạn đã đăng ký|Đã đóng đăng ký|Đánh dấu ô 18+|còn {s} giây|thắng|thua|hòa|Kết quả giải trước|vắng mặt|Chưa có ai|ng|g|ph",
zh: "周六锦标赛|周六锦标赛 · 报名|周六 19:00(莫斯科时间)|{t}后|报名费|奖池|玩家|支付 {fee} CROWN 报名|我已满18岁。我明白CROWN报名费可能损失,自愿参加。这在我所在国家合法。|可用:{n} CROWN(赠送CROWN不计)|充值|已报名 · 报名费 {fee} CROWN|我在|✓ 已确认参赛|「我在」— 莫斯科时间 18:30–18:55|退出并退还报名费|规则|三场比赛:报名费 10、50 或 200 CROWN — 选其一。|18:30–18:55 点击「我在」。未点击则淘汰,报名费退还。|确认不足 8 人 — 比赛取消,报名费全额退还。|瑞士制 4–5 轮,之后前 8 名淘汰赛。每局为王冠锦标赛对决,先赢 2 回合。|3 分钟内未到场 — 判负。|奖池 = 报名费 − 5%。奖金:第一 50%,第二 30%,第三 20%,直接到余额。|你的对局 · {r}:对手 {name}|开始|等待其他对局结束|积分榜|淘汰赛|第 {n} 轮|四分之一决赛|半决赛|决赛|季军赛|奖金|已取消:确认不足 8 人。报名费已退还。|分|确认中|比赛进行中|比赛结束|仅限通过 Telegram 报名。|即将开放|可提现 CROWN 不足|该钱包的玩家已报名|你已报名|报名已截止|请勾选 18+|剩余 {s} 秒|胜|负|平|上次比赛结果|未到场|暂无|天|小时|分",
};
const tg = window.Telegram && window.Telegram.WebApp;
// дата старта берётся из события (12.12: бывают переносы с субботы)
const dateMsk = (ms) => { try { return new Intl.DateTimeFormat(lang, {day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow"}).format(ms).replace(/\s+(в|о|at|um|à|a|em|alle)\s+(?=\d)/i, " \u00b7 ") + "\u00a0" + (lang === "ru" || lang === "uk" ? "МСК" : "MSK"); } catch (e) { return "19:00 MSK"; } };
const lang = ((tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || "ru").slice(0, 2);
// 08.12: турнир покерный — эти строки заменяют прежние (title plaque r4 r5 yourGame waitNext table bracket round qf sf bronze pts)
const PK = "title plaque r4 r5 yourGame waitNext table bracket round qf sf bronze pts".split(" ");
const P = {
ru: "Покерный турнир|Покерный турнир · записаться|Покер, техасский холдем: у всех по 1500 турнирных фишек, столы по 6, блайнды растут каждые 10 минут. Играем, пока не останется один.|Отошёл или не пришёл — карты сбрасываются сами, фишки уходят на блайнды. Вернуться за стол можно в любой момент.|Твой стол №{r}|Осталось игроков: {n} из {m}|Фишки|Выбывшие|Уровень {n} · блайнды {b}|следующий через {t}|Ты выбыл: {n} место|Фишки турнирные: CROWN — только взнос и призы.|фишек",
en: "Poker Tournament|Poker Tournament · sign up|Texas Hold'em: everyone starts with 1,500 tournament chips, tables of 6, blinds go up every 10 minutes. We play until one is left.|Away or not there — your cards fold automatically and your chips go to the blinds. You can return to the table any time.|Your table #{r}|Players left: {n} of {m}|Chips|Eliminated|Level {n} · blinds {b}|next in {t}|You're out: place {n}|Chips are tournament-only: CROWN is just the entry and the prizes.|chips",
uk: "Покерний турнір|Покерний турнір · записатися|Техаський холдем: у всіх по 1500 турнірних фішок, столи по 6, блайнди ростуть кожні 10 хвилин. Граємо, доки не залишиться один.|Відійшов або не прийшов — карти скидаються самі, фішки йдуть на блайнди. Повернутися за стіл можна будь-коли.|Твій стіл №{r}|Залишилось гравців: {n} з {m}|Фішки|Вибули|Рівень {n} · блайнди {b}|наступний через {t}|Ти вибув: {n} місце|Фішки турнірні: CROWN — лише внесок і призи.|фішок",
de: "Pokerturnier|Pokerturnier · anmelden|Texas Hold'em: alle starten mit 1.500 Turnierchips, Tische zu 6, Blinds steigen alle 10 Minuten. Gespielt wird, bis einer übrig ist.|Weg oder nicht da — deine Karten werden automatisch gefoldet, die Chips gehen an die Blinds. Du kannst jederzeit zurück an den Tisch.|Dein Tisch Nr. {r}|Übrige Spieler: {n} von {m}|Chips|Ausgeschieden|Level {n} · Blinds {b}|nächstes in {t}|Du bist raus: Platz {n}|Turnierchips: CROWN nur für Einsatz und Preise.|Chips",
es: "Torneo de póker|Torneo de póker · inscribirse|Texas Hold'em: todos empiezan con 1500 fichas de torneo, mesas de 6, las ciegas suben cada 10 minutos. Se juega hasta que quede uno.|Si te ausentas o no llegas, tus cartas se tiran solas y tus fichas van a las ciegas. Puedes volver a la mesa cuando quieras.|Tu mesa n.º {r}|Quedan jugadores: {n} de {m}|Fichas|Eliminados|Nivel {n} · ciegas {b}|siguiente en {t}|Has quedado fuera: puesto {n}|Fichas de torneo: CROWN solo es la entrada y los premios.|fichas",
pt: "Torneio de pôquer|Torneio de pôquer · inscrever-se|Texas Hold'em: todos começam com 1.500 fichas de torneio, mesas de 6, os blinds sobem a cada 10 minutos. Joga-se até sobrar um.|Ausente ou não chegou — suas cartas são descartadas sozinhas e as fichas vão para os blinds. Você pode voltar à mesa a qualquer momento.|Sua mesa nº {r}|Jogadores restantes: {n} de {m}|Fichas|Eliminados|Nível {n} · blinds {b}|próximo em {t}|Você saiu: {n}º lugar|Fichas de torneio: CROWN é só a entrada e os prêmios.|fichas",
tr: "Poker Turnuvası|Poker turnuvası · kaydol|Texas Hold'em: herkes 1.500 turnuva fişiyle başlar, 6 kişilik masalar, blind'lar her 10 dakikada artar. Tek kişi kalana kadar oynanır.|Yoksan ya da gelmediysen kartların otomatik atılır, fişlerin blind'lara gider. Masaya istediğin zaman dönebilirsin.|Masan No. {r}|Kalan oyuncu: {n} / {m}|Fişler|Elenenler|Seviye {n} · blind {b}|sonraki {t} sonra|Elendin: {n}. sıra|Fişler turnuvaya özel: CROWN sadece giriş ve ödüller.|fiş",
ar: "بطولة البوكر|بطولة البوكر · سجّل|تكساس هولدم: يبدأ الجميع بـ1500 رقاقة بطولة، طاولات من 6، والرهانات العمياء ترتفع كل 10 دقائق. نلعب حتى يبقى لاعب واحد.|إن غبت أو لم تحضر تُطوى أوراقك تلقائيًا وتذهب رقاقاتك إلى الرهانات العمياء. يمكنك العودة إلى الطاولة في أي وقت.|طاولتك رقم {r}|اللاعبون المتبقون: {n} من {m}|الرقاقات|الخارجون|المستوى {n} · الرهانات {b}|التالي بعد {t}|خرجت: المركز {n}|رقاقات البطولة فقط: CROWN للرسوم والجوائز فقط.|رقاقة",
hi: "पोकर टूर्नामेंट|पोकर टूर्नामेंट · नाम लिखाएँ|टेक्सास होल्डेम: सबको 1500 टूर्नामेंट चिप्स, 6 की टेबल, ब्लाइंड हर 10 मिनट बढ़ते हैं। एक बचने तक खेल।|दूर हैं या नहीं आए — पत्ते अपने-आप फोल्ड, चिप्स ब्लाइंड में जाते हैं। टेबल पर कभी भी लौट सकते हैं।|आपकी टेबल नं. {r}|बचे खिलाड़ी: {m} में से {n}|चिप्स|बाहर हुए|लेवल {n} · ब्लाइंड {b}|अगला {t} में|आप बाहर: {n} स्थान|चिप्स सिर्फ़ टूर्नामेंट के: CROWN सिर्फ़ एंट्री और इनाम।|चिप्स",
id: "Turnamen Poker|Turnamen poker · daftar|Texas Hold'em: semua mulai dengan 1.500 chip turnamen, meja isi 6, blind naik tiap 10 menit. Main sampai tersisa satu.|Pergi atau tidak datang — kartumu otomatis fold, chip habis ke blind. Kamu bisa kembali ke meja kapan saja.|Mejamu No. {r}|Pemain tersisa: {n} dari {m}|Chip|Tersingkir|Level {n} · blind {b}|berikutnya dalam {t}|Kamu tersingkir: peringkat {n}|Chip hanya untuk turnamen: CROWN hanya biaya masuk dan hadiah.|chip",
ja: "ポーカートーナメント|ポーカートーナメント・参加登録|テキサスホールデム:全員1500チップでスタート、6人卓、ブラインドは10分ごとに上昇。最後の1人まで。|離席・不在なら自動でフォールド、チップはブラインドで減ります。いつでも卓に戻れます。|あなたの卓 No.{r}|残り {n}/{m} 人|チップ|脱落|レベル{n}・ブラインド {b}|次まで {t}|脱落:{n}位|チップは大会専用:CROWNは参加費と賞金のみ。|チップ",
ko: "포커 토너먼트|포커 토너먼트 · 참가 신청|텍사스 홀덤: 모두 1500 토너먼트 칩으로 시작, 6인 테이블, 블라인드는 10분마다 상승. 한 명 남을 때까지.|자리를 비우거나 안 오면 카드가 자동 폴드되고 칩은 블라인드로 나갑니다. 언제든 테이블로 돌아올 수 있어요.|내 테이블 {r}번|남은 플레이어: {m}명 중 {n}명|칩|탈락|레벨 {n} · 블라인드 {b}|다음까지 {t}|탈락: {n}위|토너먼트 전용 칩: CROWN은 참가비와 상금뿐.|칩",
vi: "Giải poker|Giải poker · đăng ký|Texas Hold'em: mỗi người 1.500 chip giải đấu, bàn 6 người, blind tăng mỗi 10 phút. Chơi đến khi còn một người.|Vắng mặt hay không đến — bài tự bỏ, chip mất dần vào blind. Bạn có thể quay lại bàn bất cứ lúc nào.|Bàn của bạn số {r}|Còn lại: {n}/{m} người|Chip|Bị loại|Cấp {n} · blind {b}|cấp sau sau {t}|Bạn bị loại: hạng {n}|Chip chỉ dùng trong giải: CROWN chỉ là phí vào và giải thưởng.|chip",
zh: "扑克锦标赛|扑克锦标赛 · 报名|德州扑克:每人1500枚锦标赛筹码,6人一桌,盲注每10分钟上涨,打到只剩一人。|离开或未到场 — 自动弃牌,筹码被盲注消耗。随时可以回到牌桌。|你的牌桌 {r} 号|剩余玩家:{n}/{m}|筹码|已淘汰|第 {n} 级 · 盲注 {b}|{t}后升级|你已出局:第 {n} 名|筹码仅限比赛:CROWN 只是报名费和奖金。|筹码",
};
const D = {}; const src = (L[lang] || L.ru).split("|"), ru = L.ru.split("|");
K.forEach((k, i) => D[k] = src[i] || ru[i]);
{ const ps = (P[lang] || P.ru).split("|"), pr = P.ru.split("|"); PK.forEach((k, i) => D[k] = ps[i] || pr[i]); }
// 11.12: ОДИН турнир (вход 50), ребаи, аддон, GTD 10 000, призы по таблице — тексты правил для всех языков (ru/uk по-русски, остальные по-английски)
const RU2 = lang === "ru" || lang === "uk", X = (a, b) => (RU2 ? a : b);
Object.assign(D, {
  r1: X("Один вход — 200 CROWN. Старт {date}. Техасский холдем, столы до 8 игроков, стартовый стек 10 000 фишек.", "One entry: 200 CROWN. Starts {date}. Texas Hold'em, tables of up to 8, starting stack 10,000 chips."),
  r2: X("Записаться можно сразу с оплатой 200 CROWN (взнос списывается сразу, до старта можно отменить запись с полным возвратом) или бесплатной предзаписью: тогда с {c1} до {c2} МСК нажми «Я здесь» и спишется взнос 200 CROWN. Не нажал — ничего не списывается, ты не играешь. Меньше {min} подтвердивших — турнир отменяется, взносы возвращаются.", "You can register and pay the 200 CROWN entry right away (cancel before the start for a full refund) or pre-register free: then between {c1} and {c2} Moscow time tap “I'm here” and the entry is taken. If you don't, nothing is charged and you don't play. Fewer than {min} confirmed: cancelled, entries refunded."),
  r3: X("Первый час (до конца 5-го уровня) — поздняя регистрация и ребаи без ограничения: ребай 200 CROWN = +10 000 фишек, если у тебя не больше стартового стека или ты вылетел; двойной ребай 400 CROWN = +20 000 — только вместо вылета.", "First hour (to the end of level 5): late registration and unlimited rebuys. Rebuy 200 CROWN = +10,000 chips when your stack is at most the starting stack or you bust; double rebuy 400 CROWN = +20,000, only instead of busting."),
  r4: X("После часа — перерыв 5 минут и аддон один раз: 200 CROWN = +15 000 фишек. Дальше докупиться нельзя.", "After the hour: a 5-minute break and a one-time add-on: 200 CROWN = +15,000 chips. No buying after that."),
  r5: X("Блайнды растут каждые 12 минут (50/100, 75/150, 100/200 …), игра примерно 3–4 часа.", "Blinds go up every 12 minutes (50/100, 75/150, 100/200 …); about 3–4 hours of play."),
  r6: X("Гарантированный фонд {gtd} CROWN: если сбор (взносы + ребаи + аддоны) меньше, остальное добавляет организатор; если больше — весь сбор идёт в призы. Комиссии нет. Призы получает около 13% игроков, не меньше трёх мест, по таблице ниже, сразу на баланс.", "Guaranteed prize pool {gtd} CROWN: if entries + rebuys + add-ons come to less, the organiser adds the rest; if more, the whole pool is paid out. No rake. About 13% of players are paid (at least three places) per the table below, straight to your balance."),
  bronze: X("Не пришёл или отошёл — карты сбрасываются сами, фишки уходят на блайнды.", "Away or not there: your cards fold automatically and your chips go to the blinds."),
  e_busy_or_unrefunded: "…", e_closed: X("Закрыто", "Closed"),
  preIn: X("Ты в предзаписи · взнос {fee} CROWN спишется при «Я здесь»", "You are pre-registered · the {fee} CROWN entry is taken when you tap “I'm here”"),
  preJoin: X("Записаться бесплатно (взнос при старте)", "Pre-register free (entry at start)"),
  hereWhen: X("«Я здесь» — с {c1} до {c2} МСК: тогда спишется взнос. Не нажал — ничего не списывается.", "“I'm here” — from {c1} to {c2} Moscow time: the entry is taken then. If you don't tap, nothing is charged."),
  what: X("CROWN — игровая монета Crown Cards. На вход нужно 200 CROWN, на ребай 200 (двойной 400), на аддон 200.", "CROWN is the in-game coin of Crown Cards. You need 200 CROWN to enter, 200 per rebuy (400 for a double), 200 for the add-on."),
  buy: X("Купить CROWN за GRAM", "Buy CROWN with GRAM"),
  approx: X("Вход 200 CROWN ≈ {g} GRAM по текущему курсу. Предлагаем {need} CROWN: хватит на вход с запасом.", "A 200 CROWN entry ≈ {g} GRAM at the current rate. We suggest {need} CROWN: enough for the entry with a little spare."),
  payJoin: X("Записаться — {fee} CROWN", "Register — {fee} CROWN"),
  payPre: X("Оплатить {fee} CROWN сейчас", "Pay {fee} CROWN now"),
  preLink: X("Записаться без оплаты (оплатить в {c1})", "Register without paying (pay at {c1})"),
  paidIn: X("✓ Ты записан. Взнос {fee} CROWN оплачен, участие подтверждено", "✓ You are registered. The {fee} CROWN entry is paid, participation confirmed"),
  cancelReg: X("Отменить запись (вернём {fee} CROWN)", "Cancel registration (refund {fee} CROWN)"),
  needMore: X("Не хватает CROWN: нужно {fee}, у тебя {n}. Купи за GRAM — и вернёшься сюда.", "Not enough CROWN: need {fee}, you have {n}. Buy with GRAM and you will come back here."),
  regN: X("Игроков записано: {n}", "Players registered: {n}"),
  gtdLine: X("Гарантия {gtd} CROWN · Вход {fee} CROWN", "Guarantee {gtd} CROWN · Entry {fee} CROWN"),
  paidOf: X("оплатили взнос: {n}", "entry paid: {n}"),
  soon: X("Следующий турнир объявим позже", "The next tournament will be announced later"),
});
const TAVERN = (location.pathname.match(/^\/play\/(stage-[a-z0-9]+)\//) || [])[1] ? `/play/${location.pathname.split("/")[2]}/tavern/` : "/play/tavern-po4zvhf6/";
const hmMsk = (ms) => new Intl.DateTimeFormat("ru", {hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow"}).format(ms);
const t = (k, v) => { let s = D[k] || k; if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]); if (V && V.ev) s = s.replace(/\{c1\}/g, hmMsk(V.ev.checkFrom)).replace(/\{c2\}/g, hmMsk(V.ev.checkTo)); return s; };
const STAGE = (location.pathname.match(/^\/play\/(stage-[a-z0-9]+)\//) || [])[1];
const MAIN = STAGE ? `/play/cc-${STAGE}.html` : "/play/";
const HASH = location.hash;
const guest = () => { let g = localStorage.getItem("cc_guest") || ""; if (!g) { g = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("cc_guest", g); } return g; };
async function api(p, body) {
  try {
    const r = await fetch("/api/sat" + p, {method: body ? "POST" : "GET", headers: {"Content-Type": "application/json", "X-Tg-Init": (tg && tg.initData) || "", "X-Guest": guest(), "X-Lang": lang}, body: body ? JSON.stringify(body) : undefined});
    return await r.json();
  } catch (e) { return null; }
}
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const plc = n => (RU2 ? (n % 10 === 1 && n % 100 !== 11 ? "место" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "места" : "мест") : "places");
const fmt = n => Number(n || 0).toLocaleString(document.documentElement.lang || "ru");
function until(ms) {
  const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  return d ? `${d}${t("d")} ${h}${t("h")}` : h ? `${h}${t("h")} ${mm}${t("m")}` : `${mm} ${t("m")}`;
}

let V = null, tab = 0, poll = 0, adult = false, busy = false, testWas = "";
D.e_few = "Нужно хотя бы двое"; D.e_not_in = "Ты не сидишь за столом";
const plaque = el("button", "satPlaque");
plaque.innerHTML = "<b></b><i></i>";
plaque.onclick = () => open();
document.body.appendChild(plaque);
const scr = el("section", "satScr"); scr.hidden = true;
document.body.appendChild(scr);

function hallOk() { const h = window.__hall, hall = document.getElementById("hall"); return h && !h.zoomed && !(hall && hall.classList.contains("menu")); }   // 12.12: плашка турнира на всех столах зала
function drawPlaque() {
  const res = V && V.ev.none && results();   // 23.12: турнир прошёл, следующего нет — плашка ведёт к итогам
  const show = V && (!V.ev.none || res) && (STAGE || (V.mode !== "off" && (V.open || V.me || res))) && hallOk() && scr.hidden;   // на стейдже плашку видят все
  plaque.hidden = !show;
  if (!show) return;
  if (res) { plaque.firstChild.textContent = "🏆 " + window.TourFx.t("resT"); plaque.lastChild.textContent = dayOf(res.id); plaque.classList.remove("hot"); return; }
  plaque.firstChild.textContent = "🏆 " + t(V.me ? "title" : "plaque");
  const ph = V.ev.phase;
  plaque.lastChild.textContent = ph === "run" ? t("live") : ph === "checkin" ? t("checkin") + " · " + t("in", {t: until(V.ev.checkTo - V.now)}) : dateMsk(V.ev.start) + " · " + t("in", {t: until(V.ev.start - V.now)});
  plaque.classList.toggle("hot", ph === "checkin" && V.me && !V.me.here);
}
// кнопка в панели стола Турнира
new MutationObserver(() => {
  const box = document.getElementById("modes"), h = window.__hall;
  if (!box || !h || h.TABLES[h.idx].id !== "poker" || box.querySelector(".satBtn") || !V || (!STAGE && (V.mode === "off" || !(V.open || V.me)))) return;
  const b = el("button", "btn satBtn", "🏆 " + t("title")); b.onclick = () => { h.closeSheet(); open(); }; box.prepend(b);
}).observe(document.getElementById("modes") || document.body, {childList: true});

// 23.12: итоги последнего турнира — текущего (если уже окончен) или прошлого
function results() {
  if (!V || !window.TourFx) return null;
  const pick = (ev, id) => { const tr = ev && ev.find((x) => x.status === "done" && x.prizes && x.prizes.length); return tr ? {id, tr} : null; };
  return pick(V.tiers, V.ev.id) || (V.last ? pick(V.last.tiers, V.last.id) : null);
}
const dayOf = (id) => { try { return new Intl.DateTimeFormat(lang, {day: "numeric", month: "long", timeZone: "UTC"}).format(new Date(id + "T12:00:00Z")); } catch (e) { return id; } };
function resultsBox(r, all) {
  const F = window.TourFx, box = el("div", "satRes"), mine = r.tr.out.find((x) => x.me);
  box.append(el("h3", null, F.t("resT")), el("p", "satResDay", dayOf(r.id) + (r.tr.n ? " · " + t("players") + ": " + r.tr.n : "")), F.podium(r.tr.prizes));
  const you = F.t("you");
  if (mine) box.append(el("p", "satResMine", mine.place === 1 ? F.t("winS") : you.charAt(0).toUpperCase() + you.slice(1) + " — " + F.t("place", {n: mine.place})));
  if (all && r.tr.out.length > 3) {
    const s = el("div", "satSec"); s.append(el("h3", null, F.t("all")));
    r.tr.out.forEach((x) => { const pz = r.tr.prizes.find((p) => p.place === x.place); s.append(row(x.place + ". " + x.name, pz && pz.amt ? fmt(pz.amt) + " CROWN" : "", x.me)); });
    box.append(s);
  }
  return box;
}

let lastJ = "";
// 23.12: пересадили во время турнира, а страница стола выбросила в зал — сразу ведём за новый стол.
// Если игрок вышел сам, его последний стол и есть нынешний — не трогаем.
let followed = false;
function followMoved(v) {
  if (followed || !v || !Array.isArray(v.tiers)) return;
  try {
    const ref = new URL(document.referrer);
    if (ref.origin !== location.origin || !ref.pathname.includes("/tavern")) return;
    const from = (localStorage.getItem("cc_last_table") || "").toUpperCase();   // пусто — страница стола открыта до правки, ведём за стол один раз
    const tr = v.tiers.find(x => x.myTable && x.status === "poker");
    if (!tr || String(tr.myTable.code).toUpperCase() === from) return;
    followed = true; localStorage.setItem("cc_last_table", String(tr.myTable.code).toUpperCase()); location.replace(TAVERN + "?online=poker&join=" + tr.myTable.code + HASH);
  } catch (e) {}
}
async function refresh() {
  const v = await api("/"); if (!v || !v.ev) return;
  const j = JSON.stringify({...v, now: 0}), changed = j !== lastJ; lastJ = j;
  V = v; followMoved(V); V.skew = Date.now() - v.now;
  try { if (window.TourFx) window.TourFx.fromSat(V); } catch (e) {}   // 23.12: финальный стол, призы, вылет, победа (tour-fx.js)
  if (!scr.hidden && changed) draw();   // перерисовка только при изменениях: не сбивать прокрутку и галочку
  drawPlaque();
}
setInterval(drawPlaque, 700);
setInterval(() => { if (scr.hidden) refresh(); }, 60000);
const RTCODE = new URLSearchParams(location.search).get("rt");
// 20.12 (срочная правка): ссылка t.me/CrownCards_game?startapp=sat открывает экран турнира сразу. Параметр берём из ?sat=1, из Telegram WebApp (start_param) и из адреса (tgWebAppStartParam / start_param в hash).
const startSat = () => {
  if (new URLSearchParams(location.search).get("sat")) return true;
  let sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || new URLSearchParams(location.search).get("tgWebAppStartParam") || "";
  if (!sp) { const m = /start_param%3D([^%&]+)/.exec(location.hash) || /[#&]tgWebAppStartParam=([^&]+)/.exec(location.hash); if (m) { try { sp = decodeURIComponent(m[1]); } catch (e) {} } }
  if (!/^sat$/i.test(sp)) return false;
  try { if (sessionStorage.getItem("sat.sp.done")) return false; sessionStorage.setItem("sat.sp.done", "1"); } catch (e) {}   // iPhone помнит параметр всю сессию: открываем один раз
  return true;
};
(RTCODE ? api("/rt/enter", {code: RTCODE}) : Promise.resolve()).then(refresh).then(() => { if (startSat() || RTCODE) open(); });

function open() {
  scr.hidden = false; plaque.hidden = true;
  if (V && V.me) tab = V.fees.indexOf(V.me.fee);
  draw(); refresh(); loadInfo();
  clearInterval(poll); poll = setInterval(refresh, 5000);
}
let INFO = null;
function loadInfo() {
  fetch("/api/crownpay/info", {headers: {"X-Tg-Init": (tg && tg.initData) || "", "X-Guest": guest(), "X-Lang": lang}}).then(r => r.json()).then(j => { if (j && j.rate) { INFO = j; if (!scr.hidden) draw(); } }).catch(() => {});
}
// новичок без CROWN: что это за монета, сколько нужно на вход и кнопка «Купить за GRAM» (готовое окно пополнения игры, возвращает сюда)
function buyBlock(box, tr) {
  box.append(el("p", "satNote", t("what")));
  if (V.free >= tr.fee || !V.tg) return;
  const min = (INFO && INFO.min) || 10, need = Math.max(min, Math.ceil(tr.fee * 11 / 10) - Math.floor(V.free));
  if (INFO && INFO.rate > 0) { const g = tr.fee / INFO.rate; box.append(el("p", "satNote", t("approx", {g: g.toFixed(g < 1 ? 3 : 2), need}))); }
  const b = el("button", "btn satBig", t("buy")); b.onclick = () => location.href = MAIN + "?menu=topup&need=" + need + "&for=sat" + HASH; box.append(b);
}
function close() { scr.hidden = true; clearInterval(poll); drawPlaque(); }

async function act(p, body) {
  if (busy) return; busy = true;
  const j = await api(p, body); busy = false;
  if (j && j.ev) { V = j; draw(); try { if (tgAtLeast()) tg.HapticFeedback.notificationOccurred("success"); } catch (e) {} }
  else toast(j && j.error ? t("e_" + j.error) : "…");
}
const tgAtLeast = () => { try { return tg && tg.isVersionAtLeast("6.1"); } catch (e) { return false; } };
function toast(s) { const n = el("div", "satToast", s); scr.appendChild(n); setTimeout(() => n.remove(), 2600); }

function draw() {
  const keep = scr.scrollTop;
  requestAnimationFrame(() => scr.scrollTop = keep);
  scr.textContent = "";
  const top = el("header", "satTop");
  top.append(el("h2", null, "🏆 " + t("title")));
  const x = el("button", "satX", "✕"); x.onclick = close; top.append(x);
  scr.append(top);
  if (!V) return;
  const ph = V.ev.phase, now = Date.now() - (V.skew || 0);
  const when = el("p", "satWhen");
  when.textContent = V.ev.none ? t("soon") : ph === "run" ? t("live") : ph === "checkin" ? t("checkin") + " · " + t("in", {t: until(V.ev.checkTo - now)}) : dateMsk(V.ev.start) + " · " + t("in", {t: until(V.ev.start - now)});
  const heroOn = !V.ev.none && (ph === "reg" || ph === "checkin" || ph === "locked") && V.tiers.length;
  if (heroOn) {
    const T0 = V.tiers[0], hero = el("div", "satHero");
    hero.append(el("div", "satHeroDate", dateMsk(V.ev.start)), el("div", "satHeroIn", ph === "checkin" ? t("checkin") + " · " + t("in", {t: until(V.ev.checkTo - now)}) : t("in", {t: until(V.ev.start - now)})),
      el("div", "satHeroRow", ((T0.fund || 0) > (T0.gtd || V.gtd || 0)) ? X("Призовой фонд сейчас: " + fmt(T0.fund) + " CROWN", "Prize pool now: " + fmt(T0.fund) + " CROWN") : X("Гарантия " + fmt(T0.gtd || V.gtd) + " CROWN", "Guarantee " + fmt(T0.gtd || V.gtd) + " CROWN")), el("div", "satHeroFee", X("Вход " + T0.fee + " CROWN", "Entry " + T0.fee + " CROWN")), el("div", "satHeroN", t("regN", {n: T0.n})));
    if (T0.n > T0.nPaid) hero.append(el("div", "satHeroSub", t("paidOf", {n: T0.nPaid})));
    scr.append(hero);
  } else scr.append(when);
  const RES = results();
  // тест втроём (Олег 08.12): только для своих, бесплатно — сели, нажали «Начать», всех сажает за покерный стол
  if (V.test) {
    const T = V.test, tb = el("div", "satGame"), meIn = T.players.some(p => p.me);
    tb.append(el("b", null, "🧪 Тестовый турнир — бесплатно, без CROWN, с ботами, всё быстро (видят только свои)"));
    if (T.status === "reg") {
      const b = el("button", "btn satBig", "▶ Сесть и играть (3 бота)"); b.onclick = () => { testWas = "reg"; act("/test/sit", {}); }; tb.append(b);
      const bm = el("button", "btn satBig", "🧪 MTT: 20 ботов (3 стола)"); bm.onclick = () => { testWas = "reg"; act("/test/sit", {mtt: true}); }; tb.append(bm);
      tb.append(el("i", null, "Старт сразу. Ход — 10 с, блайнды растут каждую минуту, турнир на 5–10 минут."));
    } else if (T.status === "poker" && T.level) {
      tb.append(el("i", null, "Уровень " + T.level.n + " · блайнды " + T.level.sb + "/" + T.level.bb + " (растут каждые " + (T.levelSec || 60) + " с) · осталось " + T.left + " из " + T.total));
      if (T.myTable) {
        const go = () => location.href = TAVERN + "?online=poker&join=" + T.myTable.code + HASH;
        const b = el("button", "btn satBig", "Играть — стол " + T.myTable.no); b.onclick = go; tb.append(b);
        if (testWas === "reg") { testWas = "poker"; go(); }   // только что начали — сразу за стол
      } else if (T.myPlace) tb.append(el("i", null, "Ты выбыл: " + T.myPlace + " место"));
      if (T.mtt) { const lb = el("button", "btn satBig", "Лобби турнира (столы, игроки, призы)"); lb.onclick = () => location.href = TAVERN + "mtt.html?tid=test" + HASH; tb.append(lb); }
      const rb = el("button", "btn", "Пересоздать тест"); rb.onclick = () => act("/test/reset", {}); tb.append(rb);
    } else if (T.status === "done") {
      tb.append(el("i", null, "Итог: " + T.out.slice(0, 3).map(o => o.place + ". " + o.name).join(" · ")));
      if (window.TourFx && T.prizes && T.prizes.length) tb.append(window.TourFx.podium(T.prizes));
      const b = el("button", "btn satBig", "Новый тест"); b.onclick = () => { testWas = "reg"; act("/test/sit", {}); }; tb.append(b);
    }
    scr.append(tb);
  }
  // закрытый тест с реальными CROWN (11.12): по ссылке с кодом, всё потраченное вернём
  if (V.rt && (RTCODE || V.mode !== "on" || V.rt.held > 0)) {
    const R = V.rt, rb = el("div", "satGame"), meIn = R.players.some(p => p.me);
    rb.append(el("b", null, "🧪 " + X("Закрытый тест · реальные CROWN, всё потраченное вернём после теста", "Closed test · real CROWN, everything spent is refunded after the test")));
    rb.append(el("i", null, X("Правила как в турнире, время сжато: ребаи и поздний вход " + R.cfg.lateMin + " мин, уровни по " + R.cfg.levelMin + " мин, гарантия условная " + R.cfg.gtd + ". Призы в тесте не выплачиваются.", "Tournament rules, compressed time: rebuys and late entry " + R.cfg.lateMin + " min, " + R.cfg.levelMin + "-min levels, nominal guarantee " + R.cfg.gtd + ". No prizes are paid in the test.")));
    if (R.status === "reg") {
      rb.append(el("i", null, t("players") + ": " + R.players.map(p => p.name).join(", ") + (R.startAt ? " · " + X("старт ", "start ") + new Date(R.startAt).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"}) : "")));
      if (!meIn) {
        const lab = el("label", "sat18"), cb = el("input"); cb.type = "checkbox";
        const jb = el("button", "btn satBig", t("join", {fee: R.cfg.fee})); jb.disabled = true;
        cb.onchange = () => { jb.disabled = !cb.checked || R.cfg.free < R.cfg.fee; };
        lab.append(cb, el("span", null, t("adult"))); rb.append(lab);
        jb.onclick = () => act("/rt/join", {adult: true}); rb.append(jb);
        if (R.cfg.free < R.cfg.fee) { const b = el("button", "btn plain", t("topup")); b.onclick = () => location.href = MAIN + "?menu=topup" + HASH; rb.append(b); }
      } else { const b = el("button", "btn plain", t("leave")); b.onclick = () => act("/rt/leave", {}); rb.append(b); }
      if (R.admin) { const b = el("button", "btn satBig", X("▶ Старт теста сейчас", "▶ Start the test now")); b.onclick = () => act("/rt/start", {}); rb.append(b); }
    } else if (R.status === "poker") {
      if (R.level) rb.append(el("i", null, X("Уровень ", "Level ") + R.level.n + " · " + R.level.sb + "/" + R.level.bb + " · " + X("осталось ", "left ") + R.left + X(" из ", " of ") + R.total));
      if (R.myTable) { const b = el("button", "btn satBig", t("play") + " · " + X("стол ", "table ") + R.myTable.no); b.onclick = () => location.href = TAVERN + "?online=poker&join=" + R.myTable.code + HASH; rb.append(b); }
      const lb = el("button", "btn satBig", X("Лобби теста (ребай, аддон, столы)", "Test lobby (rebuy, add-on, tables)")); lb.onclick = () => location.href = TAVERN + "mtt.html?tid=rt" + HASH; rb.append(lb);
      if (R.admin) { const b = el("button", "btn plain", X("Остановить тест", "Abort test")); b.onclick = () => act("/rt/abort", {}); rb.append(b); }
    } else rb.append(el("i", null, X("Тест окончен. Всё списанное в тесте вернём на баланс. У тебя к возврату: ", "The test is over. Everything spent will be refunded. To be refunded to you: ") + fmt(R.held) + " CROWN"));
    scr.append(rb);
  }
  const past = RES && !V.ev.none && RES.id !== V.ev.id;   // открыта запись на новый турнир: прошлые итоги ниже кнопок записи, не над ними
  if (RES && !past) { const rb = resultsBox(RES, V.ev.none); scr.append(rb); if (V.ev.none) return; }   // следующего турнира нет — на экране только итоги и таблица мест
  // уровни
  const tabs = el("div", "satTabs");
  V.tiers.forEach((tr, i) => {
    const b = el("button", i === tab ? "on" : "");
    b.innerHTML = `<b>${tr.fee} CROWN</b><i></i>`;
    b.lastChild.textContent = `${t("players")}: ${tr.n} · ${t("fund")}: ${fmt(tr.fund)}`;
    if (V.me && V.me.fee === tr.fee) b.classList.add("mine");
    b.onclick = () => { tab = i; draw(); };
    tabs.append(b);
  });
  if (V.tiers.length > 1) scr.append(tabs);
  tab = Math.min(tab, V.tiers.length - 1); if (tab < 0) tab = 0;
  const tr = V.tiers[tab], box = el("div", "satBox");
  scr.append(box);
  const canReg = (ph === "reg" || ph === "checkin") && !V.ev.none;
  if (V.tiers.length === 1 && !heroOn) {
    const sm = el("div", "satGame"), g = tr.gtd || V.gtd || 0;
    sm.append(el("b", null, tr.fee + " CROWN · " + t("fund") + ": " + fmt(tr.fund) + " CROWN" + (g ? " (GTD " + fmt(g) + ")" : "")));
    sm.append(el("i", null, t("players") + ": " + tr.n));
    box.append(sm);
  }
  // запись / статус
  if (tr.status === "cancel") box.append(el("p", "satNote", t("cancelled").replace("8", V.min)));
  const canLeave = canReg || (ph === "locked" && now < V.ev.start);
  if (V.me && V.me.fee === tr.fee) {
    if (V.me.paid) {
      box.append(el("p", "satIn", t("paidIn", {fee: tr.fee})));
    } else {
      box.append(el("p", "satIn", t("preIn", {fee: tr.fee})));
      if (V.me.here) box.append(el("p", "satOk", t("hereOk")));
      else if (ph === "checkin") { const b = el("button", "btn satBig", t("here")); b.onclick = () => act("/here", {}); box.append(b); }
      else if (canReg) {
        if (V.free >= tr.fee) { const b = el("button", "btn satBig", t("payPre", {fee: tr.fee})); b.onclick = () => act("/join", {fee: tr.fee, adult: true, pay: true}); box.append(b); }
        else { box.append(el("p", "satNote", t("needMore", {fee: tr.fee, n: fmt(V.free)}))); buyBlock(box, tr); }
        box.append(el("p", "satNote", t("hereWhen")));
      }
    }
    if (canLeave) { const b = el("button", "btn plain", V.me.paid ? t("cancelReg", {fee: tr.fee}) : t("leave")); b.onclick = () => act("/leave", {}); box.append(b); }
  } else if (!V.me && canReg && V.open) {
    if (!V.tg) box.append(el("p", "satNote", t("notg")));
    else {
      { const gift = Math.max(0, Math.floor(V.crown != null ? V.crown : (V.total != null ? V.total : V.free)) - Math.floor(V.free));
        box.append(el("p", "satNote", gift > 0 ? t("avail", {n: fmt(V.free)}) : X("Твой баланс: " + fmt(V.free) + " CROWN", "Your balance: " + fmt(V.free) + " CROWN"))); }
      const enough = V.free >= tr.fee;
      const lab = el("label", "sat18"), cb = el("input"); cb.type = "checkbox"; cb.checked = adult;
      let jb = null, pb = null;
      const sync = () => { if (jb) jb.disabled = !adult; if (pb) pb.disabled = !adult; };
      cb.onchange = () => { adult = cb.checked; sync(); };
      lab.append(cb, el("span", null, t("adult"))); box.append(lab);
      if (enough) { jb = el("button", "btn satBig", t("payJoin", {fee: tr.fee})); jb.onclick = () => act("/join", {fee: tr.fee, adult: true, pay: true}); box.append(jb); }
      else { box.append(el("p", "satNote", t("needMore", {fee: tr.fee, n: fmt(V.free)}))); }
      buyBlock(box, tr);
      if (ph === "reg") { pb = el("button", "btn plain satLink", t("preLink")); pb.onclick = () => act("/join", {fee: tr.fee, adult: true}); box.append(pb); }
      sync();
    }
  } else if (!V.open && !V.me) box.append(el("p", "satNote", t("closed")));
  // покерный турнир идёт: уровень, сколько осталось, твой стол
  if (tr.status === "poker" && tr.level) {
    const g = el("div", "satGame");
    g.append(el("b", null, t("round", {n: tr.level.n, b: tr.level.sb + "/" + tr.level.bb})));
    if (tr.level.next) g.append(el("i", null, t("qf", {t: until(tr.level.next)})));
    g.append(el("i", null, t("waitNext", {n: tr.left, m: tr.total})));
    if (tr.myTable) {
      g.append(el("b", null, t("yourGame", {r: tr.myTable.no})));
      const b = el("button", "btn satBig", t("play")); b.onclick = () => location.href = TAVERN + "?online=poker&join=" + tr.myTable.code + HASH; g.append(b);
    } else if (tr.myPlace) g.append(el("b", null, t("sf", {n: tr.myPlace})));
    const lb = el("button", "btn satBig", X("Лобби: ребай и аддон", "Lobby: rebuy, add-on")); lb.onclick = () => location.href = TAVERN + "mtt.html?tid=" + tr.fee + HASH; g.append(lb);
    box.append(g);
  } else if (tr.myPlace && V.me && V.me.fee === tr.fee) box.append(el("p", "satIn", t("sf", {n: tr.myPlace})));
  if (past) box.append(resultsBox(RES, false));
  // призы
  const prz = tr.prizes && tr.prizes.length ? tr.prizes : null;
  const pb = el("div", "satSec"); pb.append(el("h3", null, t("prizes")));
  const MEDAL = ["🥇", "🥈", "🥉"];
  if (prz) prz.forEach(p => pb.append(row((MEDAL[p.place - 1] || p.place + ".") + " " + p.name, fmt(p.amt) + " CROWN", p.me)));
  else if (tr.plan) {
    pb.append(el("p", "satNote", X("Сейчас (" + Math.max(tr.n, 3) + " игроков, оплачивается " + tr.paid + " " + plc(tr.paid) + "). Итог зависит от числа игроков, ребаев и аддонов.", "Now (" + Math.max(tr.n, 3) + " players, " + tr.paid + " places paid). The final table depends on players, rebuys and add-ons.")));
    tr.plan.forEach(p => pb.append(row((MEDAL[p.place - 1] || p.place + ".") + " " + p.place + (RU2 ? " место · " : " · ") + p.pct + "%", fmt(p.amt) + " CROWN")));
    if (tr.paid > tr.plan.length) pb.append(el("p", "satNote", "… " + X("всего оплачивается " + tr.paid + " " + plc(tr.paid), tr.paid + " places paid in total")));
  } else tr.split.forEach((s, i) => pb.append(row(MEDAL[i] + " " + s + "%", fmt(Math.floor(tr.fund * s) / 100) + " CROWN")));
  box.append(pb);
  if (tr.cfg && tr.cfg.table && tr.status !== "done") {
    const tb = el("div", "satSec"); tb.append(el("h3", null, X("Сколько мест оплачивается", "Places paid by field size")));
    tr.cfg.table.forEach(x => { const ex = x.pct.reduce((a, b) => a + b, 0), rd = x.pct.map(v => Math.round(v)), okI = Math.abs(rd.reduce((a, b) => a + b, 0) - ex) < 0.5, ps = (okI ? rd : x.pct.map(v => Math.round(v * 10) / 10)).join(" / ") + "%" + (x.paid > x.pct.length ? " \u2026" : ""), r = el("div", "satTRow"); r.append(el("b", null, x.n + " " + X("игроков", "players") + " \u2192 " + x.paid + " " + plc(x.paid)), el("small", null, ps)); tb.append(r); });
    box.append(tb);
  }
  // фишки у оставшихся и выбывшие — или список записавшихся до старта
  if (tr.chips.length && tr.status === "poker") {
    const s = el("div", "satSec"); s.append(el("h3", null, t("table")));
    tr.chips.forEach((x, i) => s.append(row((i + 1) + ". " + x.name, fmt(x.chips) + " " + t("pts"), x.me)));
    box.append(s);
  }
  if (tr.out.length) {
    const s = el("div", "satSec"); s.append(el("h3", null, t("bracket")));
    tr.out.forEach(x => s.append(row(x.place + ". " + x.name, "", x.me)));
    box.append(s);
  }
  if (tr.status === "reg" || tr.status === "cancel" || tr.status === "empty") {
    const s = el("div", "satSec"); s.append(el("h3", null, t("players") + ": " + tr.n));
    if (!tr.players.length) s.append(el("p", "satNote", t("empty")));
    tr.players.forEach(p => s.append(row(p.name, p.here ? "✓" : "", p.me)));
    box.append(s);
  }
  // правила
  const rs = el("div", "satSec satRules"); rs.append(el("h3", null, t("rules")));
  ["r1", "r2", "r3", "r4", "r5", "r6", "bronze"].forEach(k => rs.append(el("p", null, t(k, {date: dateMsk(V.ev.start), min: V.min, gtd: fmt(V.gtd)}))));
  box.append(rs);
  // итоги прошлой субботы
  if (V.last && ph === "reg" && !window.TourFx) {
    const s = el("div", "satSec"); s.append(el("h3", null, t("lastRes")));
    V.last.tiers.forEach(x => { if (x.prizes.length) x.prizes.forEach(p => s.append(row(x.fee + " · " + ["🥇", "🥈", "🥉"][p.place - 1] + " " + p.name, fmt(p.amt) + " CROWN", p.me))); });
    box.append(s);
  }
}
function row(a, b, me) { const r = el("div", "satRow" + (me ? " me" : "")); r.append(el("span", null, a), el("em", null, b)); return r; }
function game(lbl, g) {
  const res = g.res === "a" ? [" ✓", ""] : g.res === "b" ? ["", " ✓"] : ["", ""];
  const tail = !g.b ? "" : g.why === "noshow" ? " (" + t("noshow") + ")" : g.res === "d" ? " (" + t("draw") + ")" : "";
  return row((lbl ? lbl + ": " : "") + g.a + res[0] + (g.b ? " — " + g.b + res[1] : " · bye"), tail, g.me);
}
})();
