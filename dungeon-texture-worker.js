importScripts('./world-scale.js', './dungeon-textures.js');

self.addEventListener('message', event => {
    const request = event.data;
    if (!request || request.type !== 'generate') return;

    try {
        const seed = Number(request.seed) >>> 0;
        const pixels = self.DungeonTextures.createDungeonTexturePixels(
            seed,
            (progress, label) => {
                self.postMessage({ type: 'progress', progress, label });
            }
        );
        const transferables = Object.values(pixels)
            .map(map => map?.data?.buffer)
            .filter(buffer => buffer instanceof ArrayBuffer);
        self.postMessage({ type: 'complete', pixels }, transferables);
    } catch (error) {
        self.postMessage({
            type: 'error',
            message: error instanceof Error ? error.message : String(error)
        });
    }
});
