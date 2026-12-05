# PROGRESS.md — Black Knight

## Текущая версия
- Браузерная Action RPG на JavaScript и Three.js 0.170.0 / WebGL.
- Главное меню и игровой мир используют Three.js/WebGL. 3D-подземелье содержит инстансированный каменный пол, объёмные кирпичные стены, портал со свечением и текстурированный billboard-объект рыцаря.
- Игрок: пиксельный рыцарь из assets/knight.png, базовое перемещение и анимации.
- Мир: процедурное прямоугольное подземелье из тайлов 40×40.
- Камера: постоянное приближение 2x, центрирование игрока и ограничение границами мира.

## Главное меню
- «НАЧАТЬ ИГРУ» запускает существующий игровой цикл и показывает HUD.
- «НАСТРОЙКИ» открывает пока пустой экран; на нём только кнопка «НАЗАД». Группа меню центрирована и увеличена на 30%.
- Видимые надписи меню рендерятся GLSL-шейдером Three.js с кровавым переливом; DOM-кнопки остаются прозрачными hit-area элементами, CSS-текст служит аварийным fallback.
- Three.js 0.170.0 подключён как ES-модуль с jsDelivr CDN; фон — существующий `assets/main.jpg`.
- Чёрные лепестки пепла падают на переднем плане по всей ширине: каждый появляется выше верхней границы, проходит весь экран и уходит ниже нижней. Угольки равномерно распределяются по ширине, получают случайную задержку старта, поднимаются снизу примерно до середины, вспыхивают на 0,5 секунды и продолжают движение вверх во время почернения и растворения за 1,45 секунды. Кровавый шейдер теперь строит маску по реальному шрифту и координатам DOM-текста. God Ray удалён.
- Фон меню — текстурированная Three.js-плоскость, растянутая на экран; отдельной CSS-картинки и 2D-меню больше нет.

## Dungeon Generator v2
- Генератор изолирован в dungeon-generator.js, не зависит от DOM и принимает воспроизводимый seed.
- BSP создаёт комнаты разного размера; все комнаты имеют строгую прямоугольную геометрию и ровные углы.
- Комнаты сохраняют тематические метки (crypt, chapel, ossuary, armory, library, hall, sanctum, reliquary) для будущего оформления.
- Все помещения связаны остовным деревом; дополнительные соединения создают петли и альтернативные маршруты.
- Коридоры шириной 3 тайла, с прямыми горизонтальными/вертикальными сегментами и максимум одним поворотом на 90 градусов.
- Старт и портал находятся в разных комнатах; портал выбирается в дальней комнате.
- Коллизии проверяют весь внутренний прямоугольник персонажа 48×48.
- Игровая сцена рендерится Three.js через WebGL; повторяющиеся элементы собраны через InstancedMesh.

## Визуальный стиль
- Пол — тёмно-серые каменные плиты с минимальной вариацией оттенков.
- Стены разделены на три независимых элемента: периметрная кирпичная полоса 10 px; верхняя внутренняя грань 64 px, направленная внутрь комнаты; нижняя наружная грань 64 px, направленная за нижнюю границу. Геометрия вычисляется из исходной 2D-схемы и отображается отдельными 3D-мешами. Градиенты, затенение и дополнительные кирпичные накладки на гранях отключены. Верхняя грань допускает визуальное перекрытие корпусом, но контактирует с нижними 6 px ног; нижняя грань останавливает ноги за 6 px до внешнего объёма.
- Оттенки стен детерминированно меняются от seed; фактура сдержанная, сохраняется чёткая геометрия.

