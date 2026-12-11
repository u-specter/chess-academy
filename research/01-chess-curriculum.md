# 01. Учебная программа по шахматам: как учат сильнейшие школы и что из этого взять в «Академию»

Направление: chess-curriculum. Дата исследования: 2026-12-11.
Цель: собрать программу от «как ходят фигуры» до сильного клубного уровня, разложить её по этапам приложения (Тактика / Дебют / Стратегия / Эндшпиль, плюс этап 0) и привязать каждую тактическую тему к тегу задач Lichess.

## Обозначения доказательств

- **[прочитано: URL]** — страницу или файл я открыл в этой сессии и видел то, что пишу.
- **[известно, не открывал]** — сведения из общей эрудиции или из поисковой выдачи. Я их не проверял, опираться на них нельзя без проверки.
- Шахматных позиций, ходов и решений из памяти в отчёте нет. Названия дебютов даны без ходов.
- Номеров страниц книг нет. В макете урока есть поле «источник (книга, страница)». Его заполнять только по реально открытому источнику.

Сервисы, которые не открылись (не считаются прочитанными): `lichess.org/practice` (Cloudflare, 403), `qualitychess.co.uk` (бот-проверка Anubis), страницы товаров `newinchess.com` (Anubis), `simonandschuster.*` (403), Google Books API (429), `librarything.com` (403), `eduarchive.fide.com` (404), российские школьные PDF на `*.gosuslugi.ru` / `*.edu.yar.ru` (недоступны или это сканы без текста).

---

## 0. Главное коротко

