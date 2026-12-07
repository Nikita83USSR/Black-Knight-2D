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
                    assert.equal(death.puddle.createdCircleCount, 5);
                    assert.equal(death.puddle.sharedGeometryCreatedOnce, true);
                    assert.equal(death.puddle.sharedMaterialCreatedOnce, true);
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
                        'circleLayoutBuildMs',
                        'circleBufferWriteMs',
                        'totalPuddleMs'
                    ]) {
                        assert.ok(Number.isFinite(death.puddle[field]),
                            'missing circle puddle substage: ' + field);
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

    // Unlike the lifecycle timings above, this pass keeps the real WebGL
    // renderer enabled so the shared puddle material and its injected shader compile.
    {
        const context = await browser.newContext({
            viewport: { width: 1365, height: 768 },
            deviceScaleFactor: 1
        });
        const page = await context.newPage();
        const pageErrors = [];
        const shaderErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        page.on('console', message => {
            if (message.type() !== 'error') return;
            const messageText = message.text();
            if (/shader error|webglprogram|webgl error|bloodpuddle|gl_invalid_(operation|value)/i.test(messageText)) {
                shaderErrors.push(messageText);
            }
        });

        try {
            await page.goto(origin + '/?bloodPerf=1&bloodTest=1&bloodTestRender=1', {
                waitUntil: 'load',
                timeout: 90000
            });
            await page.waitForFunction(
                () => window.__BlackKnightBloodTest?.isReady() === true,
                null,
                { timeout: 90000 }
            );
            // Dismiss the intro through a real key event so the first N is not consumed by it.
            await page.keyboard.press('n');
            await page.evaluate(() => window.__BlackKnightBloodTest.startGame());
            await page.waitForFunction(
                () => document.querySelector('#hud')?.classList.contains('hidden') === false
            );
            await page.waitForTimeout(500);

            // Compare both floor materials live in the real WebGL scene.
            await page.keyboard.press('n');
            await page.waitForFunction(
                () => document.getElementById('floor-mode-indicator')?.textContent ===
                    'СТАРЫЕ ПОВЕРХНОСТИ · РЕЛЬЕФ ВЫКЛ'
            );
            await page.keyboard.press('n');
            await page.waitForFunction(
                () => document.getElementById('floor-mode-indicator')?.textContent ===
                    'РЕЛЬЕФ СТЕН И ПОЛА · ВКЛ'
            );

            // Compare wetness and roughness independently from the normal-map toggle.
            await page.keyboard.press('m');
            await page.waitForFunction(
                () => document.getElementById('floor-mode-indicator')?.textContent ===
                    'ROUGHNESS / WETNESS · ВЫКЛ'
            );
            await page.keyboard.press('m');
            await page.waitForFunction(
                () => document.getElementById('floor-mode-indicator')?.textContent ===
                    'ROUGHNESS / WETNESS · ВКЛ'
            );

            // Four invisible ceiling emitters affect only the wet-floor overlay.
            // Moving the camera target must move all four virtual sources as well.
            const reflectionAssets = await page.evaluate(
                () => window.__BlackKnightBloodTest.getAssetStatus()
            );
            assert.equal(reflectionAssets.waterReflectionSourceCount, 4);
            assert.equal(reflectionAssets.waterReflectionOverlayVisible, true);
            assert.ok(reflectionAssets.torchFixtureCount > 0,
                'the dungeon must have visible wall torch fixtures');
            assert.ok(reflectionAssets.torchReflectionCount > 0,
                'wall torch sprites must be registered in the shared reflection system');
            const reflectionBefore = await page.evaluate(
                () => window.__BlackKnightBloodTest.getWaterReflectionProbe()
            );
            assert.equal(reflectionBefore.sourceCount, 4);
            assert.ok(reflectionBefore.reflectedObjectCount >= 2,
                'player and monster billboards must be registered for wet-floor reflections');
            assert.ok(reflectionBefore.objectCapture?.coveredPixels > 0,
                'the reflection render target must contain actual object silhouette pixels');
            assert.ok(reflectionBefore.objectCapture?.coloredPixels > 0,
                'the reflection render target must contain colored sprite pixels');
            assert.ok(reflectionBefore.objectCapture.coverage < 0.7,
                'transparent areas must remain transparent instead of filling the reflection texture');
            assert.ok(reflectionBefore.reflectedObjectCountsByKind?.torch > 0,
                'torches must have their own diagnostic category');
            const torchCapture = await page.evaluate(
                () => window.__BlackKnightBloodTest.inspectWaterReflectionCategory('torch')
            );
            assert.ok(torchCapture?.coveredPixels > 0,
                'the isolated torch reflection capture must contain visible sprite pixels');
            assert.ok(torchCapture?.coloredPixels > 0,
                'torch reflection pixels must retain their flame colors');
            assert.ok(reflectionBefore.sources.every(source => source[1] > 0),
                'all virtual reflection emitters must sit above the floor');
            await page.evaluate(
                () => window.__BlackKnightBloodTest.moveCameraForWaterReflectionTest(96, 80)
            );
            const reflectionAfter = await page.evaluate(
                () => window.__BlackKnightBloodTest.getWaterReflectionProbe()
            );
            assert.notDeepEqual(reflectionAfter.cameraCenter, reflectionBefore.cameraCenter,
                'the camera target must move in the reflection test');
            assert.notDeepEqual(reflectionAfter.sources, reflectionBefore.sources,
                'virtual ceiling sources must follow camera movement');

            await page.keyboard.press('F3');
            await page.waitForFunction(
                () => !document.getElementById('debug-panel')?.classList.contains('hidden')
            );
            await page.click('#debug-water-reflections');
            await page.waitForFunction(
                () => document.getElementById('debug-water-reflections')?.getAttribute('aria-pressed') === 'false'
            );
            await page.waitForTimeout(100);
            await page.click('#debug-water-reflections');
            await page.waitForFunction(
                () => document.getElementById('debug-water-reflections')?.getAttribute('aria-pressed') === 'true'
            );
            await page.waitForTimeout(300);
            await page.keyboard.press('F3');

            const setup = await page.evaluate(
                () => window.__BlackKnightBloodTest.startScenario(1)
            );
            assert.equal(setup.expectedDropCount, 13);
            assert.equal(setup.deathEvents.length, 1);
            assert.equal(setup.deathEvents[0].puddle.createdCircleCount, 5);

            await page.waitForFunction(
                () => window.__BlackKnightBloodTest.getResult() !== null,
                null,
                { timeout: 12000 }
            );
            const result = await page.evaluate(
                () => window.__BlackKnightBloodTest.getResult()
            );
            assert.equal(result.renderSkipped, false,
                'WebGL shader smoke must render the real scene');
            assert.equal(result.dropsCreated, 13);
            assert.equal(result.impacts + result.expired, 13);
            assert.equal(result.finalDrops, 0);
            assert.equal(result.finalStains, 18,
                'one death mark and thirteen landed drops must become eighteen circle puddles');
            assert.deepEqual(pageErrors, [], 'WebGL smoke page must not throw JavaScript errors');
            assert.deepEqual(shaderErrors, [], 'shared blood puddle shader must compile without WebGL errors');
            process.stdout.write('BLOOD_RENDER_SMOKE=' +
                JSON.stringify({ setup, result, shaderErrors }) + '\n');
        } finally {
            await context.close();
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
                medianCircleLayoutBuildMs: puddleMetric('circleLayoutBuildMs'),
                medianCircleBufferWriteMs: puddleMetric('circleBufferWriteMs'),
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
