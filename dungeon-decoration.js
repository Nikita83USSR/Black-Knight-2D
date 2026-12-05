(function attachDungeonDecoration(root) {
    function getNorthWallTorchAnchors(grid, rooms, tileSize = 40, faceDepth = 64) {
        if (!Array.isArray(grid) || !Array.isArray(rooms)) return [];
        const anchors = [];

        for (const room of rooms) {
            if (!room || !Number.isInteger(room.x) || !Number.isInteger(room.y) ||
                !Number.isInteger(room.w) || room.w <= 0) continue;

            const row = grid[room.y];
            const above = room.y > 0 ? grid[room.y - 1] : null;
            if (!row) continue;

            const runs = [];
            let run = [];
            for (let tileX = room.x; tileX < room.x + room.w; tileX++) {
                const hasNorthWall = row[tileX] === 1 && (!above || above[tileX] !== 1);
                if (hasNorthWall) {
                    run.push(tileX);
                } else if (run.length) {
                    runs.push(run);
                    run = [];
                }
            }
            if (run.length) runs.push(run);
            if (!runs.length) continue;

            // If a doorway splits the upper edge, put one torch in each of the
            // two longest real wall segments. Otherwise use a balanced pair on
            // a long uninterrupted wall, or one centered torch on a short wall.
            let selectedRuns = runs;
            if (runs.length > 1) {
                selectedRuns = [...runs]
                    .sort((a, b) => b.length - a.length || a[0] - b[0])
                    .slice(0, 2)
                    .sort((a, b) => a[0] - b[0]);
            }

            const roomAnchors = [];
            if (selectedRuns.length === 1 && selectedRuns[0].length >= 8) {
                const wallRun = selectedRuns[0];
                const leftIndex = Math.floor((wallRun.length - 1) / 3);
                const rightIndex = Math.floor((wallRun.length - 1) * 2 / 3);
                roomAnchors.push(wallRun[leftIndex]);
                if (rightIndex !== leftIndex) roomAnchors.push(wallRun[rightIndex]);
            } else {
                for (const wallRun of selectedRuns) {
                    roomAnchors.push(wallRun[Math.floor((wallRun.length - 1) / 2)]);
                }
            }

            roomAnchors.forEach((tileX, index) => {
                anchors.push({
                    key: String(room.id) + ":" + String(tileX),
                    roomId: room.id,
                    tileX,
                    x: (tileX + 0.5) * tileSize,
                    wallZ: room.y * tileSize + faceDepth,
                    primary: index === 0
                });
            });
        }

        return anchors;
    }

    const api = { getNorthWallTorchAnchors };
    root.DungeonDecoration = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
