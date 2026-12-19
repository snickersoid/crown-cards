// Зал таверны Crown Cards: свайпом выбираешь стол, тапом садишься.
// Без библиотек. Все строки — в словаре T, все столы — в массиве TABLES.
import {radio} from "../radio.js";   // музыка Радиолы CROWN Видика (общая с Таверной)
import {mine as myAvatar, src as avatarSrc, picker as avatarPicker} from "../avatar.js";   // аватарки игроков

/* ===== Словарь интерфейса (языки добавлять сюда же: T.en = {...}) ===== */
const T = {
  ru: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Пополнить", sit: "Сесть за стол", soon: "скоро", close: "Закрыть",
    prev: "Предыдущий стол", next: "Следующий стол", loading: "Расставляем столы…", turn: "Поверни телефон горизонтально",
    play: "Играть", vsBot: "С ботом", vsHuman: "С человеком",
    tournament_name: "Турнир Короны", tournament_sub: "Карточная дуэль", chess_name: "Шахматы", chess_sub: "Партия на двоих",
    checkers_name: "Шашки", checkers_sub: "Партия на двоих", durak_name: "Дурак", durak_sub: "Карточная игра", domino_name: "Домино", domino_sub: "Козёл: пара на пару",
    poker_name: "Покер", poker_sub: "До 6 игроков за столом",
    note_games: "С ботом — бесплатно. С человеком — на Голд или без ставки.",
    note_poker: "Два режима: на Голд или на CROWN."},
  en: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Top up", sit: "Take a seat", soon: "soon", close: "Close",
    prev: "Previous table", next: "Next table", loading: "Setting up the tables…", turn: "Turn your phone sideways",
    play: "Play", vsBot: "Vs bot", vsHuman: "Vs player",
    tournament_name: "Crown Tournament", tournament_sub: "Card duel", chess_name: "Chess", chess_sub: "Game for two",
    checkers_name: "Checkers", checkers_sub: "Game for two", durak_name: "Durak", durak_sub: "Card game", domino_name: "Dominoes", domino_sub: "Two vs two",
    poker_name: "Poker", poker_sub: "Up to 6 players at the table",
    note_games: "Vs bot — free. Vs player — for Gold or no stake.",
    note_poker: "Two modes: for Gold or for CROWN."},
  uk: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Поповнити", sit: "Сісти за стіл", soon: "скоро", close: "Закрити",
    prev: "Попередній стіл", next: "Наступний стіл", loading: "Розставляємо столи…", turn: "Поверни телефон горизонтально",
    play: "Грати", vsBot: "З ботом", vsHuman: "З людиною",
    tournament_name: "Турнір Корони", tournament_sub: "Карткова дуель", chess_name: "Шахи", chess_sub: "Партія на двох",
    checkers_name: "Шашки", checkers_sub: "Партія на двох", durak_name: "Дурень", durak_sub: "Карткова гра", domino_name: "Доміно", domino_sub: "Козел: пара на пару",
    poker_name: "Покер", poker_sub: "До 6 гравців за столом",
    note_games: "З ботом — безкоштовно. З людиною — на Голд або без ставки.",
    note_poker: "Два режими: на Голд або на CROWN."},
  de: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Aufladen", sit: "Platz nehmen", soon: "bald", close: "Schließen",
    prev: "Vorheriger Tisch", next: "Nächster Tisch", loading: "Tische werden aufgestellt…", turn: "Dreh dein Handy quer",
    play: "Spielen", vsBot: "Gegen Bot", vsHuman: "Gegen Mensch",
    tournament_name: "Kronenturnier", tournament_sub: "Kartenduell", chess_name: "Schach", chess_sub: "Partie zu zweit",
    checkers_name: "Dame", checkers_sub: "Partie zu zweit", durak_name: "Durak", durak_sub: "Kartenspiel", domino_name: "Domino", domino_sub: "Zwei gegen zwei",
    poker_name: "Poker", poker_sub: "Bis zu 6 Spieler am Tisch",
    note_games: "Gegen Bot — kostenlos. Gegen Mensch — um Gold oder ohne Einsatz.",
    note_poker: "Zwei Modi: um Gold oder um CROWN."},
  es: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Recargar", sit: "Sentarse", soon: "pronto", close: "Cerrar",
    prev: "Mesa anterior", next: "Mesa siguiente", loading: "Preparando las mesas…", turn: "Gira el teléfono en horizontal",
    play: "Jugar", vsBot: "Contra bot", vsHuman: "Contra persona",
    tournament_name: "Torneo de la Corona", tournament_sub: "Duelo de cartas", chess_name: "Ajedrez", chess_sub: "Partida para dos",
    checkers_name: "Damas", checkers_sub: "Partida para dos", durak_name: "Durak", durak_sub: "Juego de cartas", domino_name: "Dominó", domino_sub: "Parejas: dos contra dos",
    poker_name: "Póker", poker_sub: "Hasta 6 jugadores en la mesa",
    note_games: "Contra bot — gratis. Contra persona — por Oro o sin apuesta.",
    note_poker: "Dos modos: por Oro o por CROWN."},
  pt: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Recarregar", sit: "Sentar à mesa", soon: "em breve", close: "Fechar",
    prev: "Mesa anterior", next: "Próxima mesa", loading: "Preparando as mesas…", turn: "Vire o celular na horizontal",
    play: "Jogar", vsBot: "Contra bot", vsHuman: "Contra pessoa",
    tournament_name: "Torneio da Coroa", tournament_sub: "Duelo de cartas", chess_name: "Xadrez", chess_sub: "Partida a dois",
    checkers_name: "Damas", checkers_sub: "Partida a dois", durak_name: "Durak", durak_sub: "Jogo de cartas", domino_name: "Dominó", domino_sub: "Duplas: dois contra dois",
    poker_name: "Pôquer", poker_sub: "Até 6 jogadores na mesa",
    note_games: "Contra bot — grátis. Contra pessoa — por Ouro ou sem aposta.",
    note_poker: "Dois modos: por Ouro ou por CROWN."},
  tr: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Yükle", sit: "Masaya otur", soon: "yakında", close: "Kapat",
    prev: "Önceki masa", next: "Sonraki masa", loading: "Masalar hazırlanıyor…", turn: "Telefonu yatay çevir",
    play: "Oyna", vsBot: "Bota karşı", vsHuman: "İnsana karşı",
    tournament_name: "Taç Turnuvası", tournament_sub: "Kart düellosu", chess_name: "Satranç", chess_sub: "İki kişilik oyun",
    checkers_name: "Dama", checkers_sub: "İki kişilik oyun", durak_name: "Durak", durak_sub: "Kart oyunu", domino_name: "Domino", domino_sub: "İkiye iki",
    poker_name: "Poker", poker_sub: "Masada en fazla 6 oyuncu",
    note_games: "Bota karşı — ücretsiz. İnsana karşı — Altın için ya da bahissiz.",
    note_poker: "İki mod: Altın veya CROWN için."},
  ar: {back: "Crown Cards →", balance: "{n} CROWN", topup: "شحن", sit: "اجلس إلى الطاولة", soon: "قريبًا", close: "إغلاق",
    prev: "الطاولة السابقة", next: "الطاولة التالية", loading: "نجهّز الطاولات…", turn: "أدر الهاتف أفقيًا",
    play: "العب", vsBot: "ضد بوت", vsHuman: "ضد لاعب",
    tournament_name: "بطولة التاج", tournament_sub: "مبارزة ورق", chess_name: "شطرنج", chess_sub: "لعبة لشخصين",
    checkers_name: "داما", checkers_sub: "لعبة لشخصين", durak_name: "دوراك", durak_sub: "لعبة ورق", domino_name: "دومينو", domino_sub: "فريقان: اثنان ضد اثنين",
    poker_name: "بوكر", poker_sub: "حتى 6 لاعبين على الطاولة",
    note_games: "ضد البوت مجانًا. ضد لاعب مقابل الذهب أو بلا رهان.",
    note_poker: "وضعان: مقابل الذهب أو CROWN."},
  hi: {back: "← Crown Cards", balance: "{n} CROWN", topup: "रिचार्ज", sit: "टेबल पर बैठें", soon: "जल्द", close: "बंद करें",
    prev: "पिछली टेबल", next: "अगली टेबल", loading: "टेबल सज रही हैं…", turn: "फ़ोन को आड़ा घुमाएँ",
    play: "खेलें", vsBot: "बॉट से", vsHuman: "इंसान से",
    tournament_name: "ताज टूर्नामेंट", tournament_sub: "कार्ड द्वंद्व", chess_name: "शतरंज", chess_sub: "दो लोगों का खेल",
    checkers_name: "चेकर्स", checkers_sub: "दो लोगों का खेल", durak_name: "दुराक", durak_sub: "ताश का खेल", domino_name: "डोमिनो", domino_sub: "दो बनाम दो",
    poker_name: "पोकर", poker_sub: "टेबल पर 6 खिलाड़ी तक",
    note_games: "बॉट से — मुफ़्त। इंसान से — गोल्ड पर या बिना दांव।",
    note_poker: "दो मोड: गोल्ड या CROWN पर।"},
  id: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Isi saldo", sit: "Duduk di meja", soon: "segera", close: "Tutup",
    prev: "Meja sebelumnya", next: "Meja berikutnya", loading: "Menyiapkan meja…", turn: "Putar ponsel ke posisi mendatar",
    play: "Main", vsBot: "Lawan bot", vsHuman: "Lawan orang",
    tournament_name: "Turnamen Mahkota", tournament_sub: "Duel kartu", chess_name: "Catur", chess_sub: "Permainan berdua",
    checkers_name: "Dam", checkers_sub: "Permainan berdua", durak_name: "Durak", durak_sub: "Permainan kartu", domino_name: "Domino", domino_sub: "Dua lawan dua",
    poker_name: "Poker", poker_sub: "Hingga 6 pemain di meja",
    note_games: "Lawan bot — gratis. Lawan orang — demi Emas atau tanpa taruhan.",
    note_poker: "Dua mode: demi Emas atau CROWN."},
  ja: {back: "← Crown Cards", balance: "{n} CROWN", topup: "チャージ", sit: "席に着く", soon: "近日", close: "閉じる",
    prev: "前のテーブル", next: "次のテーブル", loading: "テーブルを準備中…", turn: "スマホを横向きにしてください",
    play: "プレイ", vsBot: "ボットと対戦", vsHuman: "人と対戦",
    tournament_name: "クラウン・トーナメント", tournament_sub: "カードデュエル", chess_name: "チェス", chess_sub: "2人対戦",
    checkers_name: "チェッカー", checkers_sub: "2人対戦", durak_name: "ドゥラーク", durak_sub: "カードゲーム", domino_name: "ドミノ", domino_sub: "2対2のペア戦",
    poker_name: "ポーカー", poker_sub: "1卓最大6人",
    note_games: "ボット戦は無料。人との対戦はゴールドを賭けるか賭けなしで。",
    note_poker: "2つのモード：ゴールドかCROWN。"},
  ko: {back: "← Crown Cards", balance: "{n} CROWN", topup: "충전", sit: "자리에 앉기", soon: "곧", close: "닫기",
    prev: "이전 테이블", next: "다음 테이블", loading: "테이블 준비 중…", turn: "휴대폰을 가로로 돌려 주세요",
    play: "플레이", vsBot: "봇과 대전", vsHuman: "사람과 대전",
    tournament_name: "왕관 토너먼트", tournament_sub: "카드 결투", chess_name: "체스", chess_sub: "2인 대국",
    checkers_name: "체커", checkers_sub: "2인 대국", durak_name: "두락", durak_sub: "카드 게임", domino_name: "도미노", domino_sub: "2대2 팀전",
    poker_name: "포커", poker_sub: "테이블당 최대 6명",
    note_games: "봇과는 무료. 사람과는 골드를 걸거나 걸지 않고.",
    note_poker: "두 가지 모드: 골드 또는 CROWN."},
  vi: {back: "← Crown Cards", balance: "{n} CROWN", topup: "Nạp", sit: "Vào bàn", soon: "sắp có", close: "Đóng",
    prev: "Bàn trước", next: "Bàn sau", loading: "Đang bày bàn…", turn: "Hãy xoay ngang điện thoại",
    play: "Chơi", vsBot: "Đấu với bot", vsHuman: "Đấu với người",
    tournament_name: "Giải Vương Miện", tournament_sub: "Đấu bài", chess_name: "Cờ vua", chess_sub: "Ván hai người",
    checkers_name: "Cờ đam", checkers_sub: "Ván hai người", durak_name: "Durak", durak_sub: "Trò chơi bài", domino_name: "Domino", domino_sub: "Hai đấu hai",
    poker_name: "Poker", poker_sub: "Tối đa 6 người một bàn",
    note_games: "Với bot — miễn phí. Với người — cược Vàng hoặc không cược.",
    note_poker: "Hai chế độ: cược Vàng hoặc CROWN."},
  zh: {back: "← Crown Cards", balance: "{n} CROWN", topup: "充值", sit: "入座", soon: "即将推出", close: "关闭",
    prev: "上一张桌", next: "下一张桌", loading: "正在摆桌…", turn: "请横屏使用手机",
    play: "开始", vsBot: "对战机器人", vsHuman: "对战玩家",
    tournament_name: "王冠锦标赛", tournament_sub: "卡牌对决", chess_name: "国际象棋", chess_sub: "双人对局",
    checkers_name: "跳棋", checkers_sub: "双人对局", durak_name: "杜拉克", durak_sub: "纸牌游戏", domino_name: "多米诺", domino_sub: "二对二",
    poker_name: "扑克", poker_sub: "每桌最多 6 人",
    note_games: "对战机器人免费。对战玩家可押金币或不押注。",
    note_poker: "两种模式：金币或CROWN。"},
};

