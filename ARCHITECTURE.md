# ARCHITECTURE.md — Wave Notes

**Актуально на:** 2026-12-03 (подтверждённая база; новые пакеты см. PROGRESS.md)  
**Репозиторий:** BauRP/exact-screenshot-match  
**Рабочая ветка:** chatgpt/super-notes-stability-20261025  
**Последний подтверждённый код на момент утверждения редакции 2:** ac84a474525953217bbf192664848fa9e6b95a71  
**Подтверждённая APK-сборка на момент утверждения редакции 2:** [№1221 — completed/success](https://github.com/BauRP/exact-screenshot-match/actions/runs/47070094510); [Android CI №382 — completed/success](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545808). №1222 failure, см. PROGRESS.md.  
**Текущая оценка готовности кода 36 направлений:** см. актуальную [таблицу 36 направлений](docs/wave-notes-feature-progress.md). Подтверждённая APK оценка на 03.12.2026 при утверждении редакции 2 — 93,36%; далее сверять PROGRESS.md и актуальный CI. Это оценка программного кода, не телефонная приёмка.

> Этот документ описывает фактическую архитектуру исходников, а не только первоначальный план. Актуальные открытые задачи, историю изменений, риски и точку передачи см. в начале корневого PROGRESS.md. Постоянные правила разработки — AGENTS2.md. Корневой AGENTS.md принадлежит Lovable и не должен переписываться.

## Правила адресной работы и технической документации — редакция 3 от 03.12.2026

Процесс определён верхним блоком [AGENTS2.md](AGENTS2.md); актуальная очередь, остатки и CI — верх [PROGRESS.md](PROGRESS.md). Изучать только разделы непосредственно изменяемых подсистем и зависимостей. Не перечитывать архитектуру целиком и не повторять неизменный анализ причин ошибок. ARCHITECTURE обновляется только при фактическом изменении технического устройства, контрактов, данных, инвариантов или инфраструктуры; обычные исправления без архитектурных изменений, проценты и результаты CI сюда не дублировать.

Сохранять Offline First, безопасность, приватность, форматы и миграции, целостность файлов/вложений/заметок, резервное копирование, Android/WebView, OCR, native ads и PDF runs. Только необходимые новые тесты и повторные проверки по затронутым зависимостям; расширенные некритические тесты допустимы на этапе 2, все существующие обязательные тесты сохраняются. Объединять только доказанно дублирующие сборки с одинаковыми входами, конфигурациями и покрытием; различные Android/OCR проверки не удалять. Один APK на законченный программный пакет; без пассивного ожидания CI, следующий независимый блок готовить без отмены текущей проверки. Итоговый статус один раз; незавершённый CI сверить в следующем цикле. Новых архитектурных изменений этим документационным пакетом не внесено.

## Реализованный пакет 03.12.2026 — обмен и fail-fast

№32: withWaveShareCache очищает только созданный для обмена временный путь при исключении записи или передачи; исключение очистки не скрывает первопричину. После успешной передачи файл остаётся доступен получателю. CI: ранние JS-зависимости, native-ad patch, typecheck и четыре независимых теста перед Java/SDK, прочие проверки без изменения. Статус включения в рабочую ветку и проверки — PROGRESS.md.

## Текущий пакет 03.12.2026 — редактор и безопасная вставка

№15: индикатор шрифта всегда получает строку, неизвестное семейство не меняется в документе. №19: дефис в поиске команд нормализуется как пробел без изменения исходного диапазона удаления. №21/23/28: текст для автоматического RTL/LTR при вставке извлекается из копии DOM без запрещённых узлов и скрытого Tape; исходное содержимое и allowlist не расширены. Целевые регрессии в существующих скриптах; текущий CI и остатки см. PROGRESS.md.

## Действующие архитектурные границы ускорения — редакция 2 от 03.12.2026

Обязательный процесс: [AGENTS2.md](AGENTS2.md), редакция 3 с базовыми правилами редакции 2; текущий код, CI, остатки и очередь: верхний [PROGRESS.md](PROGRESS.md). Эта редакция заменяет прежний порядок работ, не изменяя фактической архитектуры или ТЗ. Подтверждённая база и оценки сверяются с handoff и [таблицей 36 направлений](docs/wave-notes-feature-progress.md), а не с историческими снимками ниже.

- 60% основных функций + 20% закрытия почти готовых + 20% необходимых исправлений/проверок = утверждённое 80/20. Два потока в одном рабочем цикле, P0 выше квоты. Не блокировать независимые группы из-за неделимого узла, отсутствующего исходного требования или внешнего блокера. Ориентир 4–6 связанных направлений при реальной возможности; завершённые согласованные сценарии важнее количества. Не придумывать дополнительные функции, не переписывать 2414-строчный редактор целиком ради ускорения.
- Переиспользовать существующие контракты ProseMirror, транзакционные операции и валидацию, не объединять несовместимые механизмы ради формальной экономии кода. Для №27/15/18 сохранить семантику неделимых узлов, marks, selection, Undo/Redo, ручные и автоматические границы. Не менять PDF per-character runs. №2/3/29 — стабильные ID, бинарные вложения IndexedDB, независимые копии, координаты/слои, сохранение при отмене/ошибке. №21/19/22/23/24/28 — allowlist безопасного импорта, лимиты, RTL, списки, ссылки, скрытый текст и история. №6/8/9/10/11 — pinned, порядок, постоянные ID, папки без циклов, границы страниц списка. №14/25/26/35 — общие настройки, CSS/геометрия, сохранение, доступность и mobile insets. №32/36 — оригиналы, вложения, временные файлы, разрешения, жизненный цикл записи и воспроизведения. Использовать существующие модели, менять только необходимые компоненты.
- Инварианты: Offline First, сохранение и восстановление, миграции, ID/вложения, безопасность, приватность, совместимость Android/WebView, OCR, native in-feed ads, PDF runs и все обязательные регрессии. SEC-01 остаётся блокером публичного выпуска; доступная безопасная миграция отдельно от действий владельца. Не ломать рабочую доставку. Debug APK не является публичным релизом. Ручная приёмка отдельно от программной готовности.
- **Целевой CI fail-fast (порядок реализован в текущем пакете, подтверждение нового CI отдельно):** после JS-среды и установки зависимостей ранний typecheck и независимые поведенческие тесты перед web build и дорогостоящей Java/Android подготовкой, если зависимостями это допускается. Тесты, которым нужны dist, сгенерированные файлы, Java, SDK или Android-артефакты, остаются после соответствующих стадий. Сохранить проверки native ads, OCR, сохранности, сборки и верификации APK, условия публикации и release/privacy-конфигурацию. Проверить реальные зависимости каждого шага; при внедрении сохранить все обязательные проверки и использовать один штатный полный APK workflow на завершённый пакет. Не отменять текущий CI мелким push. Существующий CI до отдельного изменения действует без изменений. TS2322 устранён в APK №1223, №1224 успешно прошёл после перестановки шагов; не использовать any/не отключать TypeScript ради прохождения.
- **Разработка параллельно выполнению CI (дополнение владельца 03.12.2026):** GitHub Actions проверяет конкретный SHA, а разработчик в оставшееся время текущего задания продолжает независимые функциональные задачи. Не ожидать завершения CI и не опрашивать его в цикле; итоговый статус проверять один раз по редакции 3, незавершённый CI сверять в следующем цикле; адресная сверка перед новым push только для предотвращения отмены обязательной проверки. Не отменять обязательную проверку нового пакета следующим обновлением ветки при cancel-in-progress; готовить следующий пакет отдельно от проверяемого SHA, сохранять точную ссылку на подготовленный коммит и его статус при недоступности безопасной публикации. Не выдавать неподтверждённый пакет за прошедший CI и не считать подготовленный вне согласованной ветки код опубликованным. Известный сбой и критические регрессии исправлять приоритетно, не наращивать зависимые изменения на сломанной основе. Все архитектурные инварианты, обязательные тесты, сборки и релизные ограничения сохраняются. Это правило процесса, а не изменение существующего workflow или фоновая разработка после окончания задания.
- При наличии полноценного checkout/Bun/SDK использовать локальные целевые тесты и typecheck; иначе CI с честным статусом. Поведенческие регрессии на пользовательский результат предпочтительнее одной проверки строк исходника; старые тесты не ослаблять. Не делать общую реструктуризацию, если нет доказанной необходимости.
- AGENTS2 — процесс, PROGRESS — активная матрица, handoff и журнал, ARCHITECTURE — только действующие архитектурные инварианты и фактические изменения. Историю сохранять и читать адресно, не дублировать журнал. Статус, проценты и скорость — в handoff/таблице; ориентир +0,50 п.п. не является нормой начисления или гарантией.

### Историческая редакция архитектурных границ 1 (заменена редакцией 2)

#### Действующие архитектурные границы ускорения — 03.12.2026

Владелец утвердил ускоренный процесс без изменения согласованного ТЗ, дизайна и архитектуры. Обязательный порядок работы — [AGENTS2.md](AGENTS2.md), раздел «Действующий регламент ускорения»; текущая очередь и проверяемые остатки — верхний блок [PROGRESS.md](PROGRESS.md); оценки — [таблица 36 направлений](docs/wave-notes-feature-progress.md). Этот раздел описывает инженерные границы, а не новую функциональность. Датированные уточнения ниже сохраняются как техническая история; текущие статусы подтверждать по PROGRESS и CI.

- Разрабатывать крупные связанные функциональные пакеты в существующей архитектуре. Цель — полностью закрывать 1–3 направления при реальной возможности, а не вносить мелкие улучшения ради процентов. Использовать существующие модули, контракты и общие компоненты, не переписывать рабочие подсистемы и не создавать дублирующую логику. В функциональном этапе действует 80% на реализацию, 20% на исправления и проверки; P0 имеет безусловный приоритет.
- №27/15/18: страницы, форматирование и составные блоки проверять как связанную модель Tiptap/ProseMirror. Для постраничного режима установить точный остаток по исходному ТЗ; не разрезать неделимые семантические узлы так, чтобы терялись идентичность, атрибуты, порядок, вложения или смысл. Проверять транзакции, выбор/курсор, Undo/Redo, сохранение и открытие документа. Остаток 99,9% нельзя закрыть формально.
- №2/3/29: сохранять идентификаторы медиа, целостность IndexedDB, векторные координаты/слои и независимость копий. Проверять рисунки, размеры фото, аннотации, отмену действий и восстановление вложений.
- №21/19/22/23/24/28: использовать существующие расширения редактора и безопасный импорт HTML. Сохранить allowlist, лимиты, логическое направление текста, историю, ссылки и семантику скрытого содержимого; не менять формат документа без проверенной совместимости.
- №6/8/9/10/11: сохранить иерархию папок, постоянные ID, сортировку, pinned, границы страниц, выделение, поиск, отсутствие циклов и безопасные операции над заметками. Не путать страницы списка с постраничным редактором.
- №14/25/26/35: применять существующие настройки, тему, CSS/геометрию и локализацию; сохранить читаемость, контраст, работу клавиатуры/выделения, мобильные insets и PDF text-overlay runs. Не заменять утверждённый дизайн.
- №32/36: не нарушать оригиналы заметок при обмене, отмене или ошибке; контролировать временные файлы, лимиты, разрешения, жизненный цикл записи/воспроизведения, идентичность источника аудио и освобождение ресурсов.
- Защищённые инварианты: Offline First, безопасность и приватность, сохранение, резервное копирование/восстановление, миграции и бинарные вложения, Android/WebView совместимость, OCR, native in-feed ads и PDF runs. Не отключать обязательные тесты; SEC-01 остаётся отдельным P0 публичного выпуска. Ручная приёмка на устройствах владельца отдельно от готовности кода.
- Проверочный цикл: точный критерий остатка, целевые поведенческие проверки и typecheck до push при доступности среды, один полный Android APK workflow на законченный кодовый пакет, исправление первопричин и необходимые повторные проверки. Не менять только строку теста вместо проверки поведения. Не отменять обязательный CI новым мелким push. Возможная перестановка дешёвых проверок перед тяжёлым Android setup требует анализа зависимостей и отдельной безопасной реализации; все обязательные проверки сохраняются. Глубокая интеграционная стабилизация после завершения функций не отменяет текущих обязательных проверок и P0.
- Документировать только фактические изменения архитектуры и новые инварианты; журнальные подробности хранить в PROGRESS.md, проценты — в существующей таблице, не дублировать их по файлам. Исторические материалы читать адресно и сохранять. Ориентир 2–3-кратного ускорения является целью процесса, не гарантией сроков или поводом менять код без необходимости.


### Изменение 03.12.2026 — активная страница и диапазон форматирования

№27/18: Автоматическое измеренное разбиение активной страницы теперь использует существующий внутренний планировщик длинных абзацев/списков/цитат/callout, независимо от позиции курсора. Для блока выше целого листа выполняется несколько безопасных разрезов в одной транзакции, а для обычного переполнения сохранён прежний режим частичного заполнения. Неделимый listItem/Fold/атом остаётся целым; порядок, номера, marks, ручные границы, курсор и Undo защищены. Авторазбивка не применяется ко всей заметке или выделенному диапазону. №15: сохранённый диапазон панели форматирования привязан к версии документа; после изменений не восстанавливаются устаревшие координаты. Добавлены проверки в существующие CI-скрипты. Подтверждённая база: код 8fdb1e9020e492bb9b08423cc2f778f1e1e28f0c, APK №1215 success 163/163, Android CI №379 success; исходный HEAD 8f78bc9cceb035d4077483c13258258e7a7333aa. Новый пакет ожидает обязательный APK CI; локальные Bun/SDK и checkout недоступны, тесты не запускались. SEC-01 отдельно.

### Изменение 03.12.2026 — защищённые фрагменты и сохранённое выделение

№27/15/18: автоматическое и измеренное постраничное продолжение обычного абзаца, включая вложенный quote/callout, теперь допускает безопасные границы ДО/ПОСЛЕ непрерывного защищённого диапазона Tape/inline code, не разрывая его при смене marks. Все три пути (многостраничный план, разбиение активного абзаца, обратное заполнение) используют общий фильтр; неизвестные inline-атомы остаются неделимыми. Запрещены границы после неразрывных пробелов и перед combining marks/joiner. При форматировании устаревший диапазон теперь отклоняется вместо применения к случайному текущему выделению; mark-only транзакции без смещения позиций обновляют снимок, позволяя последовательно менять оформление того же текста. Индикаторы шрифта, размера и цвета изменяются только после успешной команды. Добавлены регрессии на целостность Tape с разными marks, code, неразрывные пробелы, автоматические границы, курсор и Undo, плюс проверки подключения форматирования. Подтверждённая база: 7c31128f414934214bf659f7f3c51daa99d70cf9, APK №1216 [run 47055229847](https://github.com/BauRP/exact-screenshot-match/actions/runs/47055229847) completed/success 163/163; Android CI №380 [run 47055229788](https://github.com/BauRP/exact-screenshot-match/actions/runs/47055229788) completed/success. Новый пакет ожидает CI; локальные Bun/SDK не запускались. SEC-01 открыт, рабочий legacy Telegram не меняется до подтверждённой серверной миграции.

### Изменение 03.12.2026 — явное продолжение цитат и применение callout к выделению

№27/15/18: существующая команда «Разделить здесь» теперь работает и внутри обычного абзаца вложенной цитаты/callout (до глубины 8), сохраняя оболочки, соседние блоки, атрибуты, форматирование, ручную границу, логический курсор, сохранённые marks и Undo. Ручное разделение запрещено внутри непрерывного Tape/inline code, внутри защищённых атомов, суррогатных пар и перед combining marks/ZWJ; Fold, listItem и задачи не дублируются. В меню вставки выбор типа информационного блока при непустом выделении больше не заменяет текст пустым блоком: оборачивает выбранные обычные блоки существующим механизмом или меняет тип единственного текущего callout; смешанные/скрытые выделения отклоняются без изменений. Смена типа/рамки и оборачивание сохраняют выделение/typing marks и отдельную Undo-операцию. Добавлены транзакционные регрессии. Подтверждённая база 5b96939100ece83956ebe8f4693ec85deec0e965, APK №1217 [run 47061603486](https://github.com/BauRP/exact-screenshot-match/actions/runs/47061603486) completed/success 163/163. Android CI №381 [run 47061603434](https://github.com/BauRP/exact-screenshot-match/actions/runs/47061603434): completed/success. Новый пакет ожидает APK CI после публикации; локальные Bun/SDK не запускались. SEC-01 остаётся отдельным P0, legacy-доставка не изменена.

### Изменение 03.12.2026 — частичная безопасная разбивка и проверка исходного ink

№27/18: многостраничный план длинного абзаца теперь сохраняет безопасные разрезы по обе стороны семантически неделимого слишком высокого фрагмента, помещает его целиком на отдельный увеличенный по содержимому логический лист и учитывает oversized вместо отказа от всего абзаца. Список допустимых границ рассчитывается один раз, сохраняются прежние лимиты, маркировка, курсор и Undo. №3/29: общая панель рисования и фотоаннотаций отличает пустой рисунок от повреждённого кодирования, блокирует жесты и любые записи поверх невалидных исходных данных, показывает явное предупреждение; вставка линий использует общую проверку. Добавлены регрессии. Это защита уже загруженного значения; исторический импорт повреждённых рисунков и отдельные слишком высокие неделимые узлы требуют дальнейшей работы. Подтверждённая база 15990b7eaae5407132adca289362b29fa4259b95, [APK №1218](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545783) completed/success 163/163, [Android CI №382](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545808) queued. Новый пакет не меняет пути запуска emulator workflow, предыдущий не отменяется. Локальные Bun/SDK не запускались. SEC-01 остаётся отдельным P0.

### Изменение 03.12.2026 — сохранение исходного ink и условная запись

№3/29/2: при чтении и сохранении HTML исходное строковое кодирование рисунка/аннотации сохраняется даже при повреждении; только отсутствующий атрибут означает пустой рисунок. Панель уже блокирует редактирование невалидного значения. Новый общий commitLiveWaveInk записывает только в текущий узел с совпадающими типом, прежним ink/strokes и ID фотографии; проверяет новое кодирование, не изменяет остальные атрибуты, сохраняет NodeSelection, поддерживает Undo/Redo. Canvas подтверждает успешную запись перед изменением локальной истории; внешняя вставка использует ту же защиту. Смена ID фото пересоздаёт только его canvas, чтобы старый жест/локальная история не перешли на другое фото. Регрессии на повреждённое значение, устаревшую запись, замену фото, Undo/Redo. Форматы хранения и внешняя очистка HTML не изменены; ранее утраченные строки не восстановлены. Подтверждённая база cb2638ffd86d3e71793391bc2200e488e1e5d536, [APK №1219](https://github.com/BauRP/exact-screenshot-match/actions/runs/47065470594) completed/success 163/163; [Android CI №382](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545808) при последней сверке in_progress. Новый пакет не меняет пути запуска отдельного emulator CI. Локальные Bun/SDK не запускались; SEC-01 открыт.

### Изменение 03.12.2026 — условная запись свойств фото и синхронизация canvas

№2/3/29: все изменения размеров, выравнивания и описания фотографии теперь используют commitLivePhotoAttributes: проверяется текущий узел, ID и исходное изменяемое поле, для ширины также исходное выравнивание. Перетаскивание и слайдер запоминают узел при начале жеста; сохранение меняет только нужный атрибут, сохраняет ink, вложения, NodeSelection и Undo/Redo. Описание привязано к исходному узлу при фокусе. Canvas при внешнем Undo/замене очищает предыдущую локальную запись и не записывает несинхронизированное содержимое между обновлением родителя и эффекта React. Добавлены целевые транзакционные тесты устаревшего размера, смены фото, описания, выравнивания и истории. Дизайн, схемы и бинарные файлы не меняются. Подтверждённая база 1adf3ce8df58f8b489e240ca3f679203633bc309, [APK №1220](https://github.com/BauRP/exact-screenshot-match/actions/runs/47066456712) completed/success 163/163. [Android CI №382](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545808) 6/7 профилей success, Android 26 остановился до эмулятора при скачивании hamcrest-library:1.3 (Maven HTTP 429). Повторно запущена только неудачная задача, не весь CI; новый пакет не меняет его пути запуска. Локальные Bun/SDK не запускались; SEC-01 открыт.

### Изменение 03.12.2026 — форматирование текстового диапазона и вложенный callout

№15: команды форматирования теперь используют общий проверенный снимок именно текстового выделения с направлением anchor/head и stored marks; выбранные атомы и скрытая позиция Fold не превращаются в соседний текст. Старые снимки отклоняются при изменении документа; обновления marks без смещения безопасно сохраняют выделение. Панель шрифта, размера и цвета показывает общие атрибуты реально выбранного текста/следующего символа, сбрасывает прежнее значение при обычном или смешанном тексте, обновляется после Undo/Redo и не обещает несохранённый стиль. №18: существующая команда создания callout теперь оборачивает выбранные дочерние абзацы одной цитаты внутри её оболочки, не затрагивая соседние блоки; сохранены marks, обратное выделение и Undo. Тесты реальных транзакций на направление выделения, устаревшие снимки, mixed style, stored marks, NodeSelection, Fold и вложенные цитаты. Не изменены дизайн, форматы хранения и PDF runs. Подтверждённая база ac84a474525953217bbf192664848fa9e6b95a71, [APK №1221](https://github.com/BauRP/exact-screenshot-match/actions/runs/47070094510) completed/success 163/163; [Android CI №382](https://github.com/BauRP/exact-screenshot-match/actions/runs/47064545808) completed/success, 7/7 профилей после повторной Android 26. Новый APK/Android CI отдельно. Локальные Bun/SDK не запускались; SEC-01 открыт.

## Формат отображения готовности проекта

**Обязательный формат графика направлений (02.12.2026, по скриншоту владельца):** в каждом итоговом отчёте о разработке показывать один непрерывный вертикальный список всех 36 реальных направлений Wave Notes с горизонтальной полосой готовности у каждой строки, как в предоставленном образце. Сначала все подтверждённые завершённые направления (100%) зелёным цветом, не удаляя их из списка; затем все остальные строго по убыванию текущего процента готовности кода (от большего к меньшему). При равных процентах сохранять порядок внутренних идентификаторов направлений. После сортировки заново присвоить отображаемые порядковые номера подряд от 1 до 36 без пропусков и повторов (номер строки = позиция в отсортированном списке + 1 при отсчёте позиции с нуля). При изменении места направления его отображаемый номер меняется. Внутренние идентификаторы задач и названия в исходном ТЗ, коде, таблице оценок и истории не менять. В каждой строке: новый порядковый номер строки, название, горизонтальная полоса пропорционально готовности, точный текущий процент справа и прирост за текущий пакет ещё правее. Зелёные название, полоса и процент для подтверждённых 100%; незавершённые полосы сине-серые на нейтральном фоне. Положительный прирост реализованного и сохранённого кода зелёный, если изменений нет — 0. CI указывать отдельно; не окрашивать непроверенные 100% как подтверждённое завершение. В чате использовать компактные горизонтальные полосы, не подменять их обычной таблицей, круговым графиком или списком только изменённых направлений. Сортировка и последовательная нумерация — только представление, не изменение приоритета разработки, критериев, исходного ТЗ, оценок или внутренних идентификаторов задач. Источник значений — актуальная таблица готовности кода `docs/wave-notes-feature-progress.md`; образец всех строк — в начале `PROGRESS.md`.

График — представление отчёта, а не новый компонент приложения и не изменение архитектуры. Единственный источник текущих процентов — [таблица 36 направлений](docs/wave-notes-feature-progress.md); [пример полного отсортированного графика](PROGRESS.md) и постоянное правило в [AGENTS2.md](AGENTS2.md). Не хранить независимые копии актуальных процентов в разных документах.

## 1. Назначение и общая схема

Wave Notes — офлайн-блокнот с редактором богатого текста, страницами, папками, списками дел, напоминаниями, фото и аудио вложениями, PDF, OCR, импортом/экспортом и нативной Android-интеграцией.

Главный принцип — **Offline First**:
- основные заметки и пользовательская структура не требуют серверного аккаунта;
- тело заметки/метаданные хранятся локально;
- большие бинарные вложения размещаются в IndexedDB, а в документе хранятся ссылки/ID;
- ZIP backup и .wnote exchange работают локально;
- OCR модели упакованы для офлайн-обработки;
- внешняя сеть нужна только для отдельных сервисов, например Telegram feedback и ad delivery/consent.

Общий runtime:

    React UI + TanStack Router
            |
            +-- Tiptap / ProseMirror editor
            +-- notes/folders stores
            +-- localStorage note records
            +-- IndexedDB Blob stores (image/audio/PDF)
            +-- offline backup / .wnote / ZIP exchange
            |
            +-- Capacitor JavaScript bridge
                    |
                    +-- Android native plugins / Android overlay
                    +-- Camera / OCR / Audio / Reminders / Share / PDF / Ads / System UI

## 2. Стек и версии

### Web и frontend
- React 19 + TypeScript 5.8.
- TanStack Router/Start, file-based routes.
- Tiptap 3 + ProseMirror для редактора и транзакций документа.
- Vite 8 через Lovable TanStack config.
- Tailwind CSS 4 и shadcn/ui/Radix components.
- Bun и один фиксируемый lock-файл — bun.lock.

### Android
- Capacitor 8.5.
- Java 21 / Gradle; Kotlin 2.2.20 в native build.
- android-overlay/variables.gradle: minSdk 24 (Android 7), compileSdk 36, targetSdk 36.
- Capacitor app ID: app.lovable.supernotes; имя Wave Notes; web assets — dist/client.
- Native Android source-of-truth — android-overlay/. Папка android/ создаётся и синхронизируется в CI; не исправлять её вручную как source project.
- Сохранять старый WebView compatibility target, который задаётся Vite/Babel build config. Не добавлять недоказанные API, недоступные Chrome/WebView старых устройств.

## 3. Маршруты и основные экраны

File routing собирается через TanStack Router:
- src/routes/__root.tsx — global layout, providers, fonts/theme, status/navigation and global overlays.
- src/routes/index.tsx — главный экран, папки, список заметок, поиск/сортировка/выделение и пакетные действия.
- src/routes/editor.$id.tsx — основной редактор конкретной заметки.
- src/routes/pdf.$id.tsx — PDF viewer/editor, text overlays, ruler, selection and export-related UI.
- src/routes/camera.tsx — камера/галерея и OCR handoff в новую заметку.
- src/routes/settings.tsx — темы/языки, security, reminders, backups, feedback, ads/consent-related settings.
- src/routes/privacy.tsx — встроенный экран privacy.
- src/router.tsx, src/routeTree.gen.ts — router wiring/generated route tree.

Общие UI-компоненты находятся в src/components/; локальные shadcn/Radix primitives — src/components/ui/. Важные элементы: AppHeader.tsx, BottomNav.tsx, NoteCard.tsx, AudioNode.tsx, WaveImage.tsx, WaveInkCanvas.tsx.

## 4. Данные, хранилища и идентификаторы

### 4.1 Заметки и папки
- src/lib/notes-store.ts — типы заметок, CRUD, сохранение/гидратация, note identity, metadata, reminder and PDF metadata contracts.
- src/lib/folders-store.ts — folder records and hierarchy.
- src/lib/note-search.ts, folder navigation/pagination modules — локальные индексы, фильтры, sorting and navigation.
- Записи заметок лёгкие; бинарные изображения/аудио/PDF не должны превращаться в большие base64 строки в localStorage.
- У заметок есть стабильные IDs; при копировании создаются независимые ID и независимые вложения. Не менять IDs существующих медиа, пока на них ссылается заметка.

### 4.2 IndexedDB binary files
- src/lib/image-files.ts — изображения как Blob.
- src/lib/audio-files.ts — аудио как Blob; поддерживается чтение старых legacy data URLs.
- src/lib/pdf-files.ts — импортированные PDF bytes, связанные с владельцем заметки.
- src/lib/indexeddb-open.ts — shared lifecycle/open/reconnect handling для IDB.
- В тексте/атрибутах заметки хранится media ID/reference, а не binary payload.
- Cleanup выполняется после durable note save и после проверки references. При quota/abort/late response/stale tab нельзя удалять исходный файл.

### 4.3 Резервные копии и обмен
- src/lib/backup.ts — offline self-contained ZIP backup.
- src/lib/local-backup.ts — локальная private copy на Android, управляемая настройками и подтверждёнными сохранениями.
- src/lib/backup-restore-plan.ts и связанные guard modules — validation/staged restore.
- src/lib/note-transfer.ts — перенос одной редактируемой заметки в .wnote; импорт создаёт независимую копию и не перезаписывает существующие IDs.
- Multi-note ZIP — контейнер отдельных .wnote. Текущая реализация умеет напрямую импортировать пакет 2–10 заметок одной атомарной операцией; это не облачная синхронизация и не объединение существующих версий.
- Backup и transfer — разные форматы/сценарии. Не смешивать их контракты.

### 4.4 Сохранность и транзакционные инварианты
1. Проверить внешний ZIP и каждый .wnote/manifest/media file до первой записи.
2. Зарегистрировать новые media IDs для rollback до асинхронной записи IDB.
3. Сначала durable save всего набора; только после успеха публиковать новый UI state.
4. При частичном сбое отменить/удалить только новые временные данные; оригиналы/существующие версии не менять.
5. При конфликте версий не перезаписывать автоматически чужую/старую версию.
6. Cleanup удаляет binary только если ссылка отсутствует в текущей сохранённой базе и нет более свежего изменения другого таба.

## 5. Редактор и модель документа

### 5.1 Tiptap / ProseMirror
src/routes/editor.$id.tsx связывает editor extensions, toolbar, note persistence, editor settings and page state. Extensions and reusable commands live in src/lib/editor-extensions.ts and related focused modules.

Групповые действия выполняются ProseMirror transactions:
- одна пользовательская групповая операция должна образовывать один Undo step;
- marks, inline styles, block attributes, media IDs и node identity должны сохраняться;
- перенос/копирование не должен пересекать границу page divider или скрытое Tape;
- не переписывать весь крупный editor route ради локального изменения.

### 5.2 Страницы, Fold, slash and blocks
- src/lib/wave-page-actions.ts — create/duplicate/reorder page actions. Копирование текущей страницы 2 или 3 раза выполняется единой транзакцией; существующие IDs вложений сохраняются по контракту текущей операции.
- src/lib/wave-page-break.ts — page divider model.
- src/lib/wave-slash-commands.ts — поиск/matching локальных slash commands.
- src/lib/wave-fold.ts и editor extensions — сериализуемые collapsible nested sections; предел глубины вложения — 5.
- Slash palette содержит команды для настоящих nested section creation и batch page insertion; нельзя подменять их неперсистентными UI-only элементами.
- src/lib/wave-block-motion.ts и wave-block-transfer modules — перенос/копирование блоков с page boundary checks.
- src/lib/wave-checklist.ts / wave-checklist-actions.ts — checklist transformations and bulk actions.
- Tape скрывает private/answer text из preview/search/export flows, где это предусмотрено; не раскрывать Tape в новых сводках/ZIP preview.

### 5.3 Undo/Redo, paste and formatting
- Undo/Redo должен соответствовать логическим пользовательским операциям.
- Browser paste modules sanitise HTML, retain safe inline styles and multiline block semantics; do not introduce unsafe HTML or execute embedded markup.
- Markdown quote/callout conversions map to existing WaveFold/WaveCallout structures; do not create parallel data formats.
- Automatic direction, Cyrillic/RTL, link parsing and list continuation live in focused helper modules; inspect consumer paths before changing common rules.

## 6. Фото, векторное рисование и аннотации

### 6.1 Image nodes
- src/components/editor/WaveImage.tsx — Tiptap atom for a photo; persists image ID, alignment, width, ink and safe alt/description.
- The image Blob loads through loadImageFile(id); the UI can retry a missing image, align left/center/right, resize within a bounded width, change description and move/delete the block.
- The drag/slider paths preview locally and commit one ProseMirror attribute update on completed gesture; cancelled/lost pointer capture must not save an unfinished resize.

### 6.2 Vector ink format and limits
- src/lib/wave-ink.ts stores vector geometry as normalized JSON (coordinates 0–1000), not image binaries and not base64.
- Supported stroke tools: pen, marker, line, arrow, rectangle, ellipse.
- Hard bounds in parser/serializer: at most 120 strokes, 500 points per stroke and 120,000 JSON characters. Invalid tool/color/width/coordinates/shapes cause safe rejection.
- Long freehand strokes are sampled/compacted without dropping the first or latest point.
- Hit tests work on line segments and continuous eraser paths. Geometry bounds are cached with WeakMap for immutable stroke objects, with cache refresh when points change.
- Export rendering uses paintInk and matches the SVG coordinate transform.

### 6.3 Shared WaveInkCanvas
- src/components/editor/WaveInkCanvas.tsx is shared by inline note drawings and photo annotations in WaveImage.
- Pointer capture is used for gestures. If pointer is cancelled, lost, the editor turns read-only, or annotation mode closes mid-gesture, restore the original stroke list and prior Undo/Redo history.
- Tools: select, pen, marker, line, arrow, rectangle, ellipse and eraser.
- With a stroke selected, commands apply to that stroke: flip/rotate, nudge, duplicate and delete. Without a selection, whole-drawing transform/move continues to work.
- Transform data is prepared and fully serialized before mutating the current drawing/history. If the actual output exceeds the 120 KB cap, reject without touching the original drawing or Undo/Redo.
- Parent onChange is called before toolbar edits consume Undo history. If parent save fails, preserve previous drawing and history.
- Do not bypass selected-stroke behaviour or the no-data-loss invariant in later UI polish.

Latest selected-stroke feature and test changes are described in PROGRESS handoff. The shared component is used both for drawing notes and drawing over photographs; the photo file itself must never be modified by transforming ink.

## 7. PDF and document export

- src/routes/pdf.$id.tsx — viewer/editor route.
- src/lib/pdf-files.ts — source PDF binary.
- src/lib/pdf-runs.ts and note model types — character-level formatting runs; toolbar applies changes to selection or next typed text, not unrelated text.
- src/lib/pdf-page-geometry.ts and related layout modules — page coordinates, rotation, ruler/overlay placement.
- src/lib/note-copy.ts deep-copies PDF overlay/runs metadata using explicit object copies; do not reintroduce structuredClone into legacy WebView copy flow.
- src/lib/note-export.ts plus DOCX/TXT/PDF helpers — offline export. Keep Cyrillic, RTL, list markers, embedded photos, annotations and Tape privacy guarantees. `src/lib/wave-export-layout.ts` is the pure layout helper for whole-row A4 raster pages, explicit page breaks, proportional media and RTL alignment. PNG remains a bounded single image; DOCX reuses proportional sizing. `wave-export-content.ts` preserves nested export block order, safe opaque CSS colors and valid XML text; Word paragraph/photo alignment is preserved. No note-storage or source-PDF changes.
- Imported source PDF and text overlays are distinct: edits must not silently modify or discard the original binary.

## 8. Camera and offline OCR

- src/routes/camera.tsx — camera/gallery capture and OCR screen.
- src/lib/ocr-plan.ts, ocr-input.ts, ocr-hybrid.ts, ocr-geometry.ts, ocr-merge.ts, ocr-save-flow.ts — stages for input, engine choice, merge/layout and saving.
- Android OCR native code and bundled ML Kit/Tesseract4Android resources are applied through android-overlay/.
- OCR result is saved as a normal editable note before editor navigation; OCR is not a PDF text editor.
- All inference required for offline OCR should use bundled model files. Do not use a fake OCR placeholder or send user's note/image to a remote service.
- Historical camera-vs-gallery quality mismatch has not been confirmed as a current reproducible defect; compare same source bytes/EXIF/rotation/mirroring/crop before changing preprocessing.

## 9. Audio, reminders, app lock and system integration

- Audio nodes and native recording: AudioNode.tsx, src/lib/native-audio.ts, audio-files.ts, Android native recorder plugin. Binary payloads stay in IndexedDB; asynchronous permission/recording must support cancellation, timeout, late callbacks and cleanup.
- Reminders: src/lib/native-reminders.ts, dashboard/recurrence helpers and Android NativeReminderPlugin. Keep schedule/time zone, repeat, reboot, snooze, dedup and cancellation semantics.
- App lock: src/lib/app-lock.tsx, PIN/biometric modules. This is an access gate, **not data encryption**; never describe it as encryption-at-rest.
- Native Android shell: Capacitor plugins for camera, filesystem, network, share, splash, status bar, biometric, OCR, audio, reminders, PDF print, ads and system UI.
- Android insets/system UI: SystemUiInsets.java, MainActivity and CSS/root layout cooperate. Avoid adding a second status/nav/keyboard inset.

## 10. Native ads, consent and privacy boundaries

- Current product requirement: **Native In-feed Ads only**, no banner ads. Placement uses shared note card geometry and has defined top/after-every-five-user-records behaviour.
- Native AdMob overlay is rendered at Android content root with measured status-bar inset; UI/ads code in src/lib/native-ads.ts, root/dashboard/settings and Android NativeAdPlugin.
- UMP consent is part of ad setup and must also handle withdrawal; don't show native ad after consent is withdrawn.
- Build tests cover layout math, themes, placement contract and consent changes. They do not prove that a real ad fill is returned on a user's device.
- Preserve app offline-first note storage; feedback/ads are separate network features and must not cause note content to be uploaded.

## 11. Telegram feedback — critical release-security exception

**Important correction to the earlier ARCHITECTURE wording:** it is **not true** that the repository contains no hard-coded credentials. Static inspection at the current branch confirmed that android-overlay/app/src/main/java/app/lovable/supernotes/TelegramFeedbackPlugin.java still contains a legacy direct Telegram Bot API path and an embedded bot credential. The literal value is deliberately not reproduced here.

Current state:
- src/lib/feedback-client.ts validates and passes feedback to the Android Capacitor plugin; it also stores local drafts and warns when delivery is uncertain.
- TelegramFeedbackPlugin.java contains both relay-related support and the legacy direct Bot API implementation. The direct path remains a release risk; do not assume the relay has been activated.
- feedback-relay/index.mjs is Worker source code. It reads TELEGRAM_BOT_TOKEN from the server environment, applies body/content-type/size/field validation and per-IP rate limiting through FEEDBACK_LIMITER, and forwards to Telegram. feedback-relay/wrangler.jsonc declares Worker/ratelimit configuration.
- The actual Worker URL and deployment are **not confirmed**. The expected GitHub Actions variable WAVE_FEEDBACK_RELAY_URL and Worker secret TELEGRAM_BOT_TOKEN need to be set in the owner's accounts.
- The old token already existed in Git history and previously built APKs. Removing the literal from the latest source is not enough: after safe migration, the owner must rotate the credential via BotFather.
- Do not print/duplicate the credential in chat, PR comments, logs, test snapshots, docs or new commits. Never scan by echoing a matched line; use a boolean/hashed presence assertion that cannot reveal the value.
- Preserve the user-facing feedback function during migration. Don't simply disable Telegram, and don't claim real delivery from static tests.

Follow docs/wave-notes-telegram-feedback.md for migration steps. Deployment, Cloudflare secret entry, BotFather rotation and an end-to-end Telegram message require the owner's access/approval.

## 12. Build and release pipeline

Source of truth: .github/workflows/android-build.yml.
Typical workflow:
1. Checkout the selected branch.
2. Setup Node 22, Bun, Java 21 and Android SDK 36.
3. Install dependencies from bun.lock.
4. Run Vite/web build and bunx tsc --noEmit.
5. Run the targeted and full offline regression scripts declared in the workflow.
6. Create/sync Capacitor Android project.
7. Apply native source/resources from android-overlay/.
8. Compile Android APK with Gradle.
9. Verify APK and publish/upload it to the configured GitHub Release.

Current proof:
- APK workflow №1126, run 45830605906, code SHA e09d0785c3c371276edb3149d7773c6318735648, completed/success, 163/163 steps.
- Download: [SuperNotes-debug.apk](https://github.com/BauRP/exact-screenshot-match/releases/download/super-notes-stability-test/SuperNotes-debug.apk).
- This is an automated debug APK, not proof of Play Console signing, final release policy, live Telegram Worker deployment, ad fill or physical-device acceptance.
- Separate workflows such as Android OCR/emulator matrix are independent of APK build. Do not describe an emulator matrix as successful for the current SHA unless a run for that SHA explicitly shows completed/success.

Do not change package ID or overwrite release signing configuration casually. Only change android-overlay/ for native source/resources; generated android/ is recreated in CI.

## 13. Security and configuration warnings

1. SEC-01 Telegram legacy credential/direct path is a P0 public-release blocker as described in Section 11.
2. PIN/biometric is not encryption-at-rest.
3. capacitor.config.json has server.androidScheme=https, server.cleartext=false, but android.allowMixedContent=true. This is a potential WebView hardening concern, not a proven vulnerability. Audit URL use first; don't toggle blindly.
4. External privacy policy and Play Data Safety declarations must match actual local backup, OCR, ads/UMP and relay data flow. They were not certified by APK №1126.
5. Never commit bot tokens, passwords, API secrets, signing keys, private IDs or user data. Use server secrets and owner-controlled deployment flows.

## 14. Important invariants for all future work

- Never touch main without explicit permission. Do not force-push/rebase/amend/squash published history; Lovable sync uses GitHub commits.
- Do not rewrite the Lovable-managed AGENTS.md; follow it and this AGENTS2.md.
- Before every change, verify current branch HEAD and expected SHA. Use fast-forward commits only; re-read modified docs.
- Never turn a real function off just to silence a bug. No fake OCR/PDF/reminders, no hidden data loss, no infinite retries.
- Durable save before UI success; preserve IDs/marks/media/source documents on undo/redo, transfer, backup and conflict resolution.
- All 36 direction percentages are averages; only increase for implemented and verified source behaviour. Document-only commit gives 0%.
- Every final progress report must show all 36 directions separately and include current percentage plus gain, including +0 for unchanged entries.
- Inaccessible physical device/manual steps belong only under **«Отдельно для пользователя»**, not as unfinished software work and not deducted from code readiness.
- After each Wave Notes request update PROGRESS.md; when percentages change, also update docs/wave-notes-feature-progress.md. After a substantial code package run one full APK workflow; don't repeat unnecessary checks.

## 15. Immediate handoff

For the exact current stop point, prioritized open list, three-question transfer check and first prompt for a new account/browser, read AGENTS2.md Section 8 and the opening **«Снимок передачи проекта новому ChatGPT — 2026-11-29»** in PROGRESS.md.


### Уточнение навигации и настроек от 01.12.2026 (до подтверждения CI)

- Пагинация списка папок сохраняет якорь при изменении размера, включая поиск; при сокращении результатов ограничивает страницу. Выбор хранится как набор ID и не изменяет записи: отдельно различаются текущая страница, остальные результаты и выбор за пределами результата.
- Поиск дерева папок использует общий нормализованный запрос, отображает путь и не меняет состояние сворачивания. Настройки панели определяют профиль по точному набору видимости и порядку; изменения строятся из актуальных сохранённых предпочтений.
- AudioNode проверяет видимость при событии редактора и после обновления DOM; поздний запуск вне видимой секции блокируется. Новый переход к концу использует существующее ограничение позиции. Форматы заметок/вложений и архитектура хранения не изменены.

### Слои рисунка и оформление от 01.12.2026 (до подтверждения CI)

- Порядок слоёв — текущий порядок в массиве штрихов, без нового формата рисунка. Перемещения публикуются через существующий транзакционный commitEdit, история и hit-test следуют сохранённому порядку; фото не изменяется.
- Необязательное Note.style.solidPaperColor хранит прежний однотонный цвет при активной декоративной теме. Нормализатор заметок проверяет цвет; тот же нормализатор используется при обмене и восстановлении. Старые записи без поля совместимы, текущий background по-прежнему определяет отображаемый фон. Версия архива не меняется.

### История списка заметок от 01.12.2026 (до подтверждения CI)

- NoteListHistory хранит не более 20 команд Undo/Redo в памяти экрана. Команды используют атомарные операции карточек и ручного порядка, а переименование проверяет ожидаемое название и использует обычный versioned save. Смена экрана очищает историю; изменение данных не откатывается полной копией заметки. Ревизия блокирует устаревшие уведомления. При отказе записи история сохраняется для повторной попытки.
- Выбор всех результатов работает по ID, без изменения записи или порядка. Публикация независимых копий после асинхронного копирования вложений сверяет полный исходный снимок.

### Напоминания и обычные списки от 01.12.2026 (до подтверждения CI)

- ReminderScheduleChange хранит только ID и два состояния даты/повтора. Undo/Redo через существующую NoteListHistory сверяет актуальный график и одним сохранением меняет только эти поля; версии обновляются монотонно, обычные слушатели Android-планировщика получают commit. Сбой записи по-прежнему блокирует запись до повторного открытия.
- insertEmptyListItems работает на уровне непосредственного listItem и его list-контейнера, вставляя 1–10 пустых элементов одной транзакцией с прежним оформлением абзаца и безопасными typing marks. Формат документов и схемы хранения не меняются.

### Новая страница из блоков и информационные рамки от 01.12.2026 (до подтверждения CI)

- transferWaveBlocksToNewPage работает только с явно выбранными верхнеуровневыми блоками одной страницы. Добавляет divider и выбранную группу после исходной страницы, при переносе заменяет только её тело, сохраняя саму страницу и соседние divider. Одна транзакция, существующие media ID и относительное выделение сохраняются.
- selectedCallout различает реальные позиции узлов; unwrapSelectedCallout заменяет только рамку её дочерним Fragment, после проверки схемы и отсутствия прямых divider. Форматы хранения не меняются.

### Сортировка и конфликтные команды истории от 01.12.2026 (до подтверждения CI)

- setSortIfCurrent сравнивает in-memory и сохранённую настройку, меняет только ключ сортировки. NoteListHistory.discardBlocked явно удаляет недоступную команду без записи и инвалидирует зависимые повторы. При отказе хранилища блокировка остаётся.
- assertNoteCardSelection проверяет исходные ID и значение поля перед групповым переносом; снимки истории получаются из фактических записей до и после мутации. Схема заметок, вложения, native ads и PDF runs не меняются.

### Защита истории и массовых операций от 01.12.2026 (до подтверждения CI)

- TopContextMenu получает функцию изменения сортировки через типизированный onSort из Index. История списка показывает количество команд и обрабатывает сочетания клавиш только вне редактируемых полей, меню и диалогов, без повторной регистрации после закрытия экрана.
- requireLiveCardIds отклоняет весь пакет при отсутствующем ID до сохранения; colorTarget фиксирует исходное выделение и значения цвета, assertNoteCardSelection проверяет их перед записью. Сохранение остаётся атомарным; формат заметок не изменён.

### Раздельные родительские назначения от 01.12.2026 (до подтверждения CI)

- parentFolderMoves вычисляет для каждого выбранного ID собственное назначение на один уровень выше. Невалидный путь блокирует пакет; корневой ID не перемещается. Применение через обратные NoteCardChange, история через исходные entries, одна запись, без изменения текста/закрепления.
- Сохранение редактора проверяет существование папки перед публикацией, а исчезновение исходной заметки не подтверждает как успешное сохранение. Схемы данных, PDF runs и native ads не меняются.

### Размещение открытого черновика от 01.12.2026 (до подтверждения CI нового пакета)

- resolveEditorPlacement сопоставляет начальные, текущие и черновые значения папки и закрепления; при неизменённых черновых полях сохраняется актуальное значение карточки. Конфликт версии содержимого, исчезнувший исходник или расходящиеся перемещения требуют отдельной копии. Редактор проверяет выбранную папку до сохранения; уже открытый черновик не скрывается после удаления оригинала.
- parentFolderMoves валидирует всю цепь предков через Map и Set. Диалог показывает полные пути и число реально перемещаемых записей. Формат заметок и хранилища не меняется.

### Быстрое закрепление и независимые копии от 01.12.2026 (до подтверждения CI)

- NoteCard получает onPin через NotesGrid, только вне массового выделения; Index проверяет исходный pin и использует атомарное закрепление с NoteCardChange. PDF favorite не меняется, общая геометрия карточек/слотов сохранена.
- reminderHomePreview возвращает полные счётчики и ограниченный список; перенос/снятие ближайших напоминаний используют тот же guarded schedule mutation и историю.
- independentCopyFields сбрасывает originId/manualOrder только новой локальной копии и копирует стиль, PDF metadata и новые media ID по прежним правилам. Схема хранения не меняется.

### Групповые напоминания, копии и страницы от 01.12.2026 (новый пакет до подтверждения CI)

- changeReminderBatchIfCurrent сверяет все исходные расписания и ID, затем применяет обратные ReminderScheduleChange через одну durable запись, включая Undo/Redo. Переход из reminder preview в поиск сохраняет scope.
- validNoteCopyBatch ограничивает отдельный пакет 20 записями; 2/3 копии допустимы для одного источника. Для каждой копии создаются новые ID и бинарники, публикация общей пачки после сверки исходников.
- mergeFollowingWavePages удаляет только 2/3 непосредственно следующие верхнеуровневые divider в одной транзакции; splitPageAtCaret отклоняет разрез суррогатной пары. Схема хранения и native ads не меняются.

### Выбранные напоминания, имена копий и навигация от 01.12.2026 (до подтверждения CI нового пакета)

- completeSelectedRemindersIfCurrent проверяет все ID и снимки расписания; завершает только просроченные, повторяемые рассчитывает по исходной дате. Единый существующий ReminderScheduleChange transaction сохраняет историю.
- reserveNoteCopyTitle использует Set имён по папкам, построенный из live notes непосредственно перед createNotesBatch; не обрезает длинные названия и не меняет идентичность копии.
- selectedFolderPages вычисляет страницы выбранных ID из текущих отфильтрованных результатов, expandFolderBranch раскрывает только выбранную ветвь и её предков с защитой от циклов. Выбор, данные, PDF runs и native ads не меняются.

### Массовый повтор напоминаний, редактор и совместимость поиска от 01.12.2026 (до подтверждения CI)

- changeSelectedReminderRepeatIfCurrent проверяет весь набор исходных schedule, обновляет только repeat у активных напоминаний через существующие ReminderScheduleChange, не меняет at и содержимое. Пустой поиск сохраняет прежнюю развилку без native ad, остаточное выделение показывается отдельно.
- moveToolbarToolToPosition использует нормализованный порядок, фиксированную pageActions и проверенные числовые позиции. Сохраняется в существующем EditorPreferences без изменения схемы.
- jumpSlashIndex и ref списка прокручивают только активную команду палитры. mergePrecedingWavePages удаляет только точные верхнеуровневые divider между выбранными страницами одной транзакцией. Схемы данных, PDF runs, native ads не меняются.

### Назначение точных напоминаний и копирование в папку от 01.12.2026 (до подтверждения CI)

- setSelectedReminderScheduleIfCurrent проверяет snapshot выбранных расписаний, будущую дату и repeat, создаёт новые активные напоминания либо заменяет старые одной атомарной транзакцией; история сохраняет только schedule. reminderScheduleSummary сообщает количество валидных уникальных записей и прежнюю очередь 64; не увеличивает native cap.
- noteCopySelectionMatches сверяет захваченные оригиналы диалога. duplicateSelectedNote принимает необязательную папку назначения, проверяет существование до копирования и перед публикацией; независимые вложения и reserveNoteCopyTitle работают в целевой папке. Схемы хранилища и PDF runs не меняются. Оба диалога учитываются при блокировании native ads и горячих клавиш.

### Скользящая очередь напоминаний и копии в папку 01.12.2026 (до CI)

- reminderScheduleSummary передаёт все будущие расписания, activeCount ограничен 64; pendingOverdueOneShots передаёт только идентификаторы и даты для сверки уже ожидающих одноразовых уведомлений. NativeReminderPlugin сохраняет весь список и выбирает 64 ближайших стабильных индекса через ReminderQueue. После durable consume/advance refill добавляет освободившиеся слоты без повторного планирования остальных. Sync/restore отменяют старое окно; при разрешении notifications выполняется restore. Старые broadcasts проверяются по slot/id/at. Основная схема заметок не меняется; Android alarm delivery не точный.
- Выбор папки для независимого дублирования допускает 1/2/3 копии одного оригинала через существующий atomic copy path. Исправлено устаревшее ожидание теста ad overlay, оба диалога продолжают блокировать overlay.

### Отменяемое независимое копирование 01.12.2026 (до CI)

- NoteCopyOperation отделяет подготовку media от единственной durable публикации createNotesBatch. Checkpoint проверяется до/после чтения вложений и перед публикацией; пользователь видит прогресс и может отменить до commit. После commit cleanup запрещён. Ошибки подписчиков и backup hint изолированы от durable записи. Одиночную копию можно открыть из toast; новый modal учитывается прежним ad overlay owner.

### Управление диапазонами страниц 01.12.2026 (до CI)

- validWavePageRange проверяет inclusive logical range и конечную позицию группы; mergeWavePageRange удаляет только внутренние верхнеуровневые границы; duplicateWavePageRange копирует исходные ProseMirror fragments в той же заметке, moveWavePageRange переносит целую группу без изменения вложенных узлов и marks. Первая страница остаётся фиксированной при перемещении. closeHistory отделяет действие от предыдущего редактирования; диалог сверяет doc snapshot. findNamedPages ищет по номерам и названиям, без скрытого Tape/body. Схемы, native ads и PDF runs без изменений.

### Фильтры полученного архива и диапазон пустых страниц 01.12.2026 (до CI)

- filterWaveBundleEntries фильтрует manifest rows по title, kind и returnedNoteCandidates, сохраняя исходный index; выбор скрытых строк явно виден. returnedLocalPreview использует readableText и ограничивает Unicode preview, а сверка noteCopySourceMatches перед acceptReturnedNote защищает метаданные от устаревшего разрешения после staging. Формат архива и durable import без изменений.
- removeEmptyWavePageRange использует существующую проверку isEmptyPageBody, не удаляет первую страницу и меняет только явно выбранный интервал; closeHistory отделяет действие от прошлого редактирования. Undo сохраняет исходную структуру.

### Возврат к сохранённой странице и бумажная разметка 01.12.2026 (до CI)

- rememberNotePage/recalledNotePage: ограниченный сеансовый кэш ID/updatedAt/page/pageCount; записывается после durable save, восстанавливается один раз после загрузки редактора. navigateWavePage с focus=false не вызывает клавиатуру и не меняет документ/history.
- PaperRule расширен linedWide/gridFine/gridWide, общий валидатор и сохранение style.paperRule; paperAppearance использует отдельные размеры слоёв и прежний контраст. Экспорт и PDF разметка не изменены.

### Точный возврат курсора и отменяемый импорт 01.12.2026 (до CI)

- rememberNotePage хранит опциональную caret position в ограниченной session map. restoreRememberedNotePage проверяет версию, границы страницы, textblock и отсутствие скрытого/свёрнутого контента; dispatch без history/focus, иначе начало страницы. Нет записи метаданных на диск.
- WaveImportControl передаёт checkpoint/onProgress через unpack/stageReceivedNote в оба receive API. При отмене до durable publication существующий cleanupStagedNotes удаляет только новые вложения. Оригинал не изменяется. Диалоги импорта отображают прогресс, блокируют повторный старт, позволяют отмену. Схема архива и заметок сохранена.

### Локальная память навигации после перезапуска 01.12.2026 (до CI)

- NotePageMemory ограничивает отдельный localStorage ключ 100 записьми ID/updatedAt/page/pageCount/caret, валидирует входные значения, не хранит текст, медиа или выделение. При чтении проверяет текущую версию; удаление заметок и clearAll удаляют записи после durable commit. Ошибки настроек изолированы от сохранения заметок. Restore проверяет границы и видимость, при невозможности точного возврата переходит к началу сохранённой страницы включая первую, без фокуса/Undo. Экспорт/backup, формат заметок, native ads и PDF runs не меняются. Нет автоматической пагинации.

### Пакет навигации, блочных страниц, вставки и передачи 01.12.2026 (до CI)

- splitWavePageByBlocks добавляет divider на границах целых верхнеуровневых блоков активной страницы в одном closeHistory transaction; не переразмечает физическую высоту и не разрезает вложенные узлы. Folder page memory и drawer collapse используют отдельные ограниченные localStorage keys; при удалении папки очищаются записи. Модель заметок не меняется.
- safeClipboardFont выбирает CSS только из APP_FONTS, safeClipboardFontSize нормализует допустимые px/pt; направление auto не учитывает Tape. WaveShareControl передаёт checkpoints/progress через makeWaveNote/makeWaveNotesBundle и handoff; до передачи можно отменить подготовку без изменения оригинала. После handoff управление принадлежит Android/браузеру. Native ads, PDF runs и формат архивов не меняются.

### Измеренное разделение страниц и масштаб рисунков 01.12.2026 (до CI)

- planMeasuredWavePages рассчитывает разрезы только между верхнеуровневыми блоками по реальным DOM bounds, целевая высота = ширина редактора × 297/210. splitWavePageByMeasuredHeight проверяет live doc, layout, IME и схему; применяет один closeHistory transaction. Нет автоматического изменения текста при вводе/resize, oversized блоки остаются целыми.
- prepareInkScale проверяет общие bounds, преобразует выбранные координаты вокруг центра, сохраняет thickness/color и сериализует до commitEdit. Фото и формат ink без изменений. clampRememberedFolderPage корректирует только сохранённую позицию списка вне поиска. Slash Home/End и модификаторы, dir=auto clipboard вычисляет видимый текст только при необходимости. Исправлено устаревшее ожидание multi-share без изменения ZIP/проверок данных.

### Согласованный бюджет обмена, точный размер фото и таймер записи 01.12.2026 (до CI)

- buildWaveNote получает остаток разрешённых распакованных байтов, возвращает Blob и expandedBytes; makeWaveNotesBundle вычитает actual manifest/media bytes через remainingWaveBundleBytes. Лимит получателя сохранён, архив не изменён. exactPhotoWidth валидирует поле 120–720; одна запись атрибута на подтверждение, не меняет binary или ink. elapsedRecordingSeconds использует monotonic performance.now, UI timer/stop доступен при любой конфигурации toolbar; не участвует в записи или сохранении. linedFine/dotsFine добавлены в общий PaperRule, без изменения формата заметки и экспорта.

### Авторазбивка и сравнение версий 02.12.2026 (до CI)

- splitWavePageByMeasuredHeight(scope) группирует реальные bounds по существующим страницам, планирует все разрезы до единственного transaction, лимит 100/10000. Opt-in livePageSplit только в открытом редакторе, beforeinput/input + 350ms timer, отмена при новом взаимодействии/blur/unmount; guard draft save/discard, composition, focus, slash. Не изменяет заметку при загрузке/resize, не объединяет границы, oversized blocks остаются целыми. Автофункция требует подтверждения на CI; не заявлять полноту физической пагинации.
- returnedMetadataDifferences сравнивает название и число уникальных attachment IDs, не их содержимое; Tape preview не меняется. toolbarToolMatches фильтрует UI настроек, порядок/visibility сохраняются прежним способом. Форматы заметок, экспорт, реклама и Telegram без изменений.

### Измеренный разрез абзаца, ссылки и сравнение текста 02.12.2026 (до CI)

- measuredParagraphOffset выбирает границу слов по caret bounds, splitOversizedWaveParagraph разрешает только обычный верхнеуровневый paragraph без Tape/code/inline atoms; splitPageAtCaret принимает проверенную позицию в том же абзаце, использует исходные fragments и closeHistory. Не является полной обратной пагинацией.
- captureNoteLinkSelection/editSelectedNoteLink: snapshot doc, same textblock, allowlist, remove/add link mark без замены текста, preventAutolink metadata. UI открывается только явным действием. returnedVisibleDifference сравнивает bounded Tape-safe visible text; фрагменты без доступа к бинарным вложениям и без изменения сохранённых версий.

### Обратное объединение автограниц и цвета карточек 02.12.2026 (до CI)

- wavePageBreak autoLayout boolean сериализуется data-page-auto только для live split. mergeFittingAutoPage измеряет две соседние страницы и удаляет только безымянную автоматически созданную границу при достаточной высоте; старые/ручные границы и переименованные страницы защищены. Не заменяет полноценную физическую пагинацию. Card custom HEX использует тот же snapshot guard, batch и историю, без изменения paper. AutoLinkExtras учитывает preventAutolink; импортный preview/comparisonText защищают UTF-16 boundary.

### Авторазрез длинного абзаца и контраст бумаги 02.12.2026 (до CI)

- splitOversizedWaveParagraph(editor,true) дополняет opt-in live split после нулевого разреза блоков; splitPageAtCaret сохраняет logical caret и storedMarks, autoLayout boundary. При обратном объединении абзацы остаются отдельными; не обещать полную физическую пагинацию. paperAppearance получает optional backdrop текущей темы, noteCaretColor учитывает прозрачность. inspectWaveFile возвращает нормализованное paperStyle для сравнения сохранённого базового оформления; архив/импорт/содержимое и Tape не меняются.

### Отменяемый предпросмотр обмена и остаток страницы 02.12.2026 (до CI)

- inspectWaveFile/inspectWaveNotesBundle принимают optional WaveImportControl; checkpoints при unpackWaveNotesBundle до/после внешнего ZIP и каждого manifest, onProgress только для read-only preview, staging сохраняет собственный счётчик. Отмена не публикует UI результата и не пишет данные. Новый модальный preview блокирует существующий native overlay. paperStyle передаётся в incomingWave, сравнение полного текста равной длины уточнено.
- splitOversizedWaveParagraph при automatic использует начало активного листа по DOM первого блока, а не высоту одного абзаца; сохранение caret/stored marks и ограничений неизменно. Fallback прежний block split. Не заявлять полную физическую пагинацию сложных блоков.

### Сохранение авторазбивки и контроль обмена 02.12.2026 (до CI)

- EditorPreferences.livePageSplit boolean opt-in default false, редактор и настройки используют общий persistent patch/event. Дублирование логической страницы создаёт manual marker (autoLayout:false) независимо от исходника. unpack принимает checkpoint, проверяет actual expanded bytes/count после unzip, сохраняет прежние manifest/limits/atomic staging. returnedMetadataDifferences сравнивает также базовые fontFamily/fontSize, не inline marks. LOCAL_COMMAND_ALIASES добавляет только локальные поисковые синонимы. Исправлен недостающий import теста, прежнее утверждение сохранено.

### Частичное обратное заполнение и фильтры архива 02.12.2026 (до CI)

- mergeFittingAutoPage при неполном fit переносит только unnamed autoLayout boundary через подходящий measured prefix; блоки не пересоздаются, manual/named boundaries не трогаются, storedMarks и Undo сохраняются. waveBundleSelectionSummary считает только выбранные manifest rows независимо от фильтра, новые media/plain фильтры не изменяют archive indices. returnedNoteComparison отличает доказанное различие префикса от неполной проверки. Тест native overlay учитывает previewProgress, runtime/geometry без изменений.

### Метаданные версий архива и сохранение стиля ввода 02.12.2026 (до CI)

- WaveBundleEntry включает optional modifiedAt; filterWaveBundleEntries возвращает localVersions/archiveVersions по kind и originId, не по названию. Новые фильтры photos/audio/multiple сохраняют исходные индексы; UI показывает даты и количества. Только метаданные, без тела, Tape и байтов вложений. Архивный формат не меняется. splitWavePageByMeasuredHeight в live mode сохраняет storedMarks, measuredParagraphOffset исключает крайние пробелы. returnedVisibleDifference помечает обрезанные контексты, не заявляет полное равенство. Автопагинация сложных блоков не закрыта.

### Разбивка soft line breaks и безопасность передачи 02.12.2026 (до CI)

- splitOversizedWaveParagraph допускает hardBreak как одну позицию textBetween; остальные нетекстовые атомы, Tape и code по-прежнему блокируют разрез. Проверка конечной ширины и положительной высоты DOM. waveTransferDate ограничивает даты JS Date; checkpoint после чтения медиа, cleanup временного Android cache при неуспешном Share. inspectWaveFile возвращает comparisonTail до 512 видимых единиц, returnedNoteComparison использует его только для доказанного различия, не для полного равенства. Форматы хранения и PDF runs неизменны.

### Разделение списков и цитат и сравнение конца текста 02.12.2026 (до CI)

- splitOversizedWaveContainer ограничен верхнеуровневыми bulletList/orderedList/blockquote; измеряет прямых детей, переносит целые узлы, сохраняет marks и вложения, продолжает orderedList.start, восстанавливает логический caret, одна транзакция. Live mode opt-in; ручные/именованные границы и защищённые вложенные блоки не трогает. Полный физический reflow ещё не закрыт. returnedTailDifference выводит ограниченный видимый конец только при доказанном отличии, отдельно от первого различия. Формат архива, хранения, PDF и native ads не менялся.

### Заполнение страниц и полное сравнение (02.12.2026, до CI)

- refillAutoPageContainer переносит целые дочерние элементы первого списка/цитаты следующей автоматической страницы, сохраняет границу, orderedList.start, caret, marks, Undo. Сложные неделимые блоки сохраняются целиком. comparisonFullText содержит только видимый текст из ограниченного проверенного manifest в памяти preview; сравнивается целиком, отображается короткий фрагмент различия; Tape и HTML не раскрываются. Форматы хранения не меняются.

**Подтверждение 02.12.2026:** №1190 success 163/163. Полное видимое сравнение и обратное заполнение контейнеров подтверждены. №34 завершён в согласованном объёме; бинарный PDF сохраняется отдельно, без объединения. №27 остаётся 99,5%. В отчёте отдельно показывать предварительные и подтверждённые приращения.


**Приоритетное правило владельца 02.12.2026 (немедленное начисление выполненной работы):** сразу после реализации и успешного сохранения реального кода в рабочей ветке начислять обоснованный прирост каждого затронутого направления в основной график и общий процент готовности кода. Не ждать завершения CI для начисления и не скрывать выполненную работу за нулями или отдельным предварительным списком. В каждой из 36 строк показывать актуальную оценку кода и прирост текущего функционального пакета зелёным; сортировать по текущей оценке. Статус автоматических проверок и сборки указывать отдельно. Если оценка достигла 100%, но проверка ещё не закончена, указать 100% кода с отметкой «CI выполняется»; подтверждённое завершение выделять зелёным после успешной проверки. При реальной регрессии корректировать оценку затронутого направления с объяснением и устранять ошибку, без повторного начисления за уже учтённую работу. Никаких процентов за планы, заглушки, несохранённый код или одну лишь документацию. 80% ресурсов на функции, 20% на исправления; критические риски имеют приоритет. Это правило имеет приоритет над прежними требованиями ждать CI для начисления процентов; исторические записи не переписывать. Проверки не отменяются.

### Обратное заполнение абзацев, информационные блоки и выравнивание вставки (02.12.2026)

- refillAutoPageParagraph переносит измеренный префикс первого абзаца следующего автоматического листа по границе слов/soft break, сохраняет marks, attrs, caret, границу и Undo; исключает Tape/code/атомы, не затрагивает ручные границы. splitOversizedWaveContainer/refillAutoPageContainer теперь также поддерживают waveCallout, сохраняют kind и целых детей. Не разделяют произвольные крупные неделимые узлы. safeClipboardAlignment преобразует CSS start/end в физическое выравнивание по унаследованному направлению, сохраняя allowlist и офлайн-политику. Прирост начислен сразу за код, автоматические проверки отдельно.

### CJK-пагинация и контраст курсора PDF (02.12.2026)

- measuredParagraphOffset допускает границы между соседними буквами Han/kana и готовыми слогами Hangul без пробелов, исключает Jamo, combining marks, variation selectors, emoji и разрыв surrogate pair; обычные длинные слова сохраняются целиком. Работает для прямой разбивки и обратного заполнения. Неделимые крупные элементы не разрезаются автоматически. pdfOverlayCaretColor выбирает чёрный/белый по цвету существующей маски или однородному фону отрисованной страницы с учётом поворота, с чёрным fallback при неоднородном/неизвестном фоне. Только CSS caret, не текст/runs/байты/сохранённые атрибуты. useMemo не пересчитывает образец на каждый символ. Добавлены регрессии в действующие скрипты. Прирост начислен сразу, новый CI отдельно.

### Вложенные абзацы, поиск инструментов и контраст PDF (02.12.2026)

- splitNestedWaveParagraph использует canSplit и одну транзакцию split + верхнеуровневый page-break для обычного абзаца в цепочке blockquote/waveCallout до глубины 8. Сохраняет атрибуты контейнеров, marks, положение курсора и Undo; не дублирует задачи, нумерованные пункты, fold, Tape/code/атомы. Обратное заполнение таких вложенных абзацев пока не реализовано. toolbarToolMatches расширен локальными синонимами, без изменения ID и настроек. pdfOverlayCaretColor использует большинство из ограниченных окружающих непрозрачных образцов, сохраняет fallback и приоритет цвета маски. sampleSolidPdfBackground по-прежнему требует однородность для стирания источника; PDF runs, байты и сохранённый текст не изменены. Добавлены регрессии в существующие тесты. Начисление по коду сразу, CI отдельно.

### Обратное заполнение вложенных абзацев, правое поле и аудио (02.12.2026)

- refillAutoPageParagraph теперь спускается по первому дочернему узлу цепочки blockquote/waveCallout до глубины 8. Измеренная разбивка canSplit, удаление старой автоматической границы и вставка её после левого фрагмента выполняются одной транзакцией; сохраняются attrs, marks, mapped caret, Undo. Защищённые узлы и ручные границы не трогаются. Неделимые крупные пункты/произвольные вложенные контейнеры остаются ограничением. PaperRule marginRight добавляет правое поле через отдельный вариант существующего оформления, старые значения и левое поле неизменны, динамическая валидация и сохранение работают через PAPER_RULES. Нативная аудиозапись использует SystemClock.elapsedRealtime для минимальной длительности; чтение готового файла ограничено 12 MiB и сверяет фактический размер, не меняя лимит и формат AAC. Три действующих регрессионных скрипта дополнены. Прирост начислен сразу, CI отдельно.


### Разбиение и обратное заполнение вложенных списков (02.12.2026)

- splitNestedMeasuredContainer дополняет верхнеуровневое разбиение: Вложенные обычные списки/цитаты/информационные блоки внутри цепочек цитат и callout до глубины 8 можно разбивать между целыми дочерними блоками по измеренной высоте, в том числе возвращать на предыдущую автоматическую страницу. Нумерация orderedList продолжается с исходного номера + число перенесённых пунктов, оболочки, текст, marks, логический курсор и Undo сохраняются. Ручные границы, Fold, Tape и семантические отдельные listItem не разрезаются; произвольный неделимый крупный пункт остаётся ограничением. Добавлены регрессии на перенос и обратное заполнение вложенного нумерованного списка. Использует canSplit, typesAfter для orderedList, mapped caret и одну транзакцию; при невозможности безопасного разделения ничего не меняет. APK №1194 [run 46899649713](https://github.com/BauRP/exact-screenshot-match/actions/runs/46899649713), job 143525407125, failure на точном ожидании PAPER_RULES.length=10 в test-wave-paper.ts:6; после добавления marginRight реально 11 вариантов. Исправлено ожидание на 11, проверки старых и новых вариантов сохранены. Последняя успешная APK №1193 (163/163) подтверждает 90,37%. Новый CI отдельно; локальный Bun и Android SDK/репозиторий недоступны, локальные тесты не заявлять.


### Заполнение остатка страницы после целого блока и наследование направления HTML (02.12.2026)

- mergeFittingAutoPage теперь за одну операцию пытается перенести целые подходящие блоки и часть следующего обычного абзаца или списка/цитаты, включая вложенные контейнеры; раньше остаток свободной площади после целого блока не использовался до следующего действия. Сохраняются префикс, исходный разделитель, нумерация, форматирование, позиция курсора и Undo. Если частичное разделение невозможно, прежний перенос целых блоков сохраняется. Неделимые крупные элементы не разрезаются. WaveTextDirection при импорте HTML учитывает ближайший валидный dir родителя при отсутствии собственного допустимого dir; явное направление дочернего элемента имеет приоритет. Скрытые Tape-ответы не участвуют в auto. Добавлены регрессии на перенос префикса и части абзаца и наследование направления. APK №1195 [run 46901111533](https://github.com/BauRP/exact-screenshot-match/actions/runs/46901111533), job 143530639228, failure на старом ожидании System.currentTimeMillis в test-wave-return-conflicts.ts:14. Исправлено точное ожидание на SystemClock.elapsedRealtime и добавлены проверки ограничения фактического чтения/размера; production аудио не менялся. APK №1193 success 163/163 остаётся последней подтверждённой полной сборкой. Новый CI отдельно; локальные Bun/Android-тесты не запускались.


### Локальные преобразования выбранных штрихов и повтор загрузки аудио (02.12.2026)

- Выбранный штрих в общем WaveInkCanvas теперь поворачивается и отражается вокруг центра собственного ограничивающего прямоугольника, а не всего холста, без смещения на другую сторону рисунка. Прежнее преобразование всего холста сохранено; выход за границы отклоняется без обрезки и изменения истории, остальные штрихи и исходное фото не меняются. Сериализация до изменения истории, без изменения формата сохранения. Аудиоплеер при явном повторе загрузки пытается восстановить прежнюю позицию воспроизведения после получения корректной длительности; позиция ограничивается длительностью, применяется только для того же источника и не запускает воспроизведение автоматически. Добавлены направленные регрессии в существующие CI-тесты. APK №1196 [run 46902555616](https://github.com/BauRP/exact-screenshot-match/actions/runs/46902555616), job 143535832247, completed/success, SHA 3d7df2de6754f8df3b07dbcfd66999a72f6b4d2b подтверждает предыдущие пакеты 90,58%; не начислять повторно. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Явная многостраничная разбивка абзацев и направление задач (02.12.2026)

- Явная разбивка текущей страницы и всей заметки по высоте теперь планирует несколько измеренных разрывов внутри длинных обычных верхнеуровневых абзацев независимо от положения курсора. Разрывы применяются с конца документа одной транзакцией; действуют ограничения на число разрывов, размер текста и защиту Tape, code и встроенных атомов. При невозможности безопасного полного разбиения конкретный абзац остаётся целым; существующие именованные и ручные границы не удаляются. Авторазбивка при вводе сохраняет прежний ограниченный алгоритм. В живом DOM интерактивных задач теперь применяется сохранённый RTL/LTR, включая обновление NodeView при смене направления/Undo. Добавлены регрессии на многократный разрыв абзаца при курсоре на другой странице и сохранение направления строки задач. APK №1197 [run 46903329807](https://github.com/BauRP/exact-screenshot-match/actions/runs/46903329807), job 143538608155, completed/success, SHA 0b7431ebe0f50a80a7c95b0eb903e70d026902eb, подтверждает предыдущие 90,66%; не начислять повторно. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Многостраничная разбивка списков и цитат, редактирование ссылки по курсору (02.12.2026)

- Явная разбивка всей заметки/страницы по высоте теперь планирует несколько разрывов длинного списка, цитаты или callout между целыми дочерними блоками, в том числе нумерованного списка внутри цепочки одиночных quote/callout. Измеряет дочерние DOM-границы и резервирует наблюдаемую высоту оболочек; сохраняет начальную нумерацию каждой части, атрибуты, ручные границы, курсор и Undo. Отказывается от частичного плана, если отдельный дочерний элемент не помещается; не дублирует listItem, Fold, задачу или атом. Внешние ссылки: диалог редактирования теперь работает с курсором внутри существующей ссылки, захватывая её полный непрерывный диапазон, включая разные текстовые стили. Соседние разные ссылки на границе, Tape/code и закрытые разделы защищены; сохраняются прежние правила безопасного URL и неизменности документа. Добавлены регрессии на два разрыва списка и наследование нумерации, отказ для неделимого элемента, редактирование ссылки по курсору и неоднозначные/скрытые ссылки. APK №1198 [run 46904311264](https://github.com/BauRP/exact-screenshot-match/actions/runs/46904311264), job 143542166993, completed/success, SHA 5ac8bc943b3d7fc4cfc6169f38fbcffd0acf5257 подтверждает предыдущие 90,71%; не начислять повторно. Отдельный emulator CI №374 [run 46904311446](https://github.com/BauRP/exact-screenshot-match/actions/runs/46904311446) failure: job 143542168120 SDK download failure и Maven 429 при разрешении hamcrest-library, job 143542167322 WebView JavaScript callback timed out в AndroidShellInstrumentedTest; пять прочих jobs success. Причина тайм-аута приложения не установлена; не заявлять, что весь emulator CI успешен или что весь сбой только инфраструктурный. Не менять/отключать workflow, не добавлять ручные проверки в программную очередь. Новый APK CI отдельно.


### Многостраничная разбивка вложенных абзацев и навигация по веткам папок (03.12.2026)

- Явное многостраничное разбиение по высоте расширено на длинные обычные абзацы внутри цепочек одиночных quote/callout до глубины 8: резервируется измеренная высота оболочек, применяются несколько безопасных разрывов с сохранением оболочек, текста, marks, курсора, ручных границ и одной отмены. При отсутствии измерения или наличии неделимого семантического элемента прежний отказ сохраняется; данные не теряются. В выдвижной навигации добавлены «Показать текущую» (открывает только предков текущей папки) и «Свернуть ветку» (сворачивает выбранную ветку с дочерними папками, не затрагивая соседние ветки; текущая папка остаётся видимой). Используются прежние локальные настройки сворачивания, без переписывания папок/заметок. Добавлены направленные регрессии многостраничного вложенного абзаца, отказа без DOM, навигации и циклов. APK №1199 [run 46910812860](https://github.com/BauRP/exact-screenshot-match/actions/runs/46910812860), job 143565399348, completed/success, SHA f67bda1f4aba7145535aa9a69c0c13caaf8bdfa3 подтверждает предыдущие 90,80%; отдельный Android CI №375 [run 46910812862](https://github.com/BauRP/exact-screenshot-match/actions/runs/46910812862) также completed/success. Не начислять повторно; новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Разбиение вокруг неделимых блоков, цвета вставки и команды / (03.12.2026)

- Явная многостраничная разбивка длинных списков и quote/callout теперь сохраняет слишком высокий неделимый дочерний элемент целиком на отдельной странице и переносит остальные подходящие дочерние блоки, вместо отказа от всего контейнера. Нумерация, оболочки, форматирование, ручные границы, одна отмена и ограничения плана сохранены; счётчик оставшихся oversized отражает фактические неделимые дочерние элементы. Вставка из браузера сохраняет непрозрачные CSS #RGBA/#RRGGBBAA, современный rgb с пробелами и непрозрачной alpha, преобразуя в прежний безопасный шестизначный HEX; прозрачные/невалидные значения и произвольные CSS по-прежнему отвергаются. Меню / получило казахские и английские поисковые синонимы для групп задач, заголовков 1/3/4/5/6 и блока кода; в закрытом Fold команда не активируется даже при скрытой программной позиции курсора. Добавлены регрессии для перечисленных случаев. Формат сохранения и существующий интерфейс не расширялись. APK №1200 [run 47026140479](https://github.com/BauRP/exact-screenshot-match/actions/runs/47026140479), job 143979417221, completed/success, SHA 248eb60ae1ebd23a5936500b392b1e36d98e10ed подтверждает предыдущие 90,90%; не начислять повторно. Последний отдельный Android CI №375 success относится к предыдущему SHA f67bda1f4aba7145535aa9a69c0c13caaf8bdfa3. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Перенос целых контейнеров между страницами и устойчивые настройки редактора (03.12.2026)

- Явные команды переноса/копирования на существующую страницу, соседнюю страницу и к краю текущей страницы используют единое разрешение диапазона. Курсор или выделение внутри одного верхнеуровневого нумерованного/маркированного списка, цитаты или callout разрешает перенос всего контейнера, сохраняя вложения, начальную нумерацию, форматирование и выделение. Обычные вверх/вниз, дублирование и перенос на новую страницу сохраняют прежнюю более узкую семантику; таблицы из позиции внутри ячейки, смешанные выделения и скрытая позиция в закрытом Fold не разрешаются. Действия по редактированию callout и общие перемещения/дублирование также защищены от скрытой позиции. Настройки редактора при отказе записи localStorage сохраняются в памяти текущего сеанса; последующие действия используют последний выбор и уведомляют интерфейс, при успешной записи временный fallback сбрасывается. Сохранение между перезапусками при отказе хранилища не обещается. Добавлены транзакционные регрессии переноса/копирования четырёх типов контейнеров, Undo, защиты скрытого раздела и отказа записи настроек. Схема хранения заметок не изменена. APK №1201 [run 47028304398](https://github.com/BauRP/exact-screenshot-match/actions/runs/47028304398), job 143986614857, completed/success, SHA 1e61b6046250554e972bbd1546003181127253ab подтверждает предыдущие 91,01%; не начислять повторно. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Новые страницы для целых контейнеров и продолжение абзацев в составных цитатах (03.12.2026)

- Команды переноса/копирования на новую страницу теперь работают из текста одного верхнеуровневого списка, цитаты или информационного блока, используя общий безопасный диапазон переноса. Создание новой страницы и перенос выполняются одной транзакцией, сохраняют нумерацию, вложения, выделение и исходные ручные границы; при переносе единственного блока сохраняется пустой исходный лист. Для Fold по-прежнему требуется явное выделение целого раздела; из ячейки таблицы, скрытой позиции и смешанного диапазона перенос не разрешён. Обновлены сообщения существующих кнопок. Явная разбивка по высоте теперь дополнительно продолжает слишком длинные обычные абзацы среди нескольких дочерних блоков цитаты/callout; после планирования границ дочерних блоков измеряются внутренние разрывы текста с резервированием высоты оболочек. Прежний лимит разрывов, форматирование, курсор, Undo и ручные границы сохраняются. Семантически неделимые listItem, Fold, атомы и защищённый текст не разрезаются. Добавлены направленные регрессии на перенос/копирование четырёх видов блоков на новую страницу, отказ скрытого/неявного переноса раздела и многостраничную разбивку длинного абзаца между соседними блоками. Формат заметок не изменён. APK №1202 [run 47028974808](https://github.com/BauRP/exact-screenshot-match/actions/runs/47028974808), job 143988835813, completed/success, SHA 9276fc6ef1e7e9f07d55d63adbaab303db8ad234 подтверждает предыдущие 91,12%; не начислять повторно. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Явное перетаскивание блоков и рекурсивная разбивка составных контейнеров (03.12.2026)

- Добавлена явная ручка «Перетащить» в существующем меню управления блоками: мышь/палец/перо через Pointer Events и захват указателя, анимированный указатель границы вставки, прокрутка области редактора у края, отмена Escape/blur/pointercancel/lostpointercapture. Перетаскивается один блок или выделенная группа непосредственных соседей документа/открытого Fold. Снимок документа и выделения защищает от устаревшего жеста; пересечение разделителей страниц и перенос в иной раздел запрещены, для них остаются прежние явные команды. Одна транзакция с отдельной группой Undo, сохранением направления выделения, форматирования, вложений и stored marks. Регрессии транзакций, проверки границ и вычисления указателя добавлены в существующий скрипт. Программная реализация движения блоков завершает ранее записанное отсутствие drag/drop; подтверждение только после новой сборки, ручная приёмка отдельно. Разбиение по высоте дополнительно рекурсивно обрабатывает слишком высокие списки и quote/callout среди нескольких дочерних блоков составной цитаты/инфоблока, до глубины 8, с общим лимитом разрывов, измеренной высотой оболочек и сохранением номеров пунктов. Добавлена регрессия пяти фрагментов нумерованного списка, ручной границы и Undo. Неделимые listItem, Fold и защищённые атомы остаются целыми, №27 пока не закрыт. APK №1203 [run 47029663922](https://github.com/BauRP/exact-screenshot-match/actions/runs/47029663922), job 143991102157, completed/success, SHA 4edc73df92367aad6701897b590d80af51048c16 подтверждает предыдущие 91,21%; не начислять повторно. Отдельный Android CI №376 [run 47029663881](https://github.com/BauRP/exact-screenshot-match/actions/runs/47029663881) queued/pending. Новый CI отдельно. Локальные Bun/Android-тесты не запускались.


### Групповое редактирование векторных линий и адаптивный размер фото (03.12.2026)

- Общая WaveInkCanvas для автономных рисунков и фотоаннотаций получила режим «Выбрать несколько»: касания штрихов включают/исключают их из группы, есть выбор всех и сброс. Выделенная группа перемещается стрелками с общей ограниченной трансляцией, масштабируется относительно общих границ, отражается/поворачивается относительно центра группы, меняет цвет и толщину, дублируется с одинаковым смещением копий или удаляется одной операцией. Не выбранные штрихи, исходные фотографии, порядок остальных линий, прежний формат сериализации и лимиты 120 штрихов/120 КБ сохраняются; пустая группа не преобразуется во весь рисунок. Сериализация и принятие родителем предшествуют изменению истории, Undo/Redo сбрасывают устаревшее выделение. Добавлены геометрические тесты групповых операций, независимости копий, лимитов и сохранения других штрихов. Перетаскивание ручки ширины фотографии на узком экране теперь учитывает фактически отображённую ширину, когда она меньше сохранённой: уменьшение реагирует сразу, короткое касание и увеличение уже ограниченной фотографии не перезаписывают исходный размер. Ошибка захвата указателя не оставляет незавершённый жест, вторичный указатель не запускает resize. Направленные тесты геометрии узкой ширины и прежних ограничений добавлены. Перемещение группы доступно кнопками, не заявляется жест группового перетаскивания или pinch; сохранение проверяется штатным CI. Формат хранения и внешние интеграции не изменены. APK №1204 [run 47030908072](https://github.com/BauRP/exact-screenshot-match/actions/runs/47030908072), job 143995235472, completed/success, SHA f2f7b4b6c81c0b6011a89f9927c1baa64abec3eb подтверждает 91,30% и №20. Отдельный Android CI №376 отменён, №377 [run 47030908075](https://github.com/BauRP/exact-screenshot-match/actions/runs/47030908075) in_progress/pending. Новый APK CI отдельно. Локальные Bun/Android-тесты не запускались.


### Жест группового перемещения и порядок слоёв (03.12.2026)

- №3/29: Выбранную группу линий рисунка и фотоаннотации можно перемещать пальцем, мышью или пером непосредственно за выбранный штрих; касание без движения снимает его выделение, порог 4 CSS px отделяет касание от жеста. Снимок исходных линий и индексов фиксируется на начало жеста, общие границы не дают обрезать геометрию, предпросмотр не сериализует рисунок на каждом движении, при завершении применяется один Undo; отмена/отказ сохранения возвращают исходные линии и историю. Выбранную группу можно переносить на передний/задний план или на один слой вперёд/назад; внутренний порядок группы и остальных линий сохраняется, новые индексы выделения назначаются только после успешного сохранения. Защищён захват указателя и изменение выделения другими кнопками во время жеста. Добавлены направленные тесты геометрии, границ и порядка слоёв. Формат хранения, оригиналы фото и лимиты не изменены. APK №1205 [run 47032904377](https://github.com/BauRP/exact-screenshot-match/actions/runs/47032904377), job 144001867379, completed/success, SHA 4fa1dc2246e35337c42825b3832f70c743dff926 подтверждает 91,58%. Отдельный Android CI №377 [run 47030908075](https://github.com/BauRP/exact-screenshot-match/actions/runs/47030908075) completed/failure: 6/7 jobs success; API34 phone job 143995348012 failure на инструментальных OCR/layout тестах; точная первопричина не подтверждена. Новый APK CI отдельно. Локальные Bun/Android-тесты недоступны (нет Bun/SDK и сетевого доступа к GitHub из контейнера), не заявлять их прохождение.


### Копирование выделенных линий и защита изменения размера фото (03.12.2026)

- №2/3/29: В режиме выбора линии рисунка и фотоаннотации теперь можно копировать одну или несколько выделенных линий в существующий локальный буфер и вставлять их в другой рисунок/фото с сохранением геометрии, цвета и порядка слоёв. Вставка через общую панель проходит сериализацию, принятие родителем и одну операцию Undo; новые линии выделяются для последующего редактирования. Пустой или неверный выбор не стирает предыдущий буфер. Вставка не подменяет повреждённое исходное содержимое и не превышает 120 штрихов/120 КБ; прежнее полное копирование сохранено. Буфер не передаётся системному clipboard и не пишется на диск. Слайдер размера фото захватывает основной указатель, показывает предварительное значение с начала жеста и освобождает захват при завершении/отмене; остальные настройки размера защищены от параллельного жеста. Добавлены проверки выбранных линий, порядка, лимитов, повреждённого содержимого и обработки слайдера. Исходный HEAD f480996fd62d4180cdf0b398cf14e9421931cb00. APK №1206 [run 47036096075](https://github.com/BauRP/exact-screenshot-match/actions/runs/47036096075), job 144012545578, completed/failure: повторное объявление const layers в scripts/test-wave-ink-geometry.ts:385/283. Исправлено имя локального тестового набора на groupLayers; проверки предыдущего пакета не ослаблены. Последняя успешная APK №1205 (91,58%) остаётся подтверждённой базой до новой сборки. Отдельная Android CI №377: AndroidShellInstrumentedTest.appStartsAndNavigationRemainsInsideSystemBars — WebView JavaScript callback timed out, 6/7 jobs success; первопричина не установлена. Локальные Bun/SDK-тесты не запускались; новый CI отдельно.


### Вложенные цитаты, форматирование браузера и команды / (03.12.2026)

- №15/18/19/21/23: Markdown-вставка сохраняет вложенные цитаты и информационные блоки до пяти уровней, пустые строки внутри цитат, форматирование и направление текста каждого абзаца; CAUTION преобразуется в существующее предупреждение. Слишком глубокая вложенность остаётся исходным текстом без уплощения. Поддержана одновременная жирность и курсив через тройные Markdown-маркеры. HTML-вставка преобразует старый тег FONT в безопасный span, сохраняет допустимый цвет, размер и шрифт из локального каталога, выбирает первый доступный локальный шрифт из списка CSS fallback, распознаёт промежуточные числовые веса 600–1000. Небезопасные CSS, URL и внешние ресурсы не принимаются. Меню / дополнено английскими и казахскими поисковыми фразами для существующих команд страниц, обычного текста и разделителя. Добавлены направленные проверки; формат документа, существующий дизайн, native ads и PDF runs не изменены. Исходный HEAD bebb918de8cadf888581911bd56ec4ddc92324e5. APK №1207 [run 47037086237](https://github.com/BauRP/exact-screenshot-match/actions/runs/47037086237), job 144015877815, completed/success, 163/163 шагов, подтверждает 91,86% и исправление теста №1206. Новый APK CI отдельно. Локальные Bun/Android-тесты не запускались. Отдельный Android CI №377 ранее failure на Android 14 WebView timeout, 6/7 jobs success; первопричина не установлена.


### Перестановка между страницами, навигация и память настроек (03.12.2026)

- №8/10/11: Стрелки перестановки карточек на границах страниц теперь получают соседей из полного списка текущего раздела при выключенном поиске, сохраняя прежние ограничения одной папки и группы закрепления, существующую атомарную запись и Undo. При поиске сохраняется прежняя граница видимой страницы, чтобы не перемещать через скрытые результаты. Автоматический переход за перемещённой карточкой не добавлен. В выдвижной навигации ArrowUp/ArrowDown/Home/End перемещают фокус только по видимым папкам, открытие панели и «Показать текущую» прокручивают к активной папке, не меняя структуру или выбор. Номер страницы и размер списка сохраняются в памяти сеанса при отказе записи localStorage, а успешная последующая запись переносит последнее значение на диск. Добавлены направленные регрессии границ страниц, навигации и отказов настроек. Хранилище самих заметок и native ads не изменены. Исходный HEAD 1c693ff2b9bb4622a7475a7942ad4ed2faf52a56. APK №1208 [run 47040617989](https://github.com/BauRP/exact-screenshot-match/actions/runs/47040617989), job 144027732475, completed/success, 163/163 шагов, подтверждает 92,04%. Новый APK CI отдельно. Локальные Bun/Android-тесты не запускались. Отдельный Android CI №377: WebView callback timeout Android 14, 6/7 jobs success; первопричина не установлена.


### Завершение аудиозаписи, контраст бумаги и точная линейка (03.12.2026)

- №25/26/35/36: Браузерная аудиозапись при самопроизвольном завершении потока сбрасывает индикатор, освобождает микрофон до асинхронной записи вложения, хранит куски только внутри конкретного MediaRecorder и очищает их при завершении или ошибке; пользователь получает сообщение при прерывании записи. Существующие обещания записи, сохранение Blob и отказ от несохранённого черновика сохранены. Android native recorder не изменён. Проверка CSS цветов бумаги/курсора различает допустимый синтаксис с запятыми и современный синтаксис с пробелами и slash-alpha; смешанные/пустые разделители не сохраняются как допустимые цвета. Линейки используют точные периоды 20/28/36 CSS px вместо накопления дополнительного пикселя на каждом ряду; клетки и поля сохранены. Добавлены направленные проверки поведения остановки, очистки и синтаксиса цветов/периодов. Новые схемы хранения и темы не добавлены. Исходный HEAD af5c53e55630612b1da777bfd1b477a7ba286401. APK №1209 [run 47041799931](https://github.com/BauRP/exact-screenshot-match/actions/runs/47041799931), job 144031716239, completed/success, 163/163 шагов, подтверждает 92,19%. Новый APK CI отдельно. Локальные Bun/Android-тесты не запускались. Отдельный Android CI №377: WebView callback timeout Android 14, 6/7 jobs success; первопричина не установлена.


### Единый ответ Tape и защита редактирования ссылок (03.12.2026)

- №28/24: Tape теперь определяет непрерывный скрытый ответ в пределах одного текстового блока по модели документа, а не по одному DOM span. Нажатие раскрывает/скрывает все части такого ответа с разным жирным/курсивным оформлением или ссылками, не раскрывая соседние ответы через обычный текст или атом. Сопоставление DOM проверяет границы и ограничено 1000 span; при устаревшем DOM сохраняется действие только над выбранным span. Нажатие предотвращает стандартный переход по вложенной ссылке. При уходе приложения в фон видимые ответы скрываются без изменения документа и истории; слушатель удаляется при уничтожении редактора. Редактирование ссылок повторно валидирует диапазон непосредственно перед транзакцией, не изменяет Tape, inline code, закрытый Fold или смешанные блоки даже при искусственном target, не создаёт Undo для эквивалентного URL. Добавлены регрессии непрерывных ответов, отдельных блоков, скрытых ссылок и отсутствия изменений. Схема документа и дизайн сохранены. Исходный HEAD 237b2ea9dd514aeba9ef5eeada0e13c37e0b0c4b. APK №1210 [run 47043082946](https://github.com/BauRP/exact-screenshot-match/actions/runs/47043082946), job 144036055452, completed/success, 163/163 шагов, подтверждает 92,34%. Android CI №378 [run 47043082932](https://github.com/BauRP/exact-screenshot-match/actions/runs/47043082932) на момент начала queued; результат не подтверждён. Отдельный Android CI №377: WebView callback timeout Android 14, 6/7 jobs success; первопричина не установлена. Локальные Bun/Android-тесты не запускались. Новый APK CI отдельно.


### Переход за перемещённой карточкой и исправление CI (03.12.2026)

- №8/10: После успешной перестановки одной карточки интерфейс находит её ID в новом порядке заметок, автоматически показывает нужную страницу и запоминает номер в ручной сортировке. Стрелка вниз следует за исходно нажатой карточкой, а не за соседом, использованным для транзакции. При отказе/отсутствии изменений, смене папки, исчезновении карточки или активном поиске не выполняется нежелательный переход. Запись заметок и Undo/Redo остаются прежними; пакетное перемещение не менялось. Добавлены направленные проверки перехода через границу 12/24 карточек и сохранения идентичности. Исправлено устаревшее точное ожидание test-wave-blocks.ts:14 для группового переключения Tape: проверяются общий флаг open и применение ко всем частям ответа; тест не удалён, существующие поведенческие регрессии Tape сохранены. Исходный HEAD b9b5e652471985e529a35107704a442400054b1e. APK №1211 [run 47044574965](https://github.com/BauRP/exact-screenshot-match/actions/runs/47044574965), job 144041043479, completed/failure: Verify note learning blocks and slash commands, scripts/test-wave-blocks.ts:14 ожидал старое classList.toggle с одним аргументом. Исправлено в этом пакете. APK №1210 [run 47043082946](https://github.com/BauRP/exact-screenshot-match/actions/runs/47043082946), job 144036055452, completed/success, 163/163 шагов, остаётся подтверждённой базой 92,34%. Android CI №378 [run 47043082932](https://github.com/BauRP/exact-screenshot-match/actions/runs/47043082932): все 7/7 jobs success, включая обе Android 34 конфигурации; прежний сбой №377 не воспроизвёлся, первопричина не доказана. Локальные Bun/Android-тесты не запускались. Новый APK CI отдельно.


### Наследование оформления, RTL Undo и поиск инструментов (03.12.2026)

- №14/15/19/21/23: Безопасная вставка HTML наследует text-align через контейнеры, включая start/end с разрешением относительно направления дочернего блока; учитывает dir/style.direction корневого html при отсутствии переопределения body. Невалидные CSS не заменяют допустимое выравнивание. Прежние allowlist и лимиты сохранены. Смена направления текста отделена closeHistory от предыдущего ввода: отмена направления сохраняет набранный текст. Поиск инструментов дополнен казахскими и английскими синонимами существующих действий; меню / распознаёт второй заголовок по английскому/казахскому названию и нормализует устаревший индекс навигации. Добавлены направленные проверки наследования, Undo и поиска. Новых инструментов, схем хранения и изменения дизайна нет. Исходный HEAD 03f2d16e36d5fee5c07785b14d3250f04e47341e. APK №1212 [run 47046976166](https://github.com/BauRP/exact-screenshot-match/actions/runs/47046976166), job 144049052226, completed/success, 163/163 шагов, подтверждает 92,58% и исправление теста №1211. Android CI №378 [run 47043082932](https://github.com/BauRP/exact-screenshot-match/actions/runs/47043082932): 7/7 jobs success. Локальные Bun/Android-тесты не запускались. Новый APK CI отдельно.


### Отмена экспорта и исправление CI (03.12.2026)

- №32: Экспорт одного файла или ZIP нескольких заметок использует существующий механизм отмены NoteCopyOperation: контрольные точки до/после подготовки каждого файла, упаковки и записи кеша, прогресс по готовым файлам, отмена непосредственно в диалоге экспорта. При отмене до системной передачи исходные заметки/выбор не изменяются; если кеш уже записан, ошибка или отмена удаляет временный файл. После передачи системному меню отмена подготовки блокируется, завершение текущей генерации одного файла может потребовать времени; обещания мгновенной остановки нет. Сохранены форматы, лимиты, скрытие Tape, native ads и существующие экспортные правила. Исправлен собственный дефект предыдущего пакета: regex добавления синонима изменил literal типа direction для moveToolbarTool; восстановлено up/down/first/last и добавлен синоним только в таблицу поиска. Добавлены направленные проверки отмены и команды вверх. Исходный HEAD 1d309af5b42132a0c7f7438b4c46389977f4438f. APK №1213 [run 47049277953](https://github.com/BauRP/exact-screenshot-match/actions/runs/47049277953), job 144056786819, completed/failure: TypeScript static checks, TS2367/TS2345 из-за изменённого literal up в editor-preferences.ts:63, исправлено в этом пакете. APK №1212 [run 47046976166](https://github.com/BauRP/exact-screenshot-match/actions/runs/47046976166), job 144049052226, completed/success, 163/163 шагов, подтверждённая база 92,58%. Android CI №378: 7/7 jobs success. Локальные Bun/Android-тесты не запускались. Новый APK CI отдельно.


### Восстановление позиции аудио и безопасное создание записи (03.12.2026)

- №36: Восстановление позиции аудиозаписи после повторной загрузки теперь общее для loadedmetadata/durationchange: неизвестная длительность не сбрасывает ожидающую позицию, повторный неудачный retry не заменяет её нулём, восстановление происходит только для того же источника при конечной длительности и после успешного seek. Смена вложения или поколения загрузки исключает отображение прежнего URL; обработка метаданных и позиции игнорирует несовпадающий источник, значения времени проверяются. Ручная перемотка отменяет отложенное восстановление. Автоматического запуска воспроизведения нет. Новая запись в IndexedDB использует create-only add вместо put, исключая перезапись существующей записи при совпадении ID; явная запись по существующему ID не изменена. Добавлены направленные проверки повторного открытия, поздней длительности, смены источника и create-only. Нативная запись и лимиты не изменены. Исходный HEAD 8f4f34c970b406c91d23d6bee26163adf82526f7. APK №1214 [run 47050244902](https://github.com/BauRP/exact-screenshot-match/actions/runs/47050244902), job 144060091334, completed/success, 163/163 шагов, подтверждает 92,82% и исправление №1213. Android CI №378: 7/7 jobs success. Локальные Bun/Android-тесты не запускались. Новый APK CI отдельно.
