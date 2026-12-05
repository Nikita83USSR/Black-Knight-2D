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


## Dungeon lighting, wall layers and menu text contrast
- Torch anchors are derived from exposed north-edge runs of room rectangles, never from room centers or corridor coordinates. Split upper walls receive centered torches on both sides of the opening; uninterrupted long walls receive a balanced pair.
- All torch flames are emissive; up to ten actual point lights are distributed evenly across room anchors, with a brighter player-follow fill.
- Stone uses a modest emissive baseline, broad neutral light and camera-side fill so wall albedo remains readable even away from a torch. Fog starts beyond the ordinary camera view.
- Upper and lower wall meshes are independent of the depth buffer and render before the knight; the lower wall cannot swallow the character. Collision prevents entering its outward volume.
- The 48x48 grid AABB and separate 6px upper-wall foot contact remain the source of gameplay collision.
- Blood menu labels have a separate black silhouette mesh sharing the exact glyph alpha texture, offset slightly down/right and rendered behind the animated red text.


## Shared collision and lazy audio modules
- `dungeon-collision.js` is the single source of truth for floor AABB, the upper-wall 6px foot strip, unchanged lower-wall behavior and axis-separated wall sliding. It is loaded before the Three.js runtime and can also be required directly by Node tests.
- `music-player.js` owns one HTMLAudioElement, created only after the Start click. It scans the numbered `music/1.mp3`–`music/20.mp3` paths sequentially, skips missing/unsupported tracks, advances on `ended`, and repeats discovered playable tracks. Future tracks are not preloaded.
- GitHub Pages does not expose a static directory index, so deterministic numbered-path probing replaces directory enumeration.


## Legacy wall semantics on the 3D backend
- \`dungeon-walls.js\` is the canonical translation of the old wall rectangles: top face into the room, bottom face outward, left/right as thin perimeter strips only.
- The 3D renderer builds the perimeter, upper inner face and lower outer face as separate InstancedMeshes. Shadow/fade geometry and extra face-course/joint overlays are disabled.
- Wall meshes render in explicit pre-character layers without depth-buffer occlusion. The full floor AABB plus 6px upper and lower foot-contact strips controls movement.