/* ===== Меню игры: пункты лобби Турнира (14 языков) ===== */
// порядок: меню, пополнить, кошелёк, профиль, задания, сундук, турнир-сезон, колода, видео-правила, меню Турнира
const M = {
  ru: ["Меню", "Пополнить CROWN", "Кошелёк и Гидры", "Профиль и друзья", "Задания", "Сундук и паки", "Сезон Турнира", "Собрать колоду", "Видео-правила", "Меню Турнира и язык"],
  en: ["Menu", "Top up CROWN", "Wallet & Hydras", "Profile & friends", "Tasks", "Chest & packs", "Tournament season", "Build a deck", "Video rules", "Tournament menu & language"],
  uk: ["Меню", "Поповнити CROWN", "Гаманець і Гідри", "Профіль і друзі", "Завдання", "Скриня і паки", "Сезон Турніру", "Зібрати колоду", "Відео-правила", "Меню Турніру і мова"],
  de: ["Menü", "CROWN aufladen", "Wallet & Hydren", "Profil & Freunde", "Aufgaben", "Truhe & Packs", "Turniersaison", "Deck bauen", "Videoregeln", "Turniermenü & Sprache"],
  es: ["Menú", "Recargar CROWN", "Billetera e Hidras", "Perfil y amigos", "Tareas", "Cofre y sobres", "Temporada del torneo", "Armar mazo", "Reglas en vídeo", "Menú del torneo e idioma"],
  pt: ["Menu", "Recarregar CROWN", "Carteira e Hidras", "Perfil e amigos", "Tarefas", "Baú e pacotes", "Temporada do torneio", "Montar baralho", "Regras em vídeo", "Menu do torneio e idioma"],
  tr: ["Menü", "CROWN yükle", "Cüzdan ve Hidralar", "Profil ve arkadaşlar", "Görevler", "Sandık ve paketler", "Turnuva sezonu", "Deste kur", "Video kurallar", "Turnuva menüsü ve dil"],
  ar: ["القائمة", "شحن CROWN", "المحفظة والهيدرا", "الملف والأصدقاء", "المهام", "الصندوق والحزم", "موسم البطولة", "بناء مجموعة", "قواعد بالفيديو", "قائمة البطولة واللغة"],
  hi: ["मेन्यू", "CROWN रिचार्ज", "वॉलेट और हाइड्रा", "प्रोफ़ाइल और दोस्त", "टास्क", "संदूक और पैक", "टूर्नामेंट सीज़न", "डेक बनाएँ", "वीडियो नियम", "टूर्नामेंट मेन्यू और भाषा"],
  id: ["Menu", "Isi CROWN", "Dompet & Hydra", "Profil & teman", "Tugas", "Peti & paket", "Musim turnamen", "Susun dek", "Aturan video", "Menu turnamen & bahasa"],
  ja: ["メニュー", "CROWNをチャージ", "ウォレットとヒドラ", "プロフィールと友達", "タスク", "宝箱とパック", "トーナメントシーズン", "デッキを組む", "動画ルール", "トーナメントメニューと言語"],
  ko: ["메뉴", "CROWN 충전", "지갑과 히드라", "프로필과 친구", "과제", "상자와 팩", "토너먼트 시즌", "덱 만들기", "영상 규칙", "토너먼트 메뉴와 언어"],
  vi: ["Menu", "Nạp CROWN", "Ví & Hydra", "Hồ sơ & bạn bè", "Nhiệm vụ", "Rương & gói", "Mùa giải", "Xây bộ bài", "Luật bằng video", "Menu giải & ngôn ngữ"],
  zh: ["菜单", "充值 CROWN", "钱包与九头蛇", "个人资料与好友", "任务", "宝箱与卡包", "锦标赛赛季", "组建卡组", "视频规则", "锦标赛菜单与语言"],
};
const MENU = [["topup", "💰", true], ["wallet", "👛"], ["profile", "👤"], ["tasks", "📜"], ["chest", "🎁"], ["season", "🏆"], ["deck", "🃏"], ["rules", "🎬"], ["1", "👑"]];
for (const l in M) if (T[l]) { T[l].menu = M[l][0]; MENU.forEach(([k], i) => T[l]["m_" + k] = M[l][i + 1]); }
const MUSIC = {ru: "Музыка", en: "Music", uk: "Музика", de: "Musik", es: "Música", pt: "Música", tr: "Müzik", ar: "الموسيقى",
  hi: "संगीत", id: "Musik", ja: "音楽", ko: "음악", vi: "Nhạc", zh: "音乐"};
