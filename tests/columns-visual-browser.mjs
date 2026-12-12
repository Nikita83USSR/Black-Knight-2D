import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4173;
const origin = `http://127.0.0.1:${port}`;
const outputDirectory = 'artifacts/upper-wall-pilasters';
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    stdio: 'ignore'
});
let browser;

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

try {
    await mkdir(outputDirectory, { recursive: true });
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

    for (const seed of [1, 42]) {
        const context = await browser.newContext({
            viewport: { width: 1365, height: 768 },
            deviceScaleFactor: 1
        });
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));

        try {
            await page.goto(
                origin + '/?seed=' + seed + '&bloodPerf=1&bloodTest=1&bloodTestRender=1',
                { waitUntil: 'load', timeout: 90000 }
            );
            await page.waitForFunction(
                () => window.__BlackKnightBloodTest?.isReady() === true,
                null,
                { timeout: 90000 }
            );
            await page.evaluate(() => window.__BlackKnightBloodTest.startGame());
            await page.waitForFunction(
                () => document.querySelector('#hud')?.classList.contains('hidden') === false,
                null,
                { timeout: 10000 }
            );
            await page.waitForTimeout(1200);

            const initial = await page.evaluate(
                () => window.__BlackKnightBloodTest.getColumnDiagnostics()
            );
            process.stdout.write('COLUMN_DIAGNOSTICS=' + JSON.stringify(initial) + '\n');
            assert.ok(initial.plan.placedColumns > 0,
                'planner must produce columns for seed ' + seed);
            assert.ok(initial.scenePilasterCount > 0,
                'planned pilasters must become real scene meshes for seed ' + seed);
            assert.equal(initial.scenePilasterCount, initial.plan.placedColumns,
                'every planned pilaster must create one visible 3D mesh for seed ' + seed);
            assert.ok(initial.upperWallReliefShadowCount > 0,
                'windows, doorways and arches must register wall-relief shadow casters for seed ' + seed);
            assert.ok(initial.upperWallReliefShadowShapeCount >= initial.upperWallReliefShadowCount,
                'each wall-relief caster must expose at least one real contour for seed ' + seed);

            const focused = await page.evaluate(
                () => window.__BlackKnightBloodTest.focusColumn(0)
            );
            assert.ok(focused, 'a planned pilaster must be focusable');
            await page.waitForTimeout(500);

            const focusedDiagnostics = await page.evaluate(
                () => window.__BlackKnightBloodTest.getColumnDiagnostics()
            );
            const target = focusedDiagnostics.meshes.find(mesh => mesh.name.includes(focused));
            process.stdout.write('COLUMN_FOCUSED=' + JSON.stringify({
                seed, plan: focusedDiagnostics.plan, scenePilasterCount: focusedDiagnostics.scenePilasterCount, target
            }) + '\\n');
            assert.ok(target, 'focused pilaster mesh must remain in the scene');
            assert.equal(target.visible, true);
            assert.ok(target.boundsSize.every(value => value > 0),
                'pilaster mesh must have non-zero 3D bounds');
            assert.equal(target.partCount, 1,
                'each pilaster must be one continuous wall-mounted relief mesh');
            assert.ok(target.boundsSize[1] >= 8 && target.boundsSize[1] <= 16,
                'pilaster relief must remain shallow against the wall plane');
            assert.ok(target.boundsSize[2] >= 48 && target.boundsSize[2] > target.boundsSize[0] * 2.5,
                'pilaster shaft must run along the wall depth from plinth to plinth');
            assert.ok(target.inViewport || target.intersectsFrustum,
                'focused pilaster must be inside the camera view');
            await page.screenshot({
                path: outputDirectory + '/columns-seed-' + seed + '.png',
                animations: 'disabled'
            });
            assert.deepEqual(pageErrors, [],
                'browser page must not throw JavaScript errors for seed ' + seed);
        } finally {
            await context.close();
        }
    }
} catch (error) {
    process.stderr.write((error?.stack || String(error)) + '\n');
    process.exitCode = 1;
} finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
}
