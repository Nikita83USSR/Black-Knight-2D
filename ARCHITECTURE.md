# ARCHITECTURE.md

## Технический стек
- Язык: JavaScript (ES6+).
- Графика: Three.js 0.170.0 / WebGL для игрового мира.
- Физика: Собственная система коллизий (AABB + скольжение вдоль стен).

## Основные модули
1. **Core**: Цикл игры, обработка ввода, система состояний.
2. **Entity**: Базовый класс для игрока, врагов, объектов.
3. **Render**: Система отрисовки спрайтов, частиц и UI.
4. **World**: Генерация уровней, управление тайлами.
5. **LootSystem**: Генерация предметов, расчет редкости, характеристики.
6. **Inventory**: Управление данными предметов, экипировка.
7. **Trade**: Логика взаимодействия с торговцами.

## Структура данных
- `Player`: { x, y, hp, stats, inventory, equippedItems, animationState }
- `Item`: { id, name, rarity, type, stats, price, spriteId }
- `Enemy`: { id, type, hp, stats, lootTable, aiState }

## Визуальные стандарты
- Пиксельный стиль (Pixel Art).
- Цветовые коды редкости:
    - Обычный: #808080 (Серый)
    - Необычный: #00FF00 (Зеленый)
    - Редкий: #0000FF (Синий)
    - Эпический: #FF00FF (Фиолетовый)
    - Легендарный: #FFD700 (Золотой)

## Rendering architecture: Three.js 3D world

- The dungeon grid, room rectangles, player coordinates, AABB collision and path connectivity remain authoritative logical data. Their coordinates are mapped into the X/Z ground plane; rendering meshes never define gameplay collision.
- The complete dungeon world is rendered with Three.js: instanced stone floor, raised volumetric masonry, portal meshes and a character billboard in 3D space.
- An elevated angled orthographic camera creates visible depth while preserving the room grid and readable controls.
- Floor surfaces, volumetric brick walls, portal and character billboard are all Three.js objects placed in 3D world coordinates.
- Use the 3D renderer for dynamic point lights, soft shadows, emissive materials, animated torch light, fog, particles, spell effects and post-processing.
- Gameplay rendering is WebGL-only. The menu renderer uses a second Three.js WebGL canvas for artwork, blood text and particles; its small offscreen 2D canvases only rasterize glyph and ash textures.
- Keep simulation, update and collision code independent of the rendering backend so the visual layer can be replaced without changing gameplay rules.


## Главный экран

- Заставка `assets/main.jpg` используется как полноэкранный фон главного меню.
- Надписи «НАЧАТЬ ИГРУ», «НАСТРОЙКИ» и «НАЗАД» отрисовываются отдельными плоскостями Three.js с GLSL-шейдером: движущиеся красные прожилки, мокрые блики и мягкое свечение.
- Лёгкие частицы-угли проходят поверх фона. Кнопки остаются HTML-элементами для доступности и работы при недоступности WebGL; в этом случае включается CSS-запасной стиль.
- Группа меню центрирована и увеличена на 30%; «НАСТРОЙКИ» пока открывает пустой экран с единственной кнопкой «НАЗАД». «НАЧАТЬ ИГРУ» скрывает меню и запускает Three.js 3D-подземелье.
- Игровой мир, пол, объёмные стены, портал и персонаж теперь рисуются Three.js через WebGL. Генерация комнат и коллизии сохраняют исходную сеточную логику.


## Menu atmosphere and presentation update

- Black ash petals are separate transparent Three.js planes with individual fall speed, sway and spin; every petal enters above the top edge, crosses the full viewport and respawns above the top after leaving the bottom. Their size is normalized for desktop and mobile screens. They render in the foreground and may pass over menu labels.
- Blood-text masks use the button's computed font and the measured DOM text range, so the animated shader follows the actual glyphs instead of stretching across the whole button.
- The gold God Ray experiment was removed until its intended position and direction are defined.
- The menu artwork is stretched to the complete visible viewport (`background-size: 100% 100%`) to avoid cropping at non-16:9 aspect ratios.
- After successful WebGL initialization, visible menu lettering is rendered only as Three.js shader meshes. The underlying HTML buttons remain transparent clickable hit areas; if the menu renderer fails, CSS labels remain available as fallback.


## Ember animation

- The menu effect renderer uses a centered orthographic camera and explicit screen-pixel to world-coordinate conversion for labels, embers and ash petals.
- Ember particles spawn in 12 evenly distributed horizontal columns across the entire bottom edge, with an individual hidden launch delay to stagger their arrival. Each rises to a randomized point around the screen midpoint.
- At the midpoint, an ember flashes at full brightness for 0.5 seconds and continues rising during both the flash and the subsequent 1.45-second cooling/fade to near-black before respawning below the screen.
- The previous top-down ember stream is removed. Black ash petals retain their own slow falling motion and full-width distribution.


## Dungeon lighting and menu text contrast
- Wall sconces are placed on the inner face of selected north room walls using maximin room spacing. Up to 10 warm point lights keep WebGL light cost predictable; a low-intensity player-follow light provides fill in dark corridors.
- Grey stone uses mid-dark linear albedo values with mortar detail; the light rig adds neutral base visibility, cool fill and warm torch pools rather than a flat unlit tint.
- Blood menu labels have a separate black silhouette mesh sharing the exact glyph alpha texture, offset slightly down/right and rendered behind the animated red text.