for (const l in MUSIC) if (T[l]) T[l].music = MUSIC[l];
// стол Турнира: за кого играть и видео-правила
const TOUR = {
  ru: ["За Crownville", "За Орду Сурмага", "🎬 Видео-правила"], en: ["Play Crownville", "Play Surmag's Horde", "🎬 Video rules"],
  uk: ["За Crownville", "За Орду Сурмага", "🎬 Відео-правила"], de: ["Für Crownville", "Für Surmags Horde", "🎬 Videoregeln"],
  es: ["Por Crownville", "Por la Horda de Surmag", "🎬 Reglas en vídeo"], pt: ["Por Crownville", "Pela Horda de Surmag", "🎬 Regras em vídeo"],
  tr: ["Crownville için", "Surmag Ordusu için", "🎬 Video kurallar"], ar: ["العب لـ Crownville", "العب لحشد سورماغ", "🎬 قواعد بالفيديو"],
  hi: ["Crownville के लिए", "सुरमाग की सेना के लिए", "🎬 वीडियो नियम"], id: ["Main Crownville", "Main Gerombolan Surmag", "🎬 Aturan video"],
  ja: ["クラウンヴィルで", "スルマグの軍勢で", "🎬 動画ルール"], ko: ["크라운빌로", "수르마그 군단으로", "🎬 영상 규칙"],
  vi: ["Chơi Crownville", "Chơi Đạo quân Surmag", "🎬 Luật bằng video"], zh: ["加入 Crownville", "加入苏尔马格部落", "🎬 视频规则"],
};
for (const l in TOUR) if (T[l]) [T[l].side_crown, T[l].side_walkers, T[l].rules] = TOUR[l];
const AVT = {ru: ["Аватарка", "Выбери аватарку"], en: ["Avatar", "Choose your avatar"], uk: ["Аватарка", "Обери аватарку"],
  de: ["Avatar", "Wähle deinen Avatar"], es: ["Avatar", "Elige tu avatar"], pt: ["Avatar", "Escolha seu avatar"], tr: ["Avatar", "Avatarını seç"],
  ar: ["الصورة الرمزية", "اختر صورتك الرمزية"], hi: ["अवतार", "अपना अवतार चुनें"], id: ["Avatar", "Pilih avatarmu"], ja: ["アバター", "アバターを選ぶ"],
  ko: ["아바타", "아바타 선택"], vi: ["Ảnh đại diện", "Chọn ảnh đại diện"], zh: ["头像", "选择你的头像"]};
