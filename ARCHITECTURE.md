# ARCHITECTURE.md

## Технический стек
- Язык: JavaScript (ES6+).
- Графика: HTML5 Canvas API.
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

## Rendering architecture: flat 2D world with 3D/WebGL effects

- The dungeon grid, room rectangles, player coordinates, AABB collision and path connectivity remain authoritative 2D data. Rendering meshes never define gameplay collision.
- The planned rendering backend is WebGL with an orthographic camera: no perspective camera and no conversion of the dungeon layout into a navigable 3D world.
- Floor, wall caps/faces and character sprites are rendered as 2D-aligned planes/quads with explicit render layers/depth for occlusion.
- Use the 3D renderer for dynamic point lights, soft shadows, emissive materials, animated torch light, fog, particles, spell effects and post-processing.
- Migrate incrementally: keep the current Canvas renderer as a known-good fallback until WebGL has feature parity for floor, wall boundaries, sprite animation, portal, camera, resize and UI.
- Keep simulation, update and collision code independent of the rendering backend so the visual layer can be replaced without changing gameplay rules.
