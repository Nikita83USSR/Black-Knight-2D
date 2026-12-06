import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4173;
const origin = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    stdio: 'ignore'
});

async function waitForServer() {
    for (let attempt = 0; attempt < 40; attempt++) {
        try {
            const response = await fetch(origin);
            if (response.ok) return;
        } catch {}
        await delay(250);
    }
    throw new Error('Local game server did not start.');
}

const results = [];
let browser;

try {
    await waitForServer();
    browser = await chromium.launch({
        headless: true,
        args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--disable-dev-shm-usage'
        ]
    });

    for (const monsterCount of [1, 2]) {
        for (let trial = 1; trial <= 3; trial++) {
            const context = await browser.newContext({
                viewport: { width: 1365, height: 768 },
                deviceScaleFactor: 1
            });
            const page = await context.newPage();
            const pageErrors = [];
            page.on('pageerror', error => pageErrors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error') {
                    const text = message.text();
                    if (!text.includes('music/') && !text.includes('404')) {
                        process.stderr.write('[browser console] ' + text + '\n');
                    }
                }
            });

            try {
                await page.goto(origin + '/?bloodPerf=1&bloodTest=1', {
                    waitUntil: 'load',
                    timeout: 90000
                });
                await page.waitForFunction(
                    () => window.__BlackKnightBloodTest?.isReady() === true,
                    null,
                    { timeout: 90000 }
                );

                const assets = await page.evaluate(
                    () => window.__BlackKnightBloodTest.getAssetStatus()
                );
                assert.equal(assets.playerAtlasLoaded, true, 'player atlas must load');
                assert.equal(assets.monsterAtlasLoaded, true, 'monster atlas must load');
                assert.ok(assets.monsterCount >= 2, 'dungeon must provide at least two living monsters');

                await page.evaluate(() => window.__BlackKnightBloodTest.startGame());
                await page.waitForFunction(
                    () => document.querySelector('#hud')?.classList.contains('hidden') === false
                );

                // Allow the first gameplay render and shader compilation to settle.
                await page.waitForTimeout(500);

                const setup = await page.evaluate(
                    count => window.__BlackKnightBloodTest.startScenario(count),
                    monsterCount
                );
                assert.equal(setup.expectedDropCount, monsterCount * 13);
                assert.equal(setup.dropsAfterSetup, monsterCount * 13);
                assert.equal(setup.deathEvents.length, monsterCount);
                for (const death of setup.deathEvents) {
                    assert.equal(death.hitBurst.particleCount, 5);
                    assert.equal(death.deathBurst.particleCount, 8);
                    assert.equal(death.puddle.createdBlobCount, 5);
                    for (const field of [
                        'particleGenerationMs',
                        'precomputeMs',
                        'particleArrayBuildMs',
                        'internalTotalMs',
                        'dropObjectCreationMs'
                    ]) {
                        assert.ok(Number.isFinite(death.hitBurst[field]));
                        assert.ok(Number.isFinite(death.deathBurst[field]));
                    }
                    for (const field of [
                        'blobCreationMs',
                        'mergeSearchMs',
                        'canvasAllocationMs',
                        'maskRasterMs',
                        'gradientColorMs',
                        'reflectionStreaksMs',
                        'canvasTextureObjectMs',
                        'canvasTextureBuildMs',
                        'geometryCreateMs',
                        'geometryRotateMs',
                        'materialCreateMs',
                        'reflectionMaterialApplyMs',
                        'meshCreateMs',
                        'surfaceSetupMs',
                        'sceneAttachMs',
                        'totalPuddleMs',
                        'maxBlobShapeCallMs'
                    ]) {
                        assert.ok(Number.isFinite(death.puddle[field]),
                            'missing death puddle substage: ' + field);
                    }
                }

                await page.waitForFunction(
                    () => window.__BlackKnightBloodTest.getResult() !== null,
                    null,
                    { timeout: 12000 }
                );

                const result = await page.evaluate(
                    () => window.__BlackKnightBloodTest.getResult()
                );
                process.stdout.write('BLOOD_BENCH_RESULT=' +
                    JSON.stringify({ monsterCount, trial, setup, result }) + '\n');

                assert.equal(result.renderSkipped, true, 'logic-only benchmark must skip software WebGL rendering');
                assert.equal(result.unrelatedGameUpdateSkipped, true);
                assert.equal(result.timedOut, false, 'blood lifecycle must settle before timeout');
                assert.equal(result.dropsCreated, monsterCount * 13);
                assert.equal(result.impacts + result.expired, monsterCount * 13);
                assert.ok(result.puddleBuilds.length >= 2,
                    'death mark and at least one landed-drop puddle build must be measured');

                results.push({ monsterCount, trial, assets, setup, result });
                assert.deepEqual(pageErrors, [], 'browser page must not throw JavaScript errors');
            } finally {
                await context.close();
            }
        }
    }

    const median = values => {
        const sorted = values.slice().sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
    };
    for (const monsterCount of [1, 2]) {
        const runs = results.filter(result => result.monsterCount === monsterCount);
        const deaths = runs.flatMap(run => run.setup.deathEvents);
        const deathMetric = selector => median(deaths.map(event => Number(selector(event) ?? 0)));
        const nestedMetric = (section, field) =>
            deathMetric(event => event[section]?.[field]);
        const puddleMetric = field => nestedMetric('puddle', field);
        process.stdout.write('BLOOD_BENCH_SUMMARY=' + JSON.stringify({
            deathSetupStages: {
                samples: deaths.length,
                medianTotalDeathSetupMs: median(runs.map(run => run.setup.deathSetupMs)),
                medianHitBurstCallMs: deathMetric(event => event.hitBurstCallMs),
                medianHitBurstParticleGenerationMs: nestedMetric('hitBurst', 'particleGenerationMs'),
                medianHitBurstPrecomputeMs: nestedMetric('hitBurst', 'precomputeMs'),
                medianHitBurstArrayBuildMs: nestedMetric('hitBurst', 'particleArrayBuildMs'),
                medianHitBurstObjectCreationMs: nestedMetric('hitBurst', 'dropObjectCreationMs'),
                medianDeathBurstCallMs: deathMetric(event => event.deathBurstCallMs),
                medianDeathBurstParticleGenerationMs: nestedMetric('deathBurst', 'particleGenerationMs'),
                medianDeathBurstPrecomputeMs: nestedMetric('deathBurst', 'precomputeMs'),
                medianDeathBurstArrayBuildMs: nestedMetric('deathBurst', 'particleArrayBuildMs'),
                maxDeathBurstArrayBuildMs: Math.max(...deaths.map(event =>
                    Number(event.deathBurst?.particleArrayBuildMs ?? 0))),
                medianDeathBurstObjectCreationMs: nestedMetric('deathBurst', 'dropObjectCreationMs'),
                medianDeathMarkCallMs: deathMetric(event => event.deathMarkCallMs),
                medianBlobShapeCreationMs: puddleMetric('blobCreationMs'),
                medianMaxSingleBlobCreateMs: puddleMetric('maxBlobShapeCallMs'),
                medianMergeSearchMs: puddleMetric('mergeSearchMs'),
                medianOldSurfaceDisposalMs: puddleMetric('disposeOldSurfacesMs'),
                medianBoundsCalculationMs: puddleMetric('boundsMs'),
                medianCanvasAllocationMs: puddleMetric('canvasAllocationMs'),
                medianMaskRasterMs: puddleMetric('maskRasterMs'),
                medianGradientColorMs: puddleMetric('gradientColorMs'),
                medianReflectionStreaksMs: puddleMetric('reflectionStreaksMs'),
                medianCanvasTextureObjectMs: puddleMetric('canvasTextureObjectMs'),
                medianCanvasTextureBuildMs: puddleMetric('canvasTextureBuildMs'),
                medianGeometryCreateMs: puddleMetric('geometryCreateMs'),
                medianGeometryRotateMs: puddleMetric('geometryRotateMs'),
                medianMaterialCreateMs: puddleMetric('materialCreateMs'),
                medianReflectionMaterialApplyMs: puddleMetric('reflectionMaterialApplyMs'),
                medianMeshCreateMs: puddleMetric('meshCreateMs'),
                medianSurfaceSetupMs: puddleMetric('surfaceSetupMs'),
                medianSceneAttachMs: puddleMetric('sceneAttachMs'),
                medianTotalPuddleMs: puddleMetric('totalPuddleMs'),
                maxDeathSetupMs: Math.max(...runs.map(run => run.setup.deathSetupMs))
            },
            monsterCount,
            trials: runs.length,
            medianSettledMs: median(runs.map(run => run.result.settledMs)),
            medianLastPuddleBuildMs: median(runs.map(run => run.result.lastPuddleBuildMs)),
            medianSimulatedLastPuddleBuildMs: median(runs.map(run => run.result.lastPuddleBuildSimulationMs)),
            medianSimulatedSettledMs: median(runs.map(run => run.result.simulatedSettledMs)),
            medianP95FrameIntervalMs: median(runs.map(run => run.result.p95FrameIntervalMs)),
            medianMaxFrameIntervalMs: median(runs.map(run => run.result.maxFrameIntervalMs)),
            medianFramesOver25Ms: median(runs.map(run => run.result.framesOver25Ms)),
            medianMaxUpdateCpuMs: median(runs.map(run => run.result.maxUpdateCpuMs)),
            medianMaxUnaccountedMs: median(runs.map(run => run.result.maxUnaccountedMs))
        }) + '\n');
    }
} catch (error) {
    process.stderr.write((error?.stack || String(error)) + '\n');
    process.exitCode = 1;
} finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
}