for (const l in AVT) if (T[l]) [T[l].avatar, T[l].avatar_pick] = AVT[l];

/* ===== Столы (порядок = порядок свайпа) ===== */
const HASH = location.hash;                       // вход Telegram для /play/
const IMG = id => `img/t_${id}.webp`;             // картинки столов из Flow (Nano Banana 2.1), 1600×900
// столы игр живут в Таверне; ?sit= — сразу за стол с ботом, ?online= — окно игры с человеком.
// Вход Telegram (HASH) передаём дальше, иначе Таверна не узнает игрока.
// Тестовая площадка /play/stage-…/hall/ ведёт в свою таверну и свою копию меню Турнира.
const STAGE = (location.pathname.match(/^\/play\/(stage-[a-z0-9]+)\//) || [])[1];
const TAVERN = STAGE ? `/play/${STAGE}/tavern/` : "/play/tavern-po4zvhf6/";
const MAIN = STAGE ? `/play/cc-${STAGE}.html` : "/play/";
const game = (id, note) => ({id, name: id + "_name", sub: id + "_sub", img: IMG(id), lamp: [50, 18], focus: [50, 55], soon: false, note,
  modes: [{label: "vsBot", href: TAVERN + "?sit=" + id + HASH}, {label: "vsHuman", href: TAVERN + "?online=" + id + HASH}]});
const TABLES = [
  {id: "tournament", name: "tournament_name", sub: "tournament_sub", img: IMG("tournament"),
   lamp: [50, 18], focus: [50, 55], soon: false, note: "",
   // старого меню Турнира больше нет: за столом сразу выбираешь сторону; остальное (кошелёк, колода…) — в «☰ Меню»
   modes: [{label: "side_crown", href: MAIN + "?menu=crown" + HASH}, {label: "side_walkers", href: MAIN + "?menu=walkers" + HASH},
           {label: "rules", href: MAIN + "?menu=rules" + HASH, plain: true}]},
  game("chess", "note_games"),
  game("checkers", "note_games"),
  game("durak", "note_games"),
  {...game("domino", "note_games"), modes: [{label: "vsBot", href: TAVERN + "?sit=domino" + HASH}, {label: "vsHuman", href: TAVERN + "?online=domino" + HASH}]},   // 09.12: домино на четверых, пока с ботами
  // покер: два стола — на Голд и на CROWN (08.12: «На интерес» с ботами убран по задаче Дрона)
  {...game("poker", "note_poker"), modes: [
    {label: "pk_gold", href: TAVERN + "?online=poker" + HASH, list: "gold"},
    {label: "pk_crown", href: TAVERN + "?online=poker&money=crown" + HASH, plain: true, list: "crown"}]},
];
const PK = {ru: ["На интерес", "На Голд", "На CROWN"], en: ["Just for fun", "For Gold", "For CROWN"],
  uk: ["На інтерес", "На Голд", "На CROWN"], de: ["Zum Spaß", "Um Gold", "Um CROWN"], es: ["Por diversión", "Por Oro", "Por CROWN"],
  pt: ["Por diversão", "Por Ouro", "Por CROWN"], tr: ["Eğlencesine", "Altın için", "CROWN için"], ar: ["للمتعة", "مقابل الذهب", "مقابل CROWN"],
  hi: ["मज़े के लिए", "गोल्ड पर", "CROWN पर"], id: ["Untuk seru-seruan", "Demi Emas", "Demi CROWN"], ja: ["遊びで", "ゴールドで", "CROWNで"],
  ko: ["재미로", "골드로", "CROWN으로"], vi: ["Chơi cho vui", "Cược Vàng", "Cược CROWN"], zh: ["娱乐局", "金币局", "CROWN局"]};
for (const l in PK) if (T[l]) [T[l].pk_free, T[l].pk_gold, T[l].pk_crown] = PK[l];
// список покерных столов (Дрон 08.12): новый стол, стол, сесть, места, идёт игра, ждут игроков, твой стол, подпись к новому столу
const PKL = {
  ru: ["Новый стол", "Стол {name}", "Сесть", "{n} из 6", "идёт игра", "ждут игроков", "ты за этим столом", "Сядь первым. Замком 🔒 стол можно закрыть и играть с ботами или с друзьями по ссылке."],
  en: ["New table", "{name}'s table", "Sit", "{n} of 6", "playing", "waiting for players", "you're at this table", "Sit first. Lock 🔒 the table to play with bots or friends by link."],
  uk: ["Новий стіл", "Стіл {name}", "Сісти", "{n} з 6", "йде гра", "чекають гравців", "ти за цим столом", "Сідай першим. Замком 🔒 стіл можна закрити й грати з ботами або з друзями за посиланням."],
  de: ["Neuer Tisch", "Tisch von {name}", "Setzen", "{n} von 6", "es wird gespielt", "wartet auf Spieler", "du sitzt hier", "Setz dich zuerst. Mit dem Schloss 🔒 schließt du den Tisch und spielst mit Bots oder Freunden per Link."],
  es: ["Mesa nueva", "Mesa de {name}", "Sentarse", "{n} de 6", "en juego", "esperando jugadores", "estás en esta mesa", "Siéntate primero. Con el candado 🔒 cierras la mesa y juegas con bots o amigos por enlace."],
  pt: ["Mesa nova", "Mesa de {name}", "Sentar", "{n} de 6", "em jogo", "aguardando jogadores", "você está nesta mesa", "Sente-se primeiro. Com o cadeado 🔒 feche a mesa e jogue com bots ou amigos por link."],
  tr: ["Yeni masa", "{name} masası", "Otur", "{n}/6", "oyun sürüyor", "oyuncu bekleniyor", "bu masadasın", "İlk sen otur. Kilitle 🔒 masayı kapat, botlarla ya da bağlantıyla arkadaşlarınla oyna."],
  ar: ["طاولة جديدة", "طاولة {name}", "اجلس", "{n} من 6", "اللعب جارٍ", "بانتظار اللاعبين", "أنت على هذه الطاولة", "اجلس أولًا. بالقفل 🔒 تغلق الطاولة وتلعب مع البوتات أو مع أصدقائك عبر رابط."],
  hi: ["नई टेबल", "{name} की टेबल", "बैठें", "6 में से {n}", "खेल जारी", "खिलाड़ियों का इंतज़ार", "आप इस टेबल पर हैं", "पहले बैठें। ताले 🔒 से टेबल बंद करें और बॉट्स या लिंक से दोस्तों के साथ खेलें।"],
  id: ["Meja baru", "Meja {name}", "Duduk", "{n} dari 6", "sedang main", "menunggu pemain", "kamu di meja ini", "Duduk duluan. Kunci 🔒 meja untuk main dengan bot atau teman lewat tautan."],
  ja: ["新しいテーブル", "{name}のテーブル", "座る", "{n}/6", "プレイ中", "プレイヤー待ち", "あなたの席", "最初に座ろう。鍵🔒でテーブルを閉じ、ボットやリンクで招いた友達と遊べます。"],
  ko: ["새 테이블", "{name}의 테이블", "앉기", "{n}/6", "게임 중", "플레이어 대기", "내가 앉은 테이블", "먼저 앉으세요. 자물쇠 🔒로 테이블을 닫고 봇이나 링크로 초대한 친구와 플레이하세요."],
  vi: ["Bàn mới", "Bàn của {name}", "Ngồi", "{n}/6", "đang chơi", "đang chờ người", "bạn đang ở bàn này", "Ngồi trước. Khóa 🔒 bàn để chơi với bot hoặc bạn bè qua liên kết."],
  zh: ["新牌桌", "{name}的牌桌", "入座", "{n}/6", "游戏中", "等待玩家", "你在这桌", "先入座。用锁🔒关闭牌桌，与机器人或通过链接邀请的好友一起玩。"]};
for (const l in PKL) if (T[l]) [T[l].pk_new, T[l].pk_table, T[l].pk_sit, T[l].pk_seats, T[l].pk_play, T[l].pk_wait, T[l].pk_mine, T[l].pk_new_sub] = PKL[l];

/* ===== Telegram ===== */
const tg = window.Telegram && window.Telegram.WebApp;
const tgAtLeast = v => { try { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); } catch (e) { return false; } };
if (tg) {
  try {
    tg.ready(); tg.expand();
    if (tgAtLeast("7.7") && tg.disableVerticalSwipes) tg.disableVerticalSwipes();   // свайп вниз не закрывает приложение
    // полный экран — только по кнопке игрока (fs.js), по умолчанию обычное окно
    if (tg.setHeaderColor && tgAtLeast("6.1")) tg.setHeaderColor("#0d0906");
  } catch (e) {}
  // в полном экране сверху кнопки Telegram («Закрыть», ⌄ ⋮): меню и Радиолу ставим ниже них
  const tgTop = () => { try { const a = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {}; let t = (a.top || 0) + (c.top || 0); if (tg.isFullscreen && t < 44) t = 56; document.documentElement.style.setProperty("--tgtop", t + "px"); } catch (e) {} };
  tgTop(); ["safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged", "viewportChanged"].forEach(ev => { try { tg.onEvent(ev, tgTop); } catch (e) {} });
}
// 07.12: из полного экрана не выходим при переходе к столу или в меню — иначе Telegram сжимает окно наполовину
function haptic() { try { if (tgAtLeast("6.1")) tg.HapticFeedback.selectionChanged(); } catch (e) {} }
function navigate(href) { if (!href) return; location.href = href; }

/* ===== Язык ===== */
const userLang = ((tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || "ru").slice(0, 2);
const L = T[userLang] || T.ru;
const t = (k, vars) => { let s = L[k] ?? T.ru[k] ?? k; if (vars) for (const v in vars) s = s.replace("{" + v + "}", vars[v]); return s; };

const $ = id => document.getElementById(id);
const hall = $("hall"), stage = $("stage");
document.documentElement.lang = T[userLang] ? userLang : "ru";
document.querySelectorAll("[data-t]").forEach(el => el.textContent = t(el.dataset.t));
document.querySelectorAll("[data-t-label]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.tLabel)); el.title = t(el.dataset.tLabel); });
/* ===== Меню игры: выезжает слева, каждый пункт открывает своё окно в игре (/play/?menu=…) ===== */
// своя аватарка — на кнопке меню и первым пунктом меню (тап — выбрать другую)
const avImgs = [];
const avImg = cls => { const i = document.createElement("img"); i.className = cls; i.alt = ""; i.src = avatarSrc(myAvatar()); avImgs.push(i); return i; };
$("menuBtn").prepend(avImg("av"));
{
  const b = document.createElement("button"); b.className = "avrow";
  const s = document.createElement("span"); s.textContent = t("avatar");
  b.append(avImg("av big"), s);
  b.onclick = () => avatarPicker(t("avatar_pick"), id => avImgs.forEach(i => i.src = avatarSrc(id)));
  $("drawerItems").appendChild(b);
}
MENU.forEach(([k, icon, gold]) => {
  const b = document.createElement("button");
  if (gold) b.className = "gold";
  b.innerHTML = "<i></i><span></span>";
  b.firstChild.textContent = icon; b.lastChild.textContent = t("m_" + k);
  b.onclick = () => navigate(MAIN + "?menu=" + k + HASH);
  $("drawerItems").appendChild(b);
});
function menuOpen(on) { hall.classList.toggle("menu", on); $("drawer").setAttribute("aria-hidden", String(!on)); if (on) haptic(); }
$("menuBtn").onclick = () => menuOpen(true);
radio.mount($("left"));   // переключатель Радиолы рядом с меню
$("drawerShade").onclick = () => menuOpen(false);

/* ===== Кошелёк: баланс CROWN тем же запросом, что в Турнире Короны; пополнение — окно игры ===== */
function setBalance(n) { $("balance").textContent = t("balance", {n: Number(n || 0).toLocaleString(document.documentElement.lang)}); }
function openWallet() { navigate(MAIN + "?menu=topup" + HASH); }
$("wallet").hidden = true;
$("topup").onclick = openWallet;
(async () => {
  try {
    let guest = localStorage.getItem("cc_guest") || "";
    if (!guest) { guest = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("cc_guest", guest); }
    const r = await fetch("/api/me", {headers: {"X-Tg-Init": (tg && tg.initData) || "", "X-Guest": guest}});
    const me = await r.json();
    if (me && me.tg) { setBalance(me.crown); $("wallet").hidden = false; }   // гостю без Телеграма кошелёк не показываем
    // пришли по приглашению (startapp=r…): игра сразу открыла зал, засчитываем приглашение здесь
    const sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || "";
    if (/^r\d+$/i.test(sp) && localStorage.getItem("hall.ref") !== sp) {
      await fetch("/api/refs/attach", {method: "POST", body: JSON.stringify({code: sp}),
        headers: {"Content-Type": "application/json", "X-Tg-Init": (tg && tg.initData) || "", "X-Guest": guest}});
      localStorage.setItem("hall.ref", sp);
    }
  } catch (e) {}
})();

/* ===== Слайды ===== */
const N = TABLES.length;
const mod = i => ((i % N) + N) % N;
const slides = TABLES.map(tb => {
  const s = document.createElement("div"); s.className = "slide";
  s.innerHTML = '<div class="cam"><div class="par"><img alt="" decoding="async" draggable="false"></div></div>';
  const img = s.querySelector("img");
  img.style.objectPosition = `${tb.focus[0]}% ${tb.focus[1]}%`;
  s.querySelector(".par").style.setProperty("--bg", `url("${tb.img}")`);   // размытый фон вокруг стола (вертикально)
  s.querySelector(".cam").style.transformOrigin = `${tb.focus[0]}% ${tb.focus[1]}%`;
  stage.appendChild(s);
  return s;
});
const imgOf = i => slides[i].querySelector("img");
const PORTRAIT = matchMedia("(orientation:portrait) and (max-width:700px)");
const loads = [];
function load(i) {
  i = mod(i);
  if (!loads[i]) loads[i] = new Promise(res => {
    const img = imgOf(i);
    img.onload = () => { img.decode ? img.decode().then(() => res(img), () => res(img)) : res(img); };   // раскодировать заранее, чтобы переезд не дёргался
    img.onerror = () => res(img);
    img.src = TABLES[i].img;
  });
  return loads[i];
}
// первая картинка — с честной полоской прогресса
async function loadFirst(i) {
  const bar = $("bar").firstElementChild, img = imgOf(i);
  const setP = p => bar.style.transform = `scaleX(${Math.max(0.04, Math.min(1, p))})`;
  setP(0);
  try {
    const r = await fetch(TABLES[i].img);
    if (!r.ok || !r.body) throw 0;
    const total = +r.headers.get("content-length") || 0, reader = r.body.getReader(), parts = [];
    let got = 0, fake = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      setP(total ? got / total : (fake = fake + (1 - fake) * 0.15));
    }
    const url = URL.createObjectURL(new Blob(parts, {type: r.headers.get("content-type") || "image/jpeg"}));
    loads[i] = new Promise(res => { img.onload = img.onerror = () => res(img); img.src = url; });
  } catch (e) { load(i); }
  await loads[i];
  try { await imgOf(i).decode(); } catch (e) {}
  setP(1);
}

/* ===== Состояние ===== */
let idx = Math.max(0, TABLES.findIndex(tb => tb.id === (sessionStorage.getItem("hall.table") || "poker")));   // ПОКЕР ПЕРВЫМ: вход в зал — покерный стол (Олег 08.12)
let busy = false, zoomed = false;
const W = () => stage.clientWidth, H = () => stage.clientHeight;

function caption() {
  const tb = TABLES[idx];
  $("name").textContent = t(tb.name);
  $("sub").textContent = t(tb.sub);
  $("soon").hidden = !tb.soon;
  $("sit").disabled = tb.soon;
  [...$("dots").children].forEach((d, i) => d.classList.toggle("on", i === idx));
}
TABLES.forEach((tb, i) => {
  const d = document.createElement("button");
  d.setAttribute("aria-label", t(tb.name));
  d.onclick = () => goTo(i);
  $("dots").appendChild(d);
});

// положение слайдов при перетаскивании: текущий сдвинут на dx, сосед — рядом
function place(dx) {
  slides.forEach((s, i) => {
    s.classList.toggle("on", i === idx);
    s.classList.remove("peek");
    s.style.transform = i === idx ? `translate3d(${dx}px,0,0)` : "";
  });
  if (dx) {
    const j = mod(idx + (dx < 0 ? 1 : -1)), s = slides[j];
    s.classList.add("peek");
    s.style.transform = `translate3d(${dx + (dx < 0 ? W() : -W())}px,0,0)`;
  }
  fx.fadeTo(1 - Math.min(1, Math.abs(dx) / (W() * 0.35)), true);
}

// переезд к соседнему столу: старый уезжает со смазом, новый въезжает с доводкой
function go(dir, fromDx = 0, target) {
  if (busy || zoomed || !dir) return;
  busy = true;
  const to = target ?? mod(idx + dir), a = slides[idx], b = slides[to], w = W();
  load(to); load(to + dir);
  b.classList.add("peek");
  fx.fadeTo(0); fx.kick(dir);
  const dur = 460;
  a.animate([
    {transform: `translate3d(${fromDx}px,0,0) scale(1)`, filter: "blur(0px)", opacity: 1, easing: "cubic-bezier(.3,0,.2,1)"},
    {transform: `translate3d(${-dir * w}px,0,0) scale(.94)`, filter: "blur(7px)", opacity: .55},
  ], {duration: dur * 0.9, fill: "forwards"});
  const anim = b.animate([
    {transform: `translate3d(${fromDx + dir * w}px,0,0) scale(1.04)`, filter: "blur(10px)", easing: "cubic-bezier(.2,.75,.3,1)"},
    {offset: .78, transform: `translate3d(${-dir * 9}px,0,0) scale(1.003)`, filter: "blur(.6px)", easing: "ease-in-out"},
    {transform: "translate3d(0,0,0) scale(1)", filter: "blur(0px)"},
  ], {duration: dur, fill: "forwards"});
  let done = false;
  const finish = () => {
    if (done) return; done = true;
    idx = to;
    place(0);
    a.getAnimations().forEach(x => x.cancel());
    b.getAnimations().forEach(x => x.cancel());
    caption();
    fx.setLamp(TABLES[idx], imgOf(idx)); fx.fadeTo(1);
    try { sessionStorage.setItem("hall.table", TABLES[idx].id); } catch (e) {}
    haptic();
    busy = false;
  };
  anim.onfinish = finish;
  setTimeout(finish, dur + 400);   // страховка: в свёрнутом Telegram анимация может не доиграть, а свайп не должен залипнуть
}
function goTo(i) { const d = mod(i - idx); if (d) { load(i); go(d <= N / 2 ? 1 : -1, 0, mod(i)); } }   // точка — сразу к нужному столу

function snapBack(dx) {
  const j = mod(idx + (dx < 0 ? 1 : -1)), a = slides[idx], b = slides[j], w = W();
  busy = true;
  const o = {duration: 240, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards"};
  a.animate([{transform: `translate3d(${dx}px,0,0)`}, {transform: "translate3d(0,0,0)"}], o);
  const an = b.animate([{transform: `translate3d(${dx + (dx < 0 ? w : -w)}px,0,0)`}, {transform: `translate3d(${dx < 0 ? w : -w}px,0,0)`}], o);
  fx.fadeTo(1);
  let done = false;
  const finish = () => { if (done) return; done = true; place(0); a.getAnimations().forEach(x => x.cancel()); b.getAnimations().forEach(x => x.cancel()); busy = false; };
  an.onfinish = finish;
  setTimeout(finish, 640);
}

/* ===== Наезд камеры и панель режимов ===== */
const ZOOM = 1.35;
function openSheet() {
  if (busy || zoomed) return;
  zoomed = true;
  const tb = TABLES[idx], s = ZOOM, w = W(), h = H();
  const fx_ = tb.focus[0] / 100, fy_ = tb.focus[1] / 100;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dx = clamp(w * (0.5 - fx_), -(1 - fx_) * w * (s - 1), fx_ * w * (s - 1));
  const dy = clamp(h * (0.4 - fy_), -(1 - fy_) * h * (s - 1), fy_ * h * (s - 1));
  slides[idx].querySelector(".cam").style.transform = `translate3d(${dx}px,${dy}px,0) scale(${s})`;
  $("sheetName").textContent = t(tb.name);
  $("stake").textContent = tb.note ? t(tb.note) : "";
  const box = $("modes"); box.textContent = "";
  tb.modes.forEach(m => {
    const b = document.createElement("button");
    b.className = m.plain ? "btn plain" : "btn"; b.textContent = t(m.label);
    b.disabled = tb.soon || !m.href;
    b.onclick = () => m.list ? pkOpen(m, b) : navigate(m.href);
    box.appendChild(b);
  });
  pkClose();
  hall.classList.add("zoom");
  $("sheet").setAttribute("aria-hidden", "false");
  fx.fadeTo(0.35);
  haptic();
}
function closeSheet() {
  if (!zoomed) return;
  zoomed = false;
  slides[idx].querySelector(".cam").style.transform = "";
  const sh = $("sheet"); sh.style.transform = ""; sh.style.transition = "";
  hall.classList.remove("zoom");
  sh.setAttribute("aria-hidden", "true");
  fx.fadeTo(1);
  pkClose();
}

/* ===== Покер: после «На Голд» / «На CROWN» панель плавно поднимается со списком столов (Дрон 08.12) ===== */
// наверху — всегда один новый стол, ниже открытые столы людей с этой валютой; закрытые замком сюда не попадают
let pkMode = null, pkTimer = 0;
function pkOpen(m, btn) {
  pkMode = m;
  $("modes").querySelectorAll(".btn").forEach(b => b.classList.toggle("plain", b !== btn));
  $("sheet").classList.add("tall"); $("pkList").hidden = false;
  pkDraw(null); pkLoad();
  clearInterval(pkTimer); pkTimer = setInterval(pkLoad, 4000);
  haptic();
}
function pkClose() {
  pkMode = null; clearInterval(pkTimer); pkTimer = 0;
  $("sheet").classList.remove("tall"); $("pkList").hidden = true; $("pkList").textContent = "";
}
async function pkLoad() {
  const m = pkMode; if (!m) return;
  let j = null;
  try {
    let guest = localStorage.getItem("cc_guest") || "";
    if (!guest) { guest = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("cc_guest", guest); }
    const r = await fetch("/api/tavern/poker/tables?money=" + m.list, {headers: {"X-Tg-Init": (tg && tg.initData) || "", "X-Guest": guest}});
    j = await r.json();
  } catch (e) {}
  if (m === pkMode && j && j.tables) pkDraw(j.tables);
}
function pkRow(title, sub, go, cls) {
  const d = document.createElement("button"); d.className = "pkrow" + (cls ? " " + cls : "");
  const tx = document.createElement("span"), b = document.createElement("b"), i = document.createElement("i"), s = document.createElement("em");
  b.textContent = title; i.textContent = sub; s.textContent = t("pk_sit");
  tx.append(b, i); d.append(tx, s);
  d.onclick = () => navigate(go);
  return d;
}
function pkDraw(tables) {
  const m = pkMode, box = $("pkList"); if (!m) return;
  const unit = m.list === "crown" ? " CROWN" : "";
  const rows = [pkRow(t("pk_new"), t("pk_new_sub"), m.href.replace("?online=poker", "?online=poker&new=1"), "new")];
  for (const tb of tables || []) {
    const sub = [tb.sb + "/" + tb.bb + unit, t("pk_seats", {n: tb.taken}), tb.mine ? t("pk_mine") : tb.started ? t("pk_play") : t("pk_wait")].join(" · ");
    rows.push(pkRow(t("pk_table", {name: tb.host}), sub, m.href.replace("?online=poker", "?online=poker&join=" + tb.code), tb.mine ? "mine" : ""));
  }
  box.replaceChildren(...rows);
}
$("sit").onclick = openSheet;
$("close").onclick = closeSheet;
$("shade").onclick = closeSheet;
$("prev").onclick = () => go(-1);
$("next").onclick = () => go(1);
addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") go(-1);
  else if (e.key === "ArrowRight") go(1);
  else if (e.key === "Escape") { closeSheet(); menuOpen(false); }
  else if (e.key === "Enter" && !zoomed && !TABLES[idx].soon && e.target === document.body) openSheet();
});

/* ===== Свайп (pointer events: палец и мышь) ===== */
let drag = null;
hall.addEventListener("pointerdown", e => {
  if (busy || zoomed || hall.classList.contains("menu") || e.button > 0 || e.target.closest("button,a,#sheet,#drawer")) return;
  drag = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), dx: 0, on: false, hist: [[performance.now(), e.clientX]]};
  try { hall.setPointerCapture(e.pointerId); } catch (err) {}
});
hall.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  if (!drag.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y0)) drag.on = true;
  if (!drag.on) return;
  drag.dx = dx;
  const now = performance.now();
  drag.hist.push([now, e.clientX]); while (drag.hist.length > 2 && now - drag.hist[0][0] > 100) drag.hist.shift();
  load(idx + (dx < 0 ? 1 : -1));
  if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) { drag.raf = 0; place(drag.dx); } });
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (d.raf) cancelAnimationFrame(d.raf);
  if (!d.on) {
    // тап по центральной части — сесть за стол
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (e.type === "pointerup" && performance.now() - d.t0 < 450 && x > 0.18 && x < 0.82 && y > 0.22 && y < 0.8 && !TABLES[idx].soon) openSheet();
    return;
  }
  const [t0, x0] = d.hist[0], v = (e.clientX - x0) / Math.max(1, performance.now() - t0);   // px/мс
  const far = Math.abs(d.dx) > W() * 0.18, fast = Math.abs(v) > 0.45 && Math.abs(d.dx) > 20 && Math.sign(v) === Math.sign(d.dx);
  if (far || fast) go(d.dx < 0 ? 1 : -1, d.dx); else snapBack(d.dx);
}
hall.addEventListener("pointerup", endDrag);
hall.addEventListener("pointercancel", endDrag);