1. **Все сильные программы начинают с этапа «Правила и основы».** Так устроены Steps Method (Step 1), Lichess Learn, учебная программа ФИДЕ из 20 уроков, ChessKid (уровни Pawn–Rook) и Chess.com «Learn To Play». В макетах приложения этапа 0 нет, его нужно добавить.
2. **Ни одна из прочитанных программ не идёт по схеме «вся тактика → весь дебют → вся стратегия → весь эндшпиль».** Steps на каждой ступени смешивает тактику, дебют и окончания. Капабланка открывает книгу простыми матами и пешечными окончаниями. Значит, четыре этапа приложения лучше сделать **параллельными ветками, а порядок задавать уровнями У0–У5** и связями «сначала изучи» между ветками (раздел 4).
3. **Опорный скелет — Steps Method (Stappenmethode).** Это 6 ступеней с потолками рейтинга 800 / 1400 / 1600 / 1750 / 1900 / 2100 [прочитано: https://www.chess-steps.com/ и страницы `books-step-N.php`]. Тактика разбита на «кирпичики» со стратегией поиска для каждого. Позиционная игра начинается со Step 4 [прочитано: https://www.chess-steps.com/chess-steps-explained]. Но страница Step 2 пишет: «The first principles of tactics and positional play are introduced in the second step» [прочитано: https://www.chess-steps.com/books-step-2.php]. То есть первые позиционные принципы появляются уже на Step 2, а систематически позиционные факторы разбираются со Step 4 (исправлено при проверке). Полное оглавление всех ступеней — в Приложении А.
4. **Для задач по тактике есть открытая база Lichess.** В ней 6 217 718 задач с темами, лицензия CC0 [прочитано: https://database.lichess.org/]. В исходниках Lichess 73 видимых тега тем [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/modules/puzzle/src/main/PuzzleTheme.scala]. По выборке из базы посчитаны доля и медианный рейтинг задач по каждому тегу (раздел 5).
5. **У нескольких классических тем тега нет:** «бешеная фигура» (десперадо), встречный шах, жертва на h7 («греческий дар»), блокирование, батарея, вечный шах и пат как ресурс. Для них нужны вручную подобранные или собранные агентом наборы. Перегрузку Lichess относит к тегу `deflection` («Sometimes also called "overloading"»).
6. **Механика повторений.** Статья поддержки на support.chess.com про MoveTrainer описывает 8 уровней повтора с интервалами от 4 часов до 6 месяцев, у каждого хода свой таймер [прочитано: https://support.chess.com/en/articles/10319267-when-will-the-variations-be-ready-for-my-review]. Что MoveTrainer — система Chessable, подтверждает статья ФИДЕ [прочитано: https://www.fide.com/from-flashcards-to-chessable/]. Это хороший образец для «реванша».

---

## 1. Шкалы уровня: их четыре, и смешивать их нельзя

| Шкала | Значения | Что это за рейтинг | Источник |
|---|---|---|---|
| Ступени Steps Method | Step 1 до 800, 2 до 1400, 3 до 1600, 4 до 1750, 5 до 1900, 6 до 2100 | Какой это рейтинг (ФИДЕ, национальный, KNSB), сайт не уточняет | [прочитано: https://www.chess-steps.com/] и страницы `books-step-1.php` … `books-step-6.php` |
| Звания тренеров ФИДЕ | DI — «typically, teaching players rated up to 1200»; NI — 1201–1700; FI — 1701–2200; FT — свыше 2200 | Рейтинг учеников, по контексту ФИДЕ | [прочитано: https://handbook.fide.com/chapter/B072023] |
| Классы в книге Silman's Complete Endgame Course (по обзору chess.com) | Unrated до 999; E 1000–1199; D 1200–1399; C 1400–1599; B 1600–1799; A 1800–1999; Expert 2000–2199; Master 2200–2399 | Какой рейтинг, в обзоре не сказано | [прочитано: https://www.chess.com/news/view/endgames-are-fun] |
| Рейтинг задачи Lichess | Glicko-2: каждая попытка считается партией игрока против задачи | Это рейтинг задачи, а не игрока ФИДЕ | [прочитано: https://database.lichess.org/] |

**Мои уровни У0–У5 (это мой синтез, а не чья-то официальная шкала).** Они привязаны к ступеням Steps, потому что только у Steps полностью открыто содержание каждой ступени:

| Уровень приложения | Привязка к Steps | Рядом по шкале ФИДЕ-тренеров | Рабочее название |
|---|---|---|---|
| У0 | Step 1 (до 800) | DI | Правила и первые навыки |
| У1 | Step 2 (до 1400) | DI → NI | Начальный: базовая тактика |
| У2 | Step 3 (до 1600) | NI | Думать на ход вперёд, первые окончания |
| У3 | Step 4 (до 1750) | NI | Подготовительный ход, первые позиционные идеи |
| У4 | Step 5 (до 1900) | FI | Сильный клубный: структура, линии, ладейные окончания |
| У5 | Step 6 (до 2100) | FI | Кандидатский: самостоятельная работа |

Граница «сильного клубного» уровня в задаче — это У4–У5.

---

## 2. Таблица источников

### 2.1. Методики и программы обучения

| Источник | Автор, издатель, год | Уровень | Что покрывает | Язык | Доступность | Доказательство |
|---|---|---|---|---|---|---|
| **Steps Method / Stappenmethode / Chess-Steps** | Rob Brunia, Cor van Wijgerden; разработан в 1987; по словам сайта, «Embraced by the Royal Dutch Chess Federation» и стал самым популярным методом в Нидерландах | 6 ступеней, от 0 до 2100; для детей младше 8 лет есть Stepping Stones 1–2 | Step 1 — все правила; Steps 2–3 — тактика по «кирпичикам»; со Step 3 — пешечные окончания; со Step 4 — позиционная игра (первые принципы позиционной игры, по странице Step 2, вводятся уже там — исправлено при проверке); Steps 5–6 — стратегия эндшпиля. Каждая ступень: пособие для тренера (Manual) и рабочая тетрадь (Workbook), плюс тетради Plus / Extra / Mix. «A typical page has a title indicating the problem and 12 puzzles diagrammed». Step 6 — уже книга для самостоятельной работы, решения «one move deeper» | EN, NL (оригинал); русское издание не проверял | Платные книги, открытой лицензии нет | [прочитано: https://www.chess-steps.com/chess-steps-explained], [прочитано: https://www.chess-steps.com/books-step-1.php] … `books-step-6.php` |
| **Звания тренеров ФИДЕ (TRG)** | FIDE Trainers' Commission, Handbook B07 | DI ≤1200 … FT >2200 | Только уровни и звания. Тем для лекций в регламенте нет («universally accepted methods and practices of leading trainers») | EN | Бесплатно | [прочитано: https://handbook.fide.com/chapter/B072023] |
| **Публикации TRG** | FIDE Trainers' Commission | — | На странице только ссылка на Dropbox-архив «all previous TRG publications», без списка | EN | Архив не открывал | [прочитано: https://trainers.fide.com/publications/] |
| **FIDE Chess in Education (EDU)** | Курсы Preparation of Teachers (звание School Instructor) и Preparation of Lecturers | Учителя школ | Выпускникам дают «Chess Curriculum: A Teacher's Guide», 6 месяцев ChessKid Premium и др. Содержание гайда я не видел | EN, FR, AR | Гайд, судя по странице, только для выпускников | [прочитано: https://www.fide.com/?p=50939]; гайд — [известно, не открывал] |
| **«Curriculum Chess for Refugees»** | Anastasiya Karlovich, Martina Skogvall; World Chess Federation (FIDE); дата создания PDF — 2023 | Абсолютные новички | 20 уроков: доска → пешка → ладья → слон → ферзь → конь → король → шах → мат → виды ничьей и пат → превращение → рокировка → мат в 1 ход → взятие на проходе → центр и развитие → мат двумя ладьями → мат ферзём → детский мат и ловушки → мат ладьёй → простая тактика | EN | Бесплатный PDF, лицензию в просмотренной части не нашёл | [прочитано: https://www.fide.com/docs/presentations/Curriculum%20Chess%20for%20Refugees.pdf] |
| **Правила шахмат ФИДЕ (Laws of Chess)** | FIDE Handbook E01, «Applied from 01/01/2023» (последняя открытая мной редакция) | Этап 0 | Рокировка 3.8.2; взятие на проходе 3.7.3.1–2; превращение 3.7.3.3–4; мат 5.1.1; пат 5.2.1; мёртвая позиция 5.2.2; соглашение 5.2.3; троекратное повторение 9.2; 50 ходов 9.3; автоматическая ничья при 75 ходах и пятикратном повторении 9.6; касание фигуры 4.3 | EN | Бесплатно | [прочитано: https://handbook.fide.com/chapter/E012023] |

### 2.2. Советская и российская школа

| Источник | Автор, издатель, год | Уровень | Что покрывает | Язык | Доступность | Доказательство |
|---|---|---|---|---|---|---|
| **«Шахматы, первый год, или Там клетки черно-белые чудес и тайн полны»** | И. Г. Сухин | 1-й класс | Правила и основы в сказочной подаче | RU | Платно | Сама книга — [известно, не открывал]. Её существование и место в курсе подтверждает аннотация 2-го года: «Данный учебник продолжает курс … и следует за учебником "Шахматы, первый год, или Там клетки черно-белые чудес и тайн полны"» [прочитано: https://www.labirint.ru/books/473838/] |
| **«Шахматы, второй год, или Играем и выигрываем»** | И. Г. Сухин; «Духовное возрождение», 2017 (6-е изд.) | 2-й класс | В комплект входят программа, задачник, рабочие тетради, тетрадь для проверочных работ и пособие для учителя | RU | Платно | [прочитано: https://www.labirint.ru/books/473838/] |
| **«Шахматы в начальной школе: первый год обучения»** | И. Г. Сухин; АСТ, серия «Шахматная школа», 256 с., 6+ | Начинающие дети | «Шахматный материал растворен в остросюжетной фантастической сказке»: правила, термины, история фигур, этика | RU | Платно | [прочитано: https://ast.ru/book/shakhmaty-v-nachalnoy-shkole-pervyy-god-obucheniya-833131/]. Это другое издание, не книга «…Там клетки…» |
| **«Шахматы в школе», 2-й год обучения, методическое пособие** | Е. А. Прудникова, Е. И. Волкова; «Просвещение», 2019 (3-е изд.) | Начальная школа | Построено по рабочей программе «Шахматы в школе» и ФГОС НОО. Темы уроков на странице не приведены | RU | Платно | [прочитано: https://www.labirint.ru/books/569644/] |
| **Юсупов: Build Up Your Chess / Boost Your Chess / Chess Evolution** | Артур Юсупов; Quality Chess. По Open Library: Build Up Your Chess 1 — 2008, 264 с. | От основ (Fundamentals) до мастерства (Mastery) | Структура «3 серии × 3 уровня»: темы (тактика, стратегия, эндшпиль, расчёт, дебют) равномерно распределены по 9 томам | EN; переводы не проверял | Платно | Метаданные: [прочитано: https://openlibrary.org/search.json?title=Build+Up+Your+Chess&author=Yusupov]. Структура и содержание — [известно, не открывал] (страница издателя закрыта бот-проверкой) |
| **Дворецкий, Юсупов: «Школа будущих чемпионов» (School of Future Champions)** | Edition Olms, 5 томов: Secrets of Chess Training; Opening Preparation; Endgame Technique; Positional Play; Secrets of Creative Thinking. По Open Library: Secrets of Chess Training — Olms Education, 2006, 219 с. | Сильные юниоры (У5 и выше) | Курс, основанный на занятиях авторов с «talented young players» | EN (оригинал RU) | Платно | [прочитано: https://www.chess.com/news/view/dvoretsky-yusupov-s-final-volume], [прочитано: https://openlibrary.org/search.json?q=Dvoretsky+Yusupov] |
| **Авербах: Chess Endings: Essential Knowledge** (русское название «Что надо знать об эндшпиле» — [известно, не открывал]) | Ю. Авербах; Pergamon, первое издание по OL — 1966, 137 с. | У2–У4 | Базовые окончания | EN (по OL) | Платно, старые издания | Метаданные: [прочитано: https://openlibrary.org/search.json?title=Chess+Endings%3A+Essential+Knowledge&author=Averbakh]. Содержание — [известно, не открывал] |
| **Шерешевский: «Стратегия эндшпиля» (Endgame Strategy)** | М. Шерешевский; Pergamon Press 1985, 218 с.; позже New in Chess и Everyman | У4–У5 | Стратегия эндшпиля | EN (для издания 1985 OL указывает также rus) | Платно | Метаданные: [прочитано: https://openlibrary.org/search.json?title=Endgame+Strategy&author=Shereshevsky]. Содержание — [известно, не открывал] |
| **Блох: «Комбинационные мотивы» и «Комбинационное искусство»** | М. В. Блох. «Комбинационные мотивы» — «более 1400 заданий, очень подробно классифицированным по комбинационным мотивам… помогает развитию комбинационного зрения… рассчитано на шахматистов-разрядников». «Комбинационное искусство» — свыше 1400 комбинаций, у каждого задания числовая оценка сложности. Open Library: «Combinational motifs», 2005, 304 с. | У2–У5 | Тактика по мотивам | RU, EN | Платно | [прочитано: https://www.koob.ru/bloch_m/combination_motifs], [прочитано: https://www.koob.ru/bloch_m/combination_art_bloh]. **Книгу с названием «Комбинационное зрение» я не нашёл.** Это словосочетание есть только в аннотации «Комбинационных мотивов». Скорее всего, в задании имелась в виду эта книга |
| **Костров, Рожков: «Шахматный решебник»** (не подтверждено) | — | У0–У2 | Задачники по ступеням | RU | Платно | [известно, не открывал]. При проверке: серия «Шахматный решебник» на «Лабиринте» значится за одним В. В. Костровым (например, «Шахматный решебник. Мат королю», Литера, 2021) [прочитано: https://www.labirint.ru/books/392084/]. Совместная книга Кострова и П. П. Рожкова, найденная при проверке, называется «1000 шахматных задач. Решебник» (по годам обучения). Это видно только по библиографической карточке на avidreaders.ru — сайте с сомнительным правовым статусом, поэтому её стоит перепроверить по ISBN (не подтверждено) |

### 2.3. Классика (до 1930-х)

| Источник | Автор, год | Уровень | Что покрывает | Язык | Доступность | Доказательство |
|---|---|---|---|---|---|---|
| **Chess Fundamentals** | Х. Р. Капабланка; по OL первое издание 1921 (G. Bell and Sons) | У0–У4 | Глава I «First principles: endings, middle-game and openings»: простые маты, превращение, пешечные окончания, ценность фигур, общая стратегия дебюта, контроль центра, ловушки. Глава II: оппозиция, конь и слон, мат конём и слоном, ферзь против ладьи. Главы III–IV: атака, инициатива. Главы V–VI: ладейные окончания, пешки, «дыра». Первая фраза курса: «The first thing a student should do, is to familiarise himself with the power of the pieces. This can best be done by learning how to accomplish quickly some of the simple mates.» | EN | Project Gutenberg #33870, «Public domain in the USA» | [прочитано: https://www.gutenberg.org/ebooks/33870], полный текст [прочитано: https://www.gutenberg.org/cache/epub/33870/pg33870.txt] |
| **My System (Mein System)** | А. Нимцович; брошюры 1925–1927 | У4–У5 | Ч. I «Элементы»: центр, игра по открытым линиям, игра на 7-й и 8-й горизонталях, проходные пешки, связка, вскрытые шахи, размен, пешечная цепь. Ч. II «Позиционная игра» (в т. ч. контроль центра фигурами). Ч. III — 50 партий | DE, EN, RU и др. | Много изданий. Правовой статус переводов я не проверял | [прочитано: https://en.wikipedia.org/wiki/My_System] (через API Википедии) |
| **Common Sense in Chess** | Эмануил Ласкер; конспект 12 лекций, прочитанных в Лондоне весной 1895 | У2–У4 | Общие принципы всех стадий партии, в т. ч. «rules of quick development» в дебюте | EN | archive.org, издание J. S. Ogilvie [1910]. Поле метаданных `possible-copyright-status = NOT_IN_COPYRIGHT` — это оценка архива, не юридическое заключение | [прочитано: https://archive.org/metadata/commonsenseinche00laskrich], текст [прочитано: https://archive.org/download/commonsenseinche00laskrich/commonsenseinche00laskrich_djvu.txt] |
| **Lasker's Manual of Chess (Lehrbuch des Schachspiels)** | Эмануил Ласкер, 1925 | У3–У5 | 6 частей: The Elements of Chess, The Theory of the Openings, The Combination, Position Play, The Aesthetic Effect in Chess, Examples and Models | DE, EN | Издания Dover, Russell | [прочитано: https://en.wikipedia.org/wiki/Lasker%27s_Manual_of_Chess] |
| **Chess and Checkers: the Way to Mastership** | **Эдвард** Ласкер (другой человек, не Эмануил) | У0–У2 | Шахматы и «checkers» — англо-американские шашки, не русские и не международные | EN | Gutenberg #4913; также Chess Strategy (#5614) | [прочитано: https://www.gutenberg.org/ebooks/search/?query=lasker]. Для шашечного направления: правила там другие |

### 2.4. Современные стандарты

| Источник | Автор, издатель, год | Уровень | Что покрывает | Язык | Доступность | Доказательство |
|---|---|---|---|---|---|---|
| **100 Endgames You Must Know** (+ Workbook) | Jesús de la Villa; New in Chess, первое издание по OL — 2008; Workbook — 2019 | У3–У5 | Оглавление Workbook 2019. Совпадает ли оно с главами основной книги, не проверено; обзор chess.com, судя по выдаче, называет те же первые пять глав. Главы: базовые окончания; конь против пешки; ферзь против пешки; ладья против пешки; ладья против двух пешек; одноцветные слоны (С+п против С); слон против коня с одной пешкой; разноцветные слоны (С+2п против С); Л+п против Л; Л+2п против Л; пешечные окончания; другие соотношения | EN; переводы не проверял | Платно; есть курс на Chessable | Workbook: [прочитано: https://www.newinchess.com/media/wysiwyg/product_pdf/9076.pdf]. Оглавление основной книги отдельно не видел. Метаданные: [прочитано: https://openlibrary.org/search.json?title=100+Endgames+You+Must+Know&author=de+la+Villa] |
| **Fundamental Chess Endings** | Karsten Müller, Frank Lamprecht; Gambit, 2001, 416 с. (OL) | У4 и выше (справочник) | «first truly modern one-volume endgame encyclopaedia», проверена по эндшпильным таблицам; правила-подсказки и принципы | EN | Платно | [прочитано: http://www.gambitbooks.com/books/Fundamental_Chess_Endings.html] |
| **Dvoretsky's Endgame Manual** | Марк Дворецкий; Russell Enterprises, 2006, 413 с. (OL) | У5 и выше | Теория эндшпиля для сильных игроков; есть курс на Chessable | EN | Платно | [прочитано: https://openlibrary.org/search.json?title=Dvoretsky%27s+Endgame+Manual&author=Dvoretsky], [прочитано: https://www.chess.com/article/view/the-best-endgame-courses-on-chessable] |
| **Silman's Complete Endgame Course: From Beginner to Master** | Jeremy Silman; Siles Press, 528 с. | У0–У5 | Окончания по классам рейтинга: Unrated — «mating the sole king and preventing stalemate»; E — «minor piece against queen», «some basic pawn endings», «opposition»; D — «pawn endgames», «piece against pawn»; C — «minor pieces endings», Лусена и Филидор; B — разноцветные слоны; A — «difficult pawn endings», ферзевые; Expert — «the last, most difficult theoretical endings»; Master — «two weakness», «activating the king» | EN | Платно | [прочитано: https://www.silmanjamespress.com/shop/chess/silmans-complete-endgame-course/], [прочитано: https://www.chess.com/news/view/endgames-are-fun] |
| **Chess: 5334 Problems, Combinations and Games** | László Polgár; Black Dog & Leventhal, 1994, 1104 с. (OL) | У0–У3 | По описанию издателя: «306 problems for checkmate in one move, 3,412 mates in two moves, 744 mates in three moves, 144 simple endgames, and 128 tournament game combinations». Цифру «600 miniature games» я видел только в поисковой выдаче. Без неё перечисленное даёт 4 734 из 5 334 | EN | Платно | [прочитано: https://www.hachettebookgroup.com/titles/bruce-pandolfini/chess/9781579125547/], [прочитано: https://openlibrary.org/works/OL2931936W/editions.json] |
| **Understanding Chess Tactics** | Martin Weteschnik; Quality Chess, 2006, 235 с. (OL) | У1–У3 | Главы (по поисковой выдаче): связка, вскрытое нападение, «reloader», двойной удар, перегрузка или промежуточный ход, мат, рентген | EN; русский перевод «Понимание шахматной тактики» — [известно, не открывал], видел только ссылку в выдаче | Платно | Метаданные: [прочитано: https://openlibrary.org/search.json?title=Understanding+Chess+Tactics&author=Weteschnik]. Главы — [известно, не открывал] (выдержка закрыта бот-проверкой) |
| **How to Reassess Your Chess** | Jeremy Silman; по OL первое издание 1991 (Thinkers Press, затем Siles Press). Что 4-е издание вышло в 2010 — [известно, не открывал] | У3–У5 | Стратегия «дисбалансов»: лёгкие фигуры, пешечная структура, пространство, материал, линии, диагонали и поля, развитие, инициатива. «Thinking technique» из 5 шагов после проверки тактики | EN | Платно | [прочитано: https://en.wikipedia.org/wiki/Jeremy_Silman] (через API), [прочитано: https://openlibrary.org/search.json?title=Reassess+Your+Chess&author=Silman] |

### 2.5. Онлайн-курсы

| Источник | Уровень | Что покрывает | Язык | Доступность | Доказательство |
|---|---|---|---|---|---|
| **Lichess Learn** | У0 | 4 категории, 18 этапов, примерно 110 упражнений (по числу `fen:` в исходниках). Chess pieces: ладья, слон, ферзь, король, конь, пешка. Fundamentals: взятие, защита, сражение, шах в 1 ход, выход из шаха, мат в 1 ход. Intermediate: расстановка, рокировка, взятие на проходе, пат. Advanced: ценность фигур, шах в два хода. Этапы `draw` и `fork` в коде закомментированы | Есть RU-перевод (lila `translation/dest/learn/ru-RU.xml`) | Бесплатно; код под AGPL-3.0+ | [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/ui/learn/src/stage/list.ts], [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/COPYING.md] |
| **Lichess Practice** | У1–У4 | 5 разделов. «Маты»: матование фигурами I–II, шаблоны матов I–IV, мат слоном и конём. «Основные тактические приёмы»: связка, линейный удар, вилка, вскрытое нападение, двойной шах, перегруженные фигуры, промежуточный ход, рентген. «Продвинутая тактика»: цугцванг, перекрытие, жертва на h7, отвлечение, завлечение, слабое превращение, бешеная фигура, встречный шах, подрыв, «зачистка» (clearance). «Пешечные эндшпили»: ключевые поля, оппозиция, ладейная пешка на 7-й против ферзя. «Ладейные эндшпили»: ладейная пешка на 7-й, Лусена и Филидор, сложные и практические ладейные эндшпили | EN, RU | Бесплатно. Структура разделов — в коде (AGPL). Лицензию самого содержания этюдов я не устанавливал | [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/modules/practice/src/main/PracticeSections.scala], [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/translation/dest/practice/ru-RU.xml] |
| **Lichess Puzzles (база задач)** | У0–У5+ | 6 217 718 задач; файл обновлён 2026-12-02. Поля CSV: `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate`. Важно для показа: «FEN is the position before the opponent makes their move… The second move is the beginning of the solution» | Названия тем есть на RU | **CC0**: «Use them for research, commercial purpose, publication, anything you like» | [прочитано: https://database.lichess.org/] |
| **lichess-org/chess-openings** | У2 и выше | Названия дебютов. В исходных файлах `a.tsv`–`e.tsv` только поля eco, name, pgn. Поля uci и epd есть только в генерируемой папке `dist/` (исправлено при проверке). В файлах `a.tsv`–`e.tsv` 3 865 строк данных | EN | **CC0** («As a collection of facts, this data set is in the public domain… released under the CC0») | [прочитано: https://raw.githubusercontent.com/lichess-org/chess-openings/master/README.md] |
| **Chess.com Lessons** | У0–У5 | Фильтры: Openings, Strategy, Tactics, Endgames, Master Games, Attacking. Метки Beginner или Mastery. Для новичков курс «Learn To Play» (12 уроков). Прогресс «Learning Rank» начинается с Pawn | EN и др. | Какие курсы бесплатны, страница не сообщает | [прочитано: https://www.chess.com/lessons] |
| **ChessKid** | Дети, У0–У4 | Уровни Pawn → Knight → Bishop → Rook → Queen → King, затем SuperKing. Pawn: знакомство с фигурами. Knight: шах, мат, пат. Bishop: мат ферзём, «Rook Roller». Rook: рокировка, особые ходы пешек, мат по последней горизонтали, первые ходы 1–2. Queen: висячие фигуры, подсчёт, двойной удар, вилка, связка, линейный удар, вскрытые атаки и двойной шах, мат ладьёй. King: проходные, оппозиция, цугцванг, батареи, жертва на h7, разноцветные слоны. SuperKing: меньшинственная атака и др. | EN | Free или Premium — на странице не указано | [прочитано: https://www.chesskid.com/lessons] |
| **Chessable (MoveTrainer)** | У2 и выше | Интерактивные версии книг, в т. ч. «100 Endgames You Must Know», «Dvoretsky's Endgame Manual», «Silman's Complete Endgame Course». С 2021 года — «Official Chess Learning Partner» ФИДЕ. По статье поддержки support.chess.com о MoveTrainer, повторение идёт так: 4 ч → 1 день → 3 дня → 1 неделя → 2 недели → 1 месяц → 3 месяца → 6 месяцев; «Each move in a variation has its own timer»; при ошибке следующий повтор приходит раньше, при просрочке с ошибкой — сброс на уровень 1 | EN | Курсы платные и бесплатные | [прочитано: https://support.chess.com/en/articles/10319267-when-will-the-variations-be-ready-for-my-review], [прочитано: https://www.fide.com/from-flashcards-to-chessable/], [прочитано: https://www.chess.com/article/view/the-best-endgame-courses-on-chessable] |

---

## 3. Как программы выстраивают порядок тем

1. **Steps Method** [прочитано: https://www.chess-steps.com/chess-steps-explained]:
   - «Most attention is given to tactics… chops all tactics into little building blocks… offers a search strategy for every subject». Тактика — главный материал на Steps 1–5.
   - «Chess-Steps starts dealing with positional factors in Step 4». При этом на странице Step 2: «The first principles of tactics and positional play are introduced in the second step» [прочитано: https://www.chess-steps.com/books-step-2.php] (исправлено при проверке). Позиционные идеи вводятся через эндшпиль: на Step 4 есть уроки «weak pawn» и «endgame strategy».
   - Порог освоения: «Students with 3 or more mistakes a page may need extra attention» (страница = 12 задач). Если играет слабее, чем решает, — повторить ступень по тетрадям Extra или Plus.
   - Обязательна практика партиями: «When a student only solves chess puzzles, but never plays games, he/she won't be able to implement the learned knowledge».
2. **Капабланка** начинает со «силы фигур» через простые маты. Сразу за ними идут превращение и пешечные окончания, и только потом дебют [прочитано: https://www.gutenberg.org/cache/epub/33870/pg33870.txt].
3. **Lichess Learn**: фигуры → взятие и защита → шах и мат → особые правила → ценность фигур. Тактики в Learn нет: этап вилки в коде закомментирован.
4. **Учебная программа ФИДЕ из 20 уроков**: после правил идут мат в 1, центр и развитие, базовые маты, ловушки и только в конце простая тактика.
5. **ChessKid**: на уровне Queen тактика идёт вместе с «Learning to Count». Окончания (оппозиция, проходные) — только на уровне King.
6. **Silman (окончания)** и **Steps 3–6** одинаково начинают эндшпиль с пешечных окончаний и окончаний «фигура против пешки». Лусена и Филидор — класс C (1400–1599) у Сильмана, ладейные окончания — Step 5.

Вывод для приложения: этапы — это **ветки-категории**. Внутри каждой ветки темы упорядочены по уровням У0–У5. На одном уровне открываются темы сразу из нескольких веток. Связи между ветками обязательны: например, «мат ферзём» (эндшпиль) требует «мат в 1» (этап 0).

---

## 4. Сводная таксономия по этапам

Колонки:
- **ID** — код темы.
- **Нужно до** — какие темы надо изучить раньше.
- **У** — уровень по моей шкале из раздела 1.
- **Где встречается** — сокращения: S1–S6 = Steps 1–6 (Plus — тетрадь Plus); LL = Lichess Learn; LP = Lichess Practice; CK = ChessKid; FR = учебная программа ФИДЕ для беженцев (номер урока); Cap = Капабланка (номер параграфа); Nim = Нимцович, «Элементы»; SCEC = Silman's Complete Endgame Course; dlV = de la Villa (глава Workbook); Las = Ласкер; Sil = Silman, дисбалансы.

### Этап 0. «Правила и основы» (предлагается добавить)

| ID | Тема | Нужно до | У | Где встречается |
|---|---|---|---|---|
| R01 | Доска: горизонтали, вертикали, диагонали, координаты | — | 0 | S1 «Board and pieces»; FR1 |
| R02 | Ходы фигур. Порядок в источниках разный: LL — ладья, слон, ферзь, король, конь, пешка; FR — пешка, ладья, слон, ферзь, конь, король | R01 | 0 | S1; LL; FR2–7; CK Pawn |
| R03 | Нападение, взятие, защита | R02 | 0 | S1 «Attack and capture», «Defending»; LL capture / protection / combat |
| R04 | Шах и три способа защиты | R03 | 0 | S1; LL check1 / outOfCheck; FR8; CK Knight |
| R05 | Мат; мат в 1 ход | R04 | 0 | S1 «Mate (1)(2)»; LL checkmate1; FR9, FR13; CK Knight |
| R06 | Рокировка: условия по 3.8.2 | R04 | 0 | Laws 3.8.2; S1; LL; FR12; CK Rook |
| R07 | Превращение пешки | R02 | 0 | Laws 3.7.3.3; FR11; Cap §2 |
| R08 | Взятие на проходе | R02 | 0 | Laws 3.7.3.1–2; S1; LL; FR14 |
| R09 | Ничьи: пат, троекратное повторение, 50 ходов, мёртвая позиция, соглашение; автоматические 75 ходов и пятикратное повторение | R05 | 0 | Laws 5.2, 9.2, 9.3, 9.6; S1 «Draw»; LL stalemate; FR10; CK Knight |
| R10 | Ценность фигур, выгодный размен, подсчёт | R03 | 0 | LL value; S1 «Profitable exchange»; Cap §5; CK «Learning to Count» |
| R11 | Двойной удар (знакомство) | R03, R10 | 0 | S1 «Twofold attack» |
| R12 | Нотация: полная (S1), краткая (S2) | R01 | 0–1 | S1, S2 |
| R13 | Касание фигуры (для игры за доской) | — | 0 | Laws 4.3 |
| R14 | Базовые маты: ферзём, двумя ладьями | R05 | 0 | S1 «Mating with the queen»; FR16–17; CK Bishop; LP «Матование фигурами I». Эти же темы дублируются в эндшпиле как E01–E02 |

### Этап 1. Тактика

| ID | Тема | Нужно до | У | Где встречается |
|---|---|---|---|---|
| T01 | Незащищённая («висячая») фигура | R03, R10 | 1 | CK Queen «Hanging Pieces!»; S1 Plus «Winning material» |
| T02 | Двойной удар и вилка: ферзь, конь, ладья, слон, король | R11 | 1 | S2 «Double attack: queen (1)(2)», «knight», «RBQK»; LP «Вилка»; CK Queen |
| T03 | Связка (полная и относительная) | T01 | 1 | S2 «The pin»; LP; CK Queen |
| T04 | Уничтожение защиты (взятие защитника) | T01 | 1 | S2 «Eliminating the defence»; LP «Подрыв» (undermining) |
| T05 | Вскрытое нападение | T02 | 1 | S2 «Discovered attack»; LP; CK Queen |
| T06 | Мат по последней горизонтали | R05 | 1 | CK Rook «Back Rank Mates» |
| T07 | Мат в 2 хода | R05 | 1 | S2 «Mate in two»; Polgár (3 412 матов в 2) |
| T08 | Защита от мата и от угроз | T06 | 1 | S2 «Defending against mate»; S3 «Threats» |
| T09 | Линейный удар | T03 | 1–2 | LP «Линейный удар»; CK Queen |
| T10 | Вскрытый шах, двойной шах | T05 | 2 | S3 «Discovered and double check»; LP «Двойной шах» |
| T11 | Нападение на связанную фигуру; связанная фигура — плохой защитник; защита от связки | T03 | 2 | S3 «Attack on a pinned piece», «Pinned pieces», «Defending against a pin» |
| T12 | Защита от двойного удара | T02 | 2 | S3 «Defending against a double attack» |
| T13 | Рентген | T09 | 2 | S3 «X-ray»; LP «Рентген» |
| T14 | Промежуточный ход | T02, T03 | 2 | S3 Plus «The intermediate move»; LP «Промежуточный ход» |
| T15 | Мат через доступ к королю, матовые конструкции | T07 | 2 | S3 «Mate through access» / «Access and mating patterns»; LP «Шаблоны матов I–IV» |
| T16 | Слабое превращение | R07 | 2–3 | S3 Plus «Under-promotion»; LP «Слабое превращение» |
| T17 | Перегрузка | T04 | 2–3 | LP «Перегруженные фигуры»; Weteschnik (по выдаче) |
| T18 | Батарея | T05 | 2 | CK King «Batteries» |
| T19 | Перекрытие (уничтожение защиты перекрытием) | T04 | 3 | S4 «Interfering»; LP «Перекрытие» |
| T20 | Завлечение («магнит», завлечение под связку) | T02, T03 | 3 | S4 «Luring», «The magnet», «The pin: luring»; LP «Завлечение» |
| T21 | Блокирование | T04 | 3 | S4 «Blocking» |
| T22 | Освобождение поля или линии | T05 | 3 | S4 «Clearing»; LP «Зачистка» |
| T23 | Отвлечение | T04 | 3 | LP «Отвлечение» |
| T24 | Преследование и нацеливание (двойной удар с подготовкой) | T02 | 3 | S4 «Chasing and targeting» |
| T25 | Ловля фигуры | T01 | 3 | S4 Plus «Trapping» |
| T26 | Атака на рокированного короля | T15 | 3 | S4 «Attack on the king»; S5, S6 «King's attack» |
| T27 | Жертва на h7 («греческий дар») | T26 | 3–4 | LP «Жертва на h7»; CK King |
| T28 | «Бешеная фигура» (десперадо) | T01 | 3 | LP «Бешеная фигура» |
| T29 | Встречный шах | R04 | 3 | LP «Встречный шах» |
| T30 | Вечная связка, вечный шах, пат как спасительный ресурс | R09 | 2–4 | S1, S3, S5 «Draw»; S2 Plus «Stalemate»; S5 Plus «Eternal pins» |
| T31 | Цугцванг в тактике | T07 | 4 | LP «Цугцванг»; S5 Plus «Zugzwang» |
| T32 | Тихий ход в комбинации | T07 | 4–5 | Тег `quietMove` (медиана 2122) |
| T33 | Расчёт: «думать вперёд», мини-план | T07 | 2–5 | S3 «Mini plan»; S4 «Thinking ahead»; S6 «Tactics» (решения на ход глубже) |

### Этап 2. Дебют

| ID | Тема | Нужно до | У | Где встречается |
|---|---|---|---|---|
| D01 | Цели дебюта: центр, развитие, безопасность короля | R06, R10 | 1 | Cap §6 «General strategy of the opening», §7 «Control of the centre»; FR15 «Center and development»; S2 «The 3 golden rules» (содержание урока не видел, только название); Las «rules of quick development»; CK Rook «First Moves 1–2» |
| D02 | Ловушки: детский мат, атака на f2/f7 | D01, T01 | 1 | FR18 «Scholars mate and other traps»; Cap §8 «Traps»; тег `attackingF2F7` |
| D03 | Завершение развития, типичные ошибки | D01 | 2 | S3 «Completing the opening», «The opening»; S3 Plus «Development», «Vulnerability in the opening» |
| D04 | Король в центре, наказание за отставание в развитии | D03, T26 | 3–4 | S4 Plus «Vulnerability in the opening»; S5 Plus «King in the middle»; S6 «The king in the middle»; теги `exposedKing` и `opening` |
| D05 | Дебютное преимущество, материал и время (темп, гамбиты) | D03 | 3–4 | S4 «Opening advantage»; S5 «Material and time» |
| D06 | Знакомство с дебютами по семействам и ECO (только названия и идеи) | D03 | 2–3 | Названия из `lichess-org/chess-openings` (CC0); `OpeningTags` у задач до 20-го хода |
| D07 | Свой репертуар и его повторение (интервальное повторение) | D06 | 4–5 | Chessable MoveTrainer; S5, S6 «The opening» |
| D08 | Переход в миттельшпиль: пешечная структура после дебюта | D06, ST07 | 4–5 | Секреты дебютной подготовки (Дворецкий, Юсупов, том 2; содержание не видел) |

Замечание: в прочитанных программах для У0–У3 дебют — это **принципы**, а не варианты. У Steps на каждую ступень по 1–2 дебютных урока. Зубрёжку вариантов имеет смысл вводить не раньше У4.

### Этап 3. Стратегия

| ID | Тема | Нужно до | У | Где встречается |
|---|---|---|---|---|
| ST01 | Активность и подвижность фигур | R10 | 1–2 | S2 «Activity of pieces»; S3, S6 «Mobility»; S5 Plus «Activity» |
| ST02 | Центр и централизация | D01 | 2–4 | Nim «The center»; Cap §7 |
| ST03 | Мини-план, планирование | T33 | 2–5 | S3 «Mini plan»; S2 Plus «Route planner»; Las («plan» в Position Play); Sil «thinking technique» |
| ST04 | Слабые пешки | ST01 | 3 | S4 «Weak pawns»; Cap §31 «Some salient points about pawns» |
| ST05 | Проходная пешка | R07 | 3 | S4 «The passed pawn»; S6; Nim «The passed pawns» |
| ST06 | Седьмая (и восьмая) горизонталь | ST01 | 3–4 | S4, S5 «Seventh rank»; Nim |
| ST07 | Пешечная структура, пешечная цепь, использование пешек | ST04 | 4 | S5 «Using pawns» (в описании ступени — «pawn structure»); Nim «The pawn-chain»; Sil «Pawn structure» |
| ST08 | Сильное поле, форпост, «дыра» | ST07 | 4 | S5 «Strong square» / «Strong outpost»; Cap §33 «The influence of a "hole"» |
| ST09 | Открытая линия | ST01 | 4 | S5 «Open file»; Nim «Play on the open files»; Sil «Control of open files, diagonals, and squares» |
| ST10 | Материальный перевес и его реализация | T01 | 3–5 | S4 «Material advantage»; S6 «Advantage in the ending»; Дворецкий и Юсупов, «Endgame Technique» |
| ST11 | Материал и время, развитие, инициатива | D05 | 4 | S5 «Material and time»; Cap глава IV «The initiative»; Sil «Development», «Initiative» |
| ST12 | Слон или конь; два слона | ST01 | 4–5 | S6 «Bishop or knight?», «Bishops»; Cap §14; Sil «Superior minor piece» |
| ST13 | Размен как стратегическое средство | R10 | 4 | Nim «Exchanging» |
| ST14 | Атака на короля как план | T26 | 4–5 | Cap глава III; S5 «Attack on the king»; S6 «King's attack» |
| ST15 | Стратегическая защита | T08 | 4–5 | S5 «Defending»; S6 «Defending» |
| ST16 | Дисбалансы и пространство | ST07, ST12 | 5 | Sil (дисбалансы) |
| ST17 | Профилактика | ST16 | 5 | Nim: Джон Уотсон отмечает, что книга популяризировала «prophylaxis and pawn chains»; курс Chess.com «Prophylactic Thinking» |
| ST18 | Разбор собственных партий | — | все | Steps: «The analysis of a game is a great opportunity to address the positional aspects»; S4, S5 «Analysing a position» |

### Этап 4. Эндшпиль

| ID | Тема | Нужно до | У | Где встречается |
|---|---|---|---|---|
| E01 | Мат ферзём | R05 | 0 | S1; LP «Матование фигурами I»; CK Bishop; FR17; SCEC Unrated |
| E02 | Мат двумя ладьями | R05 | 0 | FR16; CK Bishop «Rook Roller!» |
| E03 | Мат ладьёй | E01 | 1 | S2 «Mating with the rook»; FR19; Cap §1; CK Queen |
| E04 | Пат как защитный ресурс; как не запатовать | R09 | 0–2 | S1 «Draw»; S2 Plus «Stalemate»; SCEC Unrated «preventing stalemate» |
| E05 | Квадрат пешки, гонка пешек | R07 | 2 | S3 «The square of the pawn»; S5 «Pawn race»; Cap §12 |
| E06 | Ключевые поля | E05 | 2 | S3 «Key squares (1)(2)»; LP «Ключевые поля» |
| E07 | Оппозиция | E06 | 2 | LP «Оппозиция»; Cap §13; SCEC E; CK King |
| E08 | Ладейная пешка | E07 | 2 | S3 Plus «The rook pawn» |
| E09 | Конь против пешки | E05 | 3 | dlV гл. 2; SCEC D («piece against pawn») |
| E10 | Ферзь против пешки | E05 | 3 | S4 «Queen against pawn»; LP «Ладейная пешка на 7-й против ферзя»; dlV гл. 3 |
| E11 | Стратегия пешечных окончаний; прорыв | E07 | 3–4 | S4 «Strategy in pawn endings»; S5 «Breakthrough»; S6 «Pawn ending»; dlV гл. 11 |
| E12 | Ладья против пешки, ладья против двух пешек | E10 | 4 | S5 «Rook against pawn»; dlV гл. 4–5 |
| E13 | Л+п против Л: позиции Лусены и Филидора | E12 | 3–4 | LP «Базовые ладейные эндшпили: Лусена и Филидор»; SCEC C; dlV гл. 9 |
| E14 | Практические ладейные окончания | E13 | 4–5 | S5 «Rook endings»; S6 «Rook endgame»; LP (сложные и практические); Cap §28–29; dlV гл. 10 |
| E15 | «Не тот» слон; слон против пешек | E05 | 4 | S5 Plus «The wrong bishop», «Bishop against pawn(s)» |
| E16 | Разноцветные слоны | E15 | 4–5 | dlV гл. 8; SCEC B; CK King |
| E17 | Одноцветные слоны; слон против коня | E15 | 5 | dlV гл. 6–7 |
| E18 | Ферзевые окончания | E10 | 5 | S5 Plus «Queen endings»; SCEC A |
| E19 | Цугцванг, треугольник, обход | E07 | 3–5 | S5 Plus «Zugzwang»; SCEC: в списке тем книги есть Triangulation, Outflanking, Trebuchet |
| E20 | Мат слоном и конём | E01 | 4–5 | LP «Мат слоном и конем»; Cap §15 |
| E21 | Ферзь против ладьи | E18 | 5+ | Cap §16 |
| E22 | Эндшпильная стратегия: активный король, принцип двух слабостей, реализация перевеса | E11, ST10 | 4–5 | S4 «Endgame strategy»; S6 «Advantage in the ending»; SCEC Master («two weakness», «activating the king»); Шерешевский (содержание не видел) |
| E23 | Крепость | E22 | 5+ | По выдаче, у de la Villa в конце раздел о крепостях — [известно, не открывал] |

---

## 5. Тактика и теги задач Lichess

### 5.1. Как проверено

- **Список тегов** взят из `categorized` в `PuzzleTheme.scala` (последний коммит файла — 2026-11-17) [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/modules/puzzle/src/main/PuzzleTheme.scala]. Английские названия — из [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/translation/source/puzzleTheme.xml], русские — из [прочитано: https://raw.githubusercontent.com/lichess-org/lila/master/translation/dest/puzzleTheme/ru-RU.xml].
- **Сколько тегов.** Видимых уникальных тегов **73** (не считая `mix`). Скрипт насчитал 75 записей в 10 группах: `mix` — это режим, а `mate` повторяется в двух группах. Не являются тегами: `mix` («Сборная солянка»), `playerGames`, `puzzleDownloadInformation`, `promotePawnToQueenRookOrMinor` (это текст описания) и скрытый `checkFirst`.
- **Выборка.** Я взял первые 30 МБ файла `lichess_db_puzzle.csv.zst` (ровно 30 000 000 байт; с 30 МиБ получается другая выборка — 627 777 задач; уточнено при проверке): 598 865 задач из 6 217 718 (около 9,6%), PuzzleId от `00008` до `5xzRj`. Все 73 тега в выборке встречаются, посторонних тегов нет. Ниже доля задач с тегом и **медианный рейтинг задачи Lichess**. Это не рейтинг ФИДЕ, а только ориентир сложности.

### 5.2. Тактические темы курса и теги

| ID | Тема курса | Тег Lichess | Название Lichess на RU | Соответствие | Доля в выборке | Медианный рейтинг | Есть в LP |
|---|---|---|---|---|---|---|---|
| T01 | Висячая фигура | `hangingPiece` | Незащищённая фигура | точно | 3,66% | 1353 | — |
| T02 | Двойной удар, вилка | `fork` | Вилка | точно. Определение Lichess: «A move where a piece attacks two or more opposing pieces simultaneously», то есть вилка — любой двойной удар одной фигурой | 12,77% | 1307 | Вилка |
| T03 | Связка | `pin` | Связка | точно | 5,99% | 1635 | Связка |
| T04 | Уничтожение защиты | `capturingDefender` | Уничтожение защитника | точно для взятия защитника («Removing a piece that is critical to defence of another piece…»). Для «eliminating the defence» у Steps (там ещё перекрытие и блокирование) — **приблизительно** | 0,66% | 1602 | Подрыв (приблизительно) |
| T05 | Вскрытое нападение | `discoveredAttack` | Вскрытое нападение | точно | 5,05% | 1463 | Вскрытый шах и вскрытое нападение |
| T06 | Мат по последней горизонтали | `backRankMate` | Мат на последней горизонтали | точно | 3,42% | 774 | Шаблоны матов |
| T07 | Мат в 2 | `mateIn2` | Мат в два хода | точно | 13,36% | 1082 | — |
| T07+ | Мат в 3, 4, 5 и более | `mateIn3` / `mateIn4` / `mateIn5` | Мат в 3 хода / в 4 хода / в 5 или более ходов | точно | 3,24% / 0,49% / 0,10% | 1324 / 1710 / 2048 | — |
| T08 | Защита от мата и угроз | `defensiveMove` | Защитный ход | приблизительно. Определение Lichess: «A precise move or sequence of moves that is needed to avoid losing material or another advantage»; по медиане это трудные задачи | 6,03% | 2040 | — |
| T09 | Линейный удар | `skewer` | Линейный удар | точно | 2,23% | 1290 | Линейный удар |
| T10 | Вскрытый шах | `discoveredCheck` | Вскрытый шах | точно | 1,74% | 1672 | (в «Вскрытых нападениях») |
| T10 | Двойной шах | `doubleCheck` | Двойной шах | точно | 0,53% | 1623 | Двойной шах |
| T11 | Нападение на связанную фигуру | `pin` | Связка | приблизительно (отдельного тега нет) | — | — | — |
| T12 | Защита от двойного удара | — | — | **тега нет** (частично `defensiveMove`) | — | — | — |
| T13 | Рентген | `xRayAttack` | Рентген | точно | 0,36% | 1378 | Рентген |
| T14 | Промежуточный ход | `intermezzo` | Промежуточный ход | точно | 1,16% | 1683 | Промежуточный ход |
| T15 | Матовые конструкции | 19 тегов `*Mate`, таблица 5.3 | — | точно | — | — | Шаблоны матов I–IV |
| T16 | Превращение / слабое превращение | `promotion` / `underPromotion` | Превращение / Слабое превращение | точно | 2,39% / 0,02% | 1477 / 2152 | Слабое превращение |
| T16+ | Продвинутая пешка | `advancedPawn` | Продвинутая пешка | точно | 6,17% | 1636 | — |
| T17 | Перегрузка | `deflection` | Отвлечение | **отдельного тега нет**, но описание `deflection` прямо включает перегрузку: «Sometimes also called "overloading"» | (см. T23) | (см. T23) | Перегруженные фигуры |
| T18 | Батарея | — | — | **тега нет** | — | — | — |
| T19 | Перекрытие | `interference` | Перекрытие | точно | 0,37% | 1696 | Перекрытие |
| T20 | Завлечение | `attraction` | Завлечение | точно | 3,66% | 1669 | Завлечение |
| T21 | Блокирование | — | — | **тега нет** (`interference` — другой приём) | — | — | — |
| T22 | Освобождение поля или линии | `clearance` | Освобождение линии или поля | точно | 1,34% | 1883 | Зачистка |
| T23 | Отвлечение | `deflection` | Отвлечение | точно | 4,35% | 1547 | Отвлечение |
| T24 | Преследование и нацеливание | — | — | **тега нет**; приблизительно `fork` | — | — | — |
| T25 | Ловля фигуры | `trappedPiece` | Ловля фигуры | точно | 1,10% | 1669 | — |
| T26 | Атака на короля | `kingsideAttack` / `queensideAttack` / `exposedKing` | Атака на королевском фланге / Атака на ферзевом фланге / Открытый король | точно | 8,74% / 1,53% / 2,99% | 1179 / 1264 / 1813 | — |
| T26+ | Жертва (общая) | `sacrifice` | Жертва | точно (общий признак) | 7,59% | 1664 | — |
| T27 | Жертва на h7 | — | — | **тега нет**; приблизительно `kingsideAttack` + `sacrifice` | — | — | Жертва на h7 |
| T28 | Бешеная фигура (десперадо) | — | — | **тега нет** | — | — | Бешеная фигура |
| T29 | Встречный шах | — | — | **тега нет** | — | — | Встречный шах |
| T30 | Вечный шах, пат как спасение | `equality` (цель «уравнять») | Уравнение | приблизительно: отдельных тегов «пат» и «вечный шах» нет | 0,21% | 1844 | — |
| T31 | Цугцванг | `zugzwang` | Цугцванг | точно | 1,05% | 1972 | Цугцванг |
| T32 | Тихий ход | `quietMove` | Тихий ход | точно | 4,20% | 2122 | — |
| T33 | Длина расчёта | `oneMove` / `short` / `long` / `veryLong` | Одноходовая / Двухходовая / Трёхходовая / Многоходовая задача | фильтр сложности, а не тема | 14,81% / 50,18% / 26,04% / 8,13% | 905 / 1330 / 1729 / 2111 | — |
| D02 | Атака на f2/f7 | `attackingF2F7` | Атака f2 или f7 | точно | 0,76% | 1068 | — |
| — | Коллинеарный ход (новый тег) | `collinearMove` | Коллинеарный ход | в программах не встречается | 0,13% | 2002 | — |
| — | Особые ходы в задачах | `castling` / `enPassant` | Рокировка / Взятие на проходе | точно; как правило это этап 0, но задачи с этими тегами трудные | 0,04% / 0,14% | 2309 / 2034 | — |

Соответствие «точно» проверено по текстам описаний (`*Description`) в `puzzleTheme.xml` для каждого тега в таблице.

Уточнение при проверке про перегрузку (T17). В автоматическом разметчике задач Lichess есть отдельный тег `overloading`: `if deflection(puzzle): … elif overloading(puzzle): tags.append("overloading")`. Но функция `overloading()` всегда возвращает `False` [прочитано: https://github.com/ornicar/lichess-puzzler/blob/master/tagger/cook.py, строки 65–68 и 282–283]. Поэтому тега `overloading` в базе нет: в выборке из 598 865 задач он не встретился ни разу. Значит, отдельно задачи на перегрузку не размечаются. Попадают ли они в `deflection`, зависит от эвристики `deflection()` (там же, строка 397 и далее). Описание темы называет перегрузку синонимом отвлечения, но что все задачи на перегрузку размечены `deflection`, это вывод, а не проверенный факт.

Темы без тега: батарея, блокирование, защита от двойного удара, преследование и нацеливание, жертва на h7, десперадо, встречный шах, пат и вечный шах. «Мельница» не встретилась ни в одной открытой мной программе, тега для неё тоже нет. Для этих тем задачи придётся подбирать вручную, через агента «Библиотеки» или брать из этюдов Lichess Practice. У этюдов отдельно нужно выяснить лицензию.

### 5.3. Матовые конструкции (19 тегов)

Названия на русском — из `ru-RU.xml`. В скобках доля в выборке и медианный рейтинг.

`backRankMate` Мат на последней горизонтали (3,42%, 774) · `doubleBishopMate` Мат двумя слонами (0,06%, 822) · `bodenMate` Мат Бодена (0,07%, 905) · `pillsburysMate` Мат Пиллсбери (1,10%, 936) · `smotheredMate` Спёртый мат (0,39%, 960) · `operaMate` Оперный мат (1,04%, 980) · `arabianMate` Арабский мат (0,13%, 1054) · `epauletteMate` Эполетный мат (0,36%, 1106) · `swallowstailMate` Мат «Ласточкин хвост» (0,14%, 1141) · `hookMate` Хук-мат (0,17%, 1157) · `cornerMate` Угловой мат (0,17%, 1164) · `blindSwineMate` Мат двумя ладьями по предпоследней горизонтали (0,10%, 1167) · `anastasiaMate` Мат Анастасии (0,13%, 1190) · `morphysMate` Мат Морфи (0,12%, 1194) · `dovetailMate` Мат «ласточкин хвост» (0,07%, 1212) · `triangleMate` Треугольный мат (0,12%, 1258) · `killBoxMate` Мат «Смертельная коробка» (0,09%, 1367) · `vukovicMate` Мат Вуковича (0,04%, 1496) · `balestraMate` Мат Балестра (0,02%, 1542).

Важно для локализации: в русском переводе Lichess названия `dovetailMate` и `swallowstailMate` почти совпадают («ласточкин хвост»). В интерфейсе их надо развести.

### 5.4. Теги для других этапов

- **Эндшпиль:** `endgame` (50,06%, 1364), `pawnEndgame` (3,68%, 1809), `rookEndgame` (5,43%, 1378), `bishopEndgame` (1,37%, 1778), `knightEndgame` (0,85%, 1744), `queenEndgame` (1,16%, 1441), `queenRookEndgame` (0,74%, 1023). Внимание: это **тактические** задачи, которые возникли в эндшпиле, а не теоретические позиции вроде Лусены. Для тем E05–E23 нужны отдельные позиции из книг, Practice или эндшпильных таблиц.
- **Дебют:** `opening` (4,77%, 1302) и поле `OpeningTags` (заполняется для задач, начинающихся до 20-го хода).
- **Цель и источник:** `advantage`, `crushing`, `equality`, `mate`; `master`, `masterVsMaster`, `superGM`.

Грубая оценка по всей базе: умножить выборку примерно на 10,4. Тогда редких тегов будет около тысячи-двух: `balestraMate` ≈ 1 400, `underPromotion` ≈ 1 100, `castling` ≈ 2 500. Это экстраполяция, а не подсчёт.

---

## 6. Что это значит для «Академии» (в рамках этого направления)

1. **Добавить этап 0 «Правила и основы»** (R01–R14). На его основе удобно сделать вводный тест для выбора стартового уровня.
2. **Карта курса:** 4 этапа остаются вкладками-ветками, но кружки внутри помечены уровнем У0–У5. Тема открывается, когда пройдены её «Нужно до», в том числе из других веток. Экзамен лучше ставить на каждый **уровень** этапа, а не только в конец этапа. Это предложение, его надо согласовать (см. вопросы).
3. **Задачи по тактике:** брать из базы Lichess (CC0) по тегу и окну **рейтинга задачи Lichess**. Эти окна не связаны с шкалой Steps и с рейтингом ФИДЕ, их нужно калибровать на реальных учениках. Отправная точка — квартили рейтинга задач в выборке (Q1 / медиана / Q3): `mateIn1` 698 / 904 / 1119; `backRankMate` 567 / 774 / 1029; `mateIn2` 854 / 1082 / 1346; `hangingPiece` 948 / 1353 / 1805; `fork` 1010 / 1307 / 1707; `skewer` 999 / 1290 / 1689; `discoveredAttack` 1156 / 1463 / 1854; `pin` 1313 / 1635 / 2019. Пример для У1: брать нижнюю половину по каждому тегу (от минимума до медианы).
4. **Порог освоения темы:** у Steps 3 и более ошибок на 12 задач означают «нужно внимание». Отсюда возможное правило: тема пройдена при ≤2 ошибках из 12. Это идея, а не проверенная норма.
5. **«Реванш»:** в дизайне правило «пока не решена дважды подряд». Его можно совместить с интервалами Chessable (4 ч → 1 д → 3 д → 1 нед → …) и при ошибке сбрасывать задачу на короткий интервал.
6. **Дебют на У0–У3** — принципы и ловушки. Варианты и репертуар — с У4. Названия дебютов брать из `chess-openings` (CC0).
7. **Авторское право:** книги Steps, Юсупова, de la Villa и др. можно использовать только как ориентир для структуры тем. Позиции из них в приложение не копировать. Свободны: база задач и дебютов Lichess (CC0), текст Капабланки (Gutenberg, «Public domain in the USA»). Код Lichess (Learn и структура Practice) — под AGPL-3.0+: заимствование кода накладывает условия AGPL.

---

## Приложение А. Steps Method: оглавление всех ступеней

Источник: [прочитано: https://www.chess-steps.com/books-step-1.php] … `books-step-6.php`. Названия уроков оставлены в оригинале.

| Ступень | Потолок | Основные уроки | Уроки тетради Plus |
|---|---|---|---|
| Step 1 (рекомендуемый возраст 8+) | 800 | Board and pieces; Moves of the pieces; Attack and capture; The pawn; Defending; Check and getting out of check; Mate (1); Mate (2); Castling; Profitable exchange; Twofold attack; Draw; Mating with the queen; Taking 'en passant'; The notation (15 уроков) | Winning material; Defending; Mate; Board vision; Defending against mate; Draws; Creating mate; The passed pawn |
| Step 2 | 1400 | Activity of pieces; Double attack: queen (1); Double attack: queen (2); The pin; Eliminating the defence; The 3 golden rules; Mate in two; Double attack: knight; Mating with the rook; Double attack: RBQK; Discovered attack; Defending against mate; Short notation (13) | Mate; Pawn endings; The opening; Defending; Route planner; Working out mate; Stalemate; Winning material; Playing rules |
| Step 3 | 1600 | Completing the opening; Discovered and double check; Attack on a pinned piece; Mate through access; The square of the pawn; Eliminating the defence; Defending against a double attack; Mini plan; Draw; X-ray; The opening; Defending against a pin; Mobility; Key squares (1); Pinned pieces; Threats; Key squares (2) (17) | The X-ray effect; Pinned pieces; The rook pawn; The intermediate move; Vulnerability in the opening; Mini plans; Mate; Elimination of the defence; Under-promotion; Development; Pinning; Defend against mate; The square of the pawn; The discovered attack |
| Step 4 | 1750 | Opening advantage; Interfering; Luring; Blocking; Thinking ahead; The pin: luring; The passed pawn; Eliminating the defence; The magnet; Weak pawns; Material advantage; Chasing and targeting; Attack on the king; Seventh rank; Endgame strategy; Clearing; Queen against pawn (17) | Attacking the king; Vulnerability in the opening; Interfering; Blocking; Draws; Trapping; Mini-plans; Pawn endings; Discovered attack; Endgame technique; Chess problems |
| Step 5 (последняя ступень для групповых занятий) | 1900 | Material and time; Mate; Breakthrough; Using pawns; Pawn race; Seventh rank; Discovered attack; Pin; The opening; Rook against pawn; Strong square; Defending; Rook endings; Attack on the king; Open file; Draw (16) | Activity; Pawn endings; King in the middle; The wrong bishop; Vulnerability; Queen endings; Defending; Eternal pins; Bishop against pawn(s); Zugzwang |
| Step 6 (книга для самостоятельной работы) | 2100 | The king in the middle; The passed pawn; Strategy; Mobility; Draw; The opening; Tactics; Pawn ending; Bishop or knight?; King's attack; Advantage in the ending; Bishops; Defending; Rook endgame (14) | Тетради Plus для Step 6 на странице нет. 1320 позиций по тем же темам, плюс 26 разделов Mix, — это содержимое основной рабочей тетради (Workbook), а не Plus (исправлено при проверке) |

---

## Что не покрыто

1. **Оглавления платных книг я не видел:** Юсупов (9 томов), Weteschnik (выдержка закрыта бот-проверкой), основная книга de la Villa (видел только Workbook), Авербах, Шерешевский, «How to Reassess Your Chess», «Школа будущих чемпионов». Об их содержании известно только из метаданных Open Library, Википедии или поисковой выдачи. В таблице это помечено.
2. **«Комбинационное зрение» Блоха:** книгу с таким названием я не нашёл. Есть «Комбинационные мотивы» и «Комбинационное искусство».
3. **Сухин, «Шахматы, первый год…»:** саму книгу не открывал. Темы школьных программ «Шахматы в школе» (Прудникова, Волкова, Уманская) по классам не получил: школьные PDF не открылись или оказались сканами. Скан программы для 1–4 классов лежит в `tool-results` сессии, без OCR.
4. **Федеральный стандарт спортивной подготовки по шахматам (Минспорт РФ)** и разрядные нормы ЕВСК не исследовал. Это возможный официальный российский каркас программы.
5. **FIDE EDU «Chess Curriculum: A Teacher's Guide»** известен только по названию. Архив публикаций TRG (Dropbox) не открывал.
6. **Страница Lichess Practice и страница тем задач** на lichess.org закрыты Cloudflare. Структура взята из исходного кода. Лицензию содержания этюдов Practice (позиции и тексты) не устанавливал.
7. **Медианы рейтинга** посчитаны по выборке примерно 9,6% базы (первые 30 МБ в порядке PuzzleId), а не по всей базе. Рейтинги задач Lichess и рейтинг ФИДЕ сопоставлять напрямую нельзя.
8. **Шкала У0–У5** — мой синтез поверх потолков Steps. Steps не уточняет, какой рейтинг имеется в виду. Связь с реальной силой игры не валидирована.
9. **Chess.com Lessons и Chessable:** не выяснял, какие курсы бесплатны. Каталог Chessable не загрузился (пустая страница).
10. **Шашки** (русские и международные) — вне этого направления. Edward Lasker «Chess and Checkers» относится к англо-американским шашкам.
11. **Русское издание Steps Method** и русские переводы Юсупова не проверял.

---

## Проверка

Независимая проверка 2026-12-11. Каждый факт заново выведен из первоисточника: страницы и файлы открыты заново, выводам отчёта я не доверял. Номера строк указаны по файлам в upstream-репозиториях, какими они были на дату проверки.

| Утверждение | Вердикт | Доказательство |
|---|---|---|
| C1. Шесть ступеней Steps с потолками 800 / 1400 / 1600 / 1750 / 1900 / 2100; какой это рейтинг, не уточняется | подтверждено | https://www.chess-steps.com/ — блок «Chess-Steps curriculum»: «Step 1 – Rating up to 800» … «Step 6 – Rating up to 2100». Те же цифры в заголовках https://www.chess-steps.com/books-step-1.php … `books-step-6.php` («Step N rating up to …»). Вид рейтинга нигде не назван |
| C2. 1987, Brunia и van Wijgerden; позиционные факторы со Step 4; 12 задач на странице; 3 и более ошибки = нужно внимание | подтверждено, с уточнением | https://www.chess-steps.com/chess-steps-explained: «developed in 1987 by Rob Brunia and Cor van Wijgerden», «Chess-Steps starts dealing with positional factors in Step 4», «A typical page has a title indicating the problem and 12 puzzles diagrammed», «Students with 3 or more mistakes a page may need extra attention». Уточнение: https://www.chess-steps.com/books-step-2.php — «The first principles of tactics and positional play are introduced in the second step» (поправлено в тексте) |
| C3. 6 217 718 задач, файл от 2026-12-02, CC0 с коммерческим использованием, поля CSV | подтверждено | https://database.lichess.org/ — «6,217,718 chess puzzles, rated, and tagged», «This file was last updated on 2026-12-02», список полей совпадает дословно; «Database exports are released under the Creative Commons CC0 license. Use them for research, commercial purpose, publication, anything you like» |
| C4. 73 уникальных видимых тега без mix, 19 матовых; нет десперадо, встречного шаха, жертвы на h7, батареи и блокирования | подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/modules/puzzle/src/main/PuzzleTheme.scala, строки 107–203: 10 групп, 75 записей; без `mix` и повтора `mate` остаётся 73. Группа `mateThemes`, строки 159–179, — 19 тегов. Поиск по файлу: `desperado`, `counter`, `greek`, `battery`, `block`, `h7` не найдены. Последний коммит файла — 2026-11-17 (https://github.com/lichess-org/lila/commits/master/modules/puzzle/src/main/PuzzleTheme.scala.atom) |
| C5. deflection: «Sometimes also called "overloading"»; fork — любой ход, где фигура нападает на две или более фигур | подтверждено (обе цитаты); вывод «задачи на перегрузку размечены deflection» — не подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/translation/source/puzzleTheme.xml, строка 50 (`deflectionDescription`) и строка 64 (`forkOpposingPiecesDescription`: «A move where a piece attacks two or more opposing pieces simultaneously»). В разметчике https://github.com/ornicar/lichess-puzzler/blob/master/tagger/cook.py, строки 65–68 и 282–283, `overloading()` всегда возвращает `False`. Поэтому отдельного тега нет, а попадут ли такие задачи в `deflection`, зависит от эвристики (см. уточнение в разделе 5.2) |
| C6. lila — GNU AGPL v3 or later, кроме файлов из COPYING.md | подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/COPYING.md, строки 3–12 («either version 3 of the License, or (at your option) any later version»), исключения — с 21-й строки. Для Learn важно: `public/images/learn/pieces` — под GPLv2+, а SVG в `ui/learn/src/apple.ts` — под CC0 |
| C7. Practice: 5 разделов, 7 / 8 / 10 / 3 / 4 этюда, перечисленный состав | подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/modules/practice/src/main/PracticeSections.scala, строки 9–72: checkmates 7; fundamental-tactics 8 (Pin, Skewer, Fork, DiscoveredAttacks, DoubleCheck, OverloadedPieces, Zwischenzug, XRay); advanced-tactics 10 (в т. ч. GreekGift, Desperado, CounterCheck); pawn-endgames 3; rook-endgames 4 (в т. ч. `stDesLucenaAndPhilidor`) |
| C8. Learn: 4 категории, 18 этапов, состав; draw и fork закомментированы | подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/ui/learn/src/stage/list.ts, строки 85–111 (6 + 6 + 4 + 2 = 18; `// draw,` и `// fork,` — строки 106–107). В 18 файлах этапов 110 вхождений `fen:` — это совпадает с «примерно 110 упражнений» |
| C9. chess-openings — общественное достояние, CC0 | подтверждено | https://raw.githubusercontent.com/lichess-org/chess-openings/master/README.md, раздел «Copyright»: «As a collection of facts, this data set is in the public domain… released under the CC0 Public Domain Dedication». Строк данных: 823 + 781 + 1250 + 644 + 367 = 3 865. Уточнение: поля uci и epd есть только в `dist/` (поправлено в тексте) |
| C10. DI до 1200, NI 1201–1700, FI 1701–2200, FT свыше 2200 | подтверждено | https://handbook.fide.com/chapter/B072023, п. 2.2 i–iv: «Typically, teaching players rated up to 1200», «from 1201 to 1700», «from 1701 to 2200», «over 2200» |
| C11. Правила ФИДЕ с 01/01/2023; ст. 9.6; ст. 3.8.2; ст. 3.7.3.1–2 | подтверждено | https://handbook.fide.com/chapter/E012023: «Approved by the FIDE General Assembly on 07/08/2022 Applied from 01/01/2023»; 9.6.1 — «at least five times», 9.6.2 — «at least 75 moves… by each player without the movement of any pawn and without any capture»; 3.8.2 (рокировка), 3.7.3.1–3.7.3.2 (en passant). Оглавление справочника https://handbook.fide.com/chapter/E01 на 2026-12-11 показывает редакцию 2023 года как последнюю |
| C12. MoveTrainer: 8 уровней, интервалы от 4 ч до 6 мес, у каждого хода свой таймер, сброс | подтверждено | https://support.chess.com/en/articles/10319267-when-will-the-variations-be-ready-for-my-review (от 15.01.2025): таблица Level 1–8 (4 hours, 1 day, 3 days, 1 week, 2 weeks, 1 month, 3 months, 6 months); «Each move in a variation has its own timer»; «If you make a mistake, the system resets the timing, giving you a shorter interval»; при опоздании «you may get a position wrong, and it will reset to Level 1». Оговорка: в статье это «approximate times» |
| C13. Gutenberg #33870, «Public domain in the USA» | подтверждено | https://www.gutenberg.org/ebooks/33870 — «Copyright: Public domain in the USA». Первая фраза курса — в https://www.gutenberg.org/cache/epub/33870/pg33870.txt, строка 273. Оговорка: это переработанное издание с предисловием от 1 сентября 1934 года |
| C14. Классы Silman: Unrated до 999 — мат одинокому королю и пат; E 1000–1199 — оппозиция; C 1400–1599 — Лусена и Филидор; Master 2200–2399 — две слабости и активный король | подтверждено (через WebFetch, без сырого HTML) | https://www.chess.com/news/view/endgames-are-fun — curl получил заглушку Cloudflare. Данные извлечены WebFetch (выжимка моделью): Unrated up to 999 «mating the sole king and preventing stalemate»; E 1000–1199 «opposition»; C 1400–1599 «rook endings such as the Lucena and Philidor positions»; Master 2200–2399 «two weakness», «activating the king». Цитаты отчёта дословно по HTML не сверены. Страница издателя https://www.silmanjamespress.com/shop/chess/silmans-complete-endgame-course/ подтверждает: 528 стр., Siles Press, темы Triangulation, Trebuchet, Outflanking, Principle of Two Weaknesses |
| C15. Karlovich и Skogvall; 20 уроков в указанном порядке | подтверждено | https://www.fide.com/docs/presentations/Curriculum%20Chess%20for%20Refugees.pdf: метаданные (Title «Curriculum Chess for Refugees», Subject «World Chess Federation (FIDE)», CreationDate 2023-10-09, 129 стр.), «Written by Anastasiya Karlovich and Martina Skogvall», оглавление LESSON ONE … LESSON TWENTY: SIMPLE TACTICS — состав и порядок совпадают |
| Выборка в разделах 5–6 (доли, медианы, квартили) | подтверждено (воспроизведено) | Скачаны первые 30 000 000 байт `https://database.lichess.org/lichess_db_puzzle.csv.zst`: 598 865 задач, последний PuzzleId `5xzRj`, 73 тега, посторонних нет. Совпали доли и медианы для hangingPiece, fork, pin, mateIn1, mateIn2, backRankMate, skewer, discoveredAttack, deflection, quietMove, balestraMate, underPromotion, castling, endgame, attackingF2F7, collinearMove, а также квартили из раздела 6, п. 3 |
| Прочее, проверенное попутно | подтверждено (Polgár и статья ФИДЕ о Chessable — через WebFetch, без сырого HTML) | Polgár: «306 … 3,412 … 744 … 144 … 128» — https://www.hachettebookgroup.com/titles/bruce-pandolfini/chess/9781579125547/. MoveTrainer — ПО Chessable, подпись «FIDE Official Chess Learning Partner», статья от 29.05.2021 — https://www.fide.com/from-flashcards-to-chessable/. Цитата Уотсона «prophylaxis and pawn chains» — https://en.wikipedia.org/wiki/My_System. Fundamental Chess Endings: «first truly modern one-volume endgame encyclopaedia» — http://www.gambitbooks.com/books/Fundamental_Chess_Endings.html. Оглавление Steps в Приложении А совпадает со страницами `books-step-1…6.php`, кроме колонки Plus у Step 6: в HTML-таблице страницы `books-step-6.php` строка «1320 positions diagrammed» стоит в столбце `<th>Workbook</th>` (поправлено). На https://www.chesskid.com/lessons есть уроки Batteries, The Greek Gift, Rook Roller!, Hanging Pieces!, Learning to Count, Back Rank Mates, First Moves, Minority Attack; к каким уровням они относятся, не сверял |
| Костров, Рожков, «Шахматный решебник» | не подтверждено | В тексте помечено (см. раздел 2.2). Серия «Шахматный решебник» — за одним Костровым: https://www.labirint.ru/books/392084/ |

**Исправлено и уточнено в тексте при проверке:**
1. Steps: первые позиционные принципы появляются уже на Step 2 (разделы 0, 2.1 и 3).
2. chess-openings: в исходных `a–e.tsv` нет полей uci и epd, они есть только в `dist/` (раздел 2.5).
3. Приложение А: у Step 6 1320 позиций и 26 разделов Mix — это основная тетрадь, а не Plus.
4. Раздел 5.1: «30 МБ» — это 30 000 000 байт, так выборка воспроизводится.
5. Раздел 5.2: добавлено уточнение про тег `overloading` в разметчике.
6. Раздел 2.2: строка «Костров, Рожков» помечена «(не подтверждено)».

**Что при проверке не открывалось заново** (верить этим ссылкам можно настолько, насколько им верил автор отчёта):
- запросы Open Library (метаданные Юсупова, Авербаха, Шерешевского, de la Villa, Weteschnik, Silman, Polgár);
- labirint.ru и ast.ru по книгам Сухина и Прудниковой с Волковой;
- koob.ru (Блох);
- archive.org (Ласкер);
- статьи Википедии Lasker's Manual of Chess и Jeremy Silman;
- PDF Workbook de la Villa на newinchess.com;
- https://www.chess.com/lessons, в том числе курс «Prophylactic Thinking»;
- статьи chess.com о курсах на Chessable и о последнем томе Дворецкого и Юсупова;
- https://www.fide.com/?p=50939 и https://trainers.fide.com/publications/;
- поиск Gutenberg по Эдварду Ласкеру;
- содержимое `translation/dest/practice/ru-RU.xml` и `translation/dest/learn/ru-RU.xml`: проверено только, что файлы существуют (HTTP 200).

Сфабрикованных источников не найдено. Все открытые при проверке URL существуют и содержат то, что им приписано, с поправками выше. Шахматных позиций и решений «из памяти» в отчёте нет. Раздел «Что не покрыто» на месте.