## Автоматические проверки
- node tests/dungeon-generator.test.js — 1000 seed на четырёх размерах мира.
- Проверяются: минимум 8 комнат, строго прямоугольные комнаты, ортогональные коридоры без ломаных dogleg-участков, связность карты, проходимость игрока 48×48, отдельный портал и детерминированность.
- Последний прогон до визуальных изменений: PASS, 1000/1000 карт; 12–39 комнат в проверенных размерах.
- node --check main.js и node --check dungeon-generator.js — синтаксис игровых файлов.
- node tests/runtime-smoke.test.js — проверка Three.js WebGL renderer, 3D-камеры, InstancedMesh, портала и отсутствия Canvas 2D gameplay renderer.
- `node --check menu-renderer.js` — синтаксис модуля Three.js (без запуска WebGL-браузера).
- node tests/wall-navigation.test.js — 40 seeded dungeons на четырёх размерах; BFS по позициям персонажа с шагом 4 px, полным AABB 48×48 для пола и нижними 6 px для контакта с верхней стеной; все комнаты должны оставаться достижимыми. В том же тесте есть точные регрессии частичного захода на верхнюю грань и нижней границы.
- node tests/dungeon-decoration.test.js — факелы только на открытых верхних рёбрах комнат, симметрия на длинной стене и отсутствие факела в проёме.
- После публикации нужен ручной визуальный осмотр страницы; mock WebGL не заменяет реальный браузер.

## Следующий этап
- Следующий этап: вручную проверить в браузере перспективу 3D-камеры, occlusion рыцаря за стенами, визуальную высоту кладки и FPS на desktop/mobile.
- Затем добавить объёмный декор и визуально различить помещения по назначению, сохраняя строгую прямоугольную архитектуру.
- Боевая система, враги, лут, инвентарь, торговля и сохранения пока не реализованы.

## Deployment
- GitHub Pages публикует main / (root).
- Изменения вносятся в отдельные рабочие ветки и проходят PR перед слиянием в main.


## Lighting, wall depth and torch placement correction
- Stone has a non-black emissive floor/wall baseline plus a camera-side directional fill; the black distance fog begins beyond normal play view.
- Upper and lower wall faces are separate 3D meshes generated from the original pre-3D rectangles. Shadow/fade meshes and the extra brick-course/joint overlays are disabled; walls render before the knight and cannot swallow the sprite.
- Torches are derived only from exposed north-edge segments on room rectangles. Each room gets a centered sconce or a symmetric pair when the wall is split by a doorway/long enough; no room-center or corridor placement is used.
- Every valid anchor gets a visible emissive flame. Up to ten real point lights are distributed evenly among rooms; the player-follow lantern is stronger.
- Collision uses the full 48x48 floor footprint, a 6px upper-wall foot strip and a 6px lower-wall contact strip so the player cannot enter the lower outward wall volume.
- The main menu's blood-text shader retains its offset black glyph silhouette for contrast.


## Shared wall collision and lazy soundtrack
- Wall collision is isolated in `dungeon-collision.js`, used by the runtime and direct Node regression tests.
- Preserve directional contact: full 48×48 floor AABB, 6px foot contact at the upper inner wall and 6px clearance before the lower outer wall.
- X-then-Y resolution is retained so a blocked axis does not prevent movement along the neighbouring wall.
- The soundtrack is lazy: no audio element or MP3 request is created until the player clicks Start. Then `music-player.js` checks `music/1.mp3` through `music/20.mp3` one at a time, skips missing/unsupported files, advances on track end, and cycles through playable tracks after scanning.
- Static GitHub Pages cannot enumerate a directory, so numbered filenames are the explicit discovery convention; see `music/README.md`.
- Regression commands: `node tests/dungeon-collision.test.js`, `node tests/music-player.test.js`, plus the existing generator, wall-navigation, decoration and runtime-smoke tests.


## Legacy wall layout restored in the 3D renderer
- \`dungeon-walls.js\` reproduces the pre-3D wall rectangles: 10px exposed perimeter strips, 64px upper inner faces and 64px lower outer faces. Side edges have perimeter strips only.
- Three.js renders the perimeter and two face directions as separate InstancedMeshes. The former fade/shadow bands and extra brick-course/joint overlay meshes are removed.
- Wall meshes render before the character and do not depth-occlude the knight. Lower-wall foot contact prevents entering its outward volume.
- Regression command: \`node tests/dungeon-walls.test.js\`. Navigation tests now call the same collision module as the runtime.