// свайп вниз по панели — закрыть
let sd = null;
const sheet = $("sheet");
sheet.addEventListener("pointerdown", e => {
  if (!zoomed || e.target.closest("button,#pkList")) return;
  sd = {id: e.pointerId, y0: e.clientY, dy: 0};
  sheet.style.transition = "none";
  try { sheet.setPointerCapture(e.pointerId); } catch (err) {}
});
sheet.addEventListener("pointermove", e => {
  if (!sd || e.pointerId !== sd.id) return;
  sd.dy = Math.max(0, e.clientY - sd.y0);
  sheet.style.transform = `translateY(${sd.dy}px)`;
});
function sheetUp(e) {
  if (!sd || e.pointerId !== sd.id) return;
  const dy = sd.dy; sd = null;
  sheet.style.transition = ""; sheet.style.transform = "";
  if (dy > 50) closeSheet();
}
sheet.addEventListener("pointerup", sheetUp);
sheet.addEventListener("pointercancel", sheetUp);

/* ===== Свет фонаря и пылинки: один canvas ===== */
const fx = (() => {
  const cv = $("fx"), ctx = cv.getContext("2d");
  let w = 0, h = 0, dpr = 1, parts = [];
  let fade = 0, fadeT = 1;
  let wind = 0;
  const lamp = {x: 0, y: 0, ok: false};
  // тёплая пылинка-спрайт
  const spr = document.createElement("canvas"); spr.width = spr.height = 32;
  { const g = spr.getContext("2d"), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,236,190,1)"); gr.addColorStop(.35, "rgba(255,200,120,.55)"); gr.addColorStop(1, "rgba(255,170,80,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  // шум для неровного мерцания фонаря (не синус)
  const R = Array.from({length: 256}, () => Math.random());
  const vn = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return R[i & 255] * (1 - u) + R[(i + 1) & 255] * u; };
  const flicker = tm => 0.78 + 0.16 * vn(tm * 0.0021) + 0.09 * vn(tm * 0.009 + 50) + 0.05 * vn(tm * 0.031 + 99);

  const halfW = y => 24 + Math.max(0, y - lamp.y) * 0.62;
  function spawn(p, top) {
    p.z = 0.35 + Math.random() * 0.65;
    p.y = top ? lamp.y + Math.random() * h * 0.25 : lamp.y + Math.random() * (h - lamp.y);
    p.y = Math.max(p.y, Math.random() * h * 0.3);
    const hw = halfW(p.y) * 1.25;
    p.x = lamp.x + (Math.random() * 2 - 1) * hw;
    p.vy = (0.004 + Math.random() * 0.012) * p.z;          // px/мс, медленно вниз
    p.vx = (Math.random() - 0.5) * 0.01;
    p.ph = Math.random() * 6.28; p.tw = 0.001 + Math.random() * 0.003;
    p.s = 1.6 + p.z * 4.2;
    return p;
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(150, Math.round(w * h / 2600));
    parts = Array.from({length: n}, () => spawn({}, false));
  }
  // где фонарь на экране: учесть cover + object-position + масштаб картинки 1.05
  function setLamp(tb, img) {
    const iw = (img && img.naturalWidth) || 16, ih = (img && img.naturalHeight) || 9;
    let k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
    let ox = (w - dw) * tb.focus[0] / 100, oy = (h - dh) * tb.focus[1] / 100;
    if (PORTRAIT.matches) {   // вертикально стол отдалён: ширина 135% экрана, центр на 47% высоты (см. hall.css)
      dw = w * 1.35; dh = dw * ih / iw; ox = (w - dw) / 2; oy = h * 0.47 - dh / 2;
    }
    const S = 1.05;
    lamp.x = w / 2 + (ox + dw * tb.lamp[0] / 100 - w / 2) * S;
    lamp.y = h / 2 + (oy + dh * tb.lamp[1] / 100 - h / 2) * S;
    lamp.ok = true;
  }
  let last = performance.now(), snap = false;
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    fade += snap ? (fadeT - fade) : (fadeT - fade) * Math.min(1, dt / 160);
    wind *= Math.pow(0.9, dt / 16);
    ctx.clearRect(0, 0, w, h);
    if (lamp.ok) {
      const fl = flicker(now), a = fade * fl;
      ctx.globalCompositeOperation = "lighter";
      // ореол фонаря
      let g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, h * 0.9);
      g.addColorStop(0, `rgba(255,190,110,${0.30 * a})`); g.addColorStop(.35, `rgba(255,150,70,${0.10 * a})`); g.addColorStop(1, "rgba(255,140,60,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // конус света вниз на стол
      ctx.save(); ctx.translate(lamp.x, lamp.y); ctx.scale(1, 2.1);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.26);
      g.addColorStop(0, `rgba(255,205,140,${0.10 * a})`); g.addColorStop(1, "rgba(255,190,120,0)");
      ctx.fillStyle = g; ctx.fillRect(-w * 0.3, 0, w * 0.6, h);
      ctx.restore();
      // пылинки
      const da = 0.25 + 0.75 * fade;
      for (const p of parts) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(now * 0.0004 + p.ph) * 0.006 + wind * p.z) * dt;
        const hw = halfW(p.y);
        if (p.y > h + 8 || Math.abs(p.x - lamp.x) > hw * 1.6 + 40) spawn(p, true);
        const c = Math.max(0, 1 - Math.abs(p.x - lamp.x) / hw), near = Math.min(1, Math.max(0, (p.y - lamp.y) / 60));
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * p.tw + p.ph));
        const al = (0.10 + 0.9 * c * near) * tw * da * (0.6 + 0.4 * fl) * p.z;
        if (al < 0.02) continue;
        ctx.globalAlpha = Math.min(1, al);
        ctx.drawImage(spr, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    tilt.apply(dt);
    requestAnimationFrame(frame);
  }
  return {
    resize, setLamp,
    start() { requestAnimationFrame(frame); },
    fadeTo(v, instant) { fadeT = v; snap = !!instant; },
    kick(dir) { wind = -dir * 0.55; },
    get count() { return parts.length; },
  };
})();

/* ===== Параллакс от наклона телефона ===== */
const tilt = (() => {
  let tx = 0, ty = 0, cx = 0, cy = 0, base = null;
  const needsAsk = typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function";
  if (!needsAsk && "ondeviceorientation" in window) {
    addEventListener("deviceorientation", e => {
      if (e.beta == null || e.gamma == null) return;
      const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
      let x, y;
      if (ang === 90) { x = e.beta; y = -e.gamma; }
      else if (ang === 270 || ang === -90) { x = -e.beta; y = e.gamma; }
      else { x = e.gamma; y = e.beta; }
      if (!base) base = [x, y];
      const c = v => Math.max(-1, Math.min(1, v / 15));
      tx = -c(x - base[0]) * 2; ty = -c(y - base[1]) * 1.4;       // в процентах
      base[0] += (x - base[0]) * 0.002; base[1] += (y - base[1]) * 0.002;   // медленно привыкаем к новой позе
    });
  }
  return {
    apply(dt) {
      const k = Math.min(1, dt / 120);
      const nx = cx + (tx - cx) * k, ny = cy + (ty - cy) * k;
      if (Math.abs(nx - cx) < 0.001 && Math.abs(ny - cy) < 0.001) return;
      cx = nx; cy = ny;
      const p = slides[idx].firstElementChild.firstElementChild;
      p.style.transform = `translate3d(${cx.toFixed(3)}%,${cy.toFixed(3)}%,0)`;
    },
  };
})();

/* ===== Старт ===== */
function onResize() { fx.resize(); fx.setLamp(TABLES[idx], imgOf(idx)); if (zoomed) { closeSheet(); } }
addEventListener("resize", onResize);
(async () => {
  place(0); caption();
  fx.resize();
  await loadFirst(idx);
  fx.setLamp(TABLES[idx], imgOf(idx));
  fx.fadeTo(1);
  fx.start();
  $("loader").classList.add("done");
  // соседи — следом, остальные — когда станут соседями
  Promise.all([load(idx + 1), load(idx - 1)]);
})();

// для проверки роботом
window.__hall = {go, goTo, openSheet, closeSheet, place, get idx() { return idx; }, get zoomed() { return zoomed; }, get busy() { return busy; }, fx, TABLES, T};
