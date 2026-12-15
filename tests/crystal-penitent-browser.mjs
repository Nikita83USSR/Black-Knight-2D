import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4175;
const origin = 'http://127.0.0.1:' + port;
const outputDirectory = 'artifacts/crystal-penitent';
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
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
            '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle',
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
            '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
            '--disable-backgrounding-occluded-windows'
        ]
    });
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const pageErrors = [];
    const consoleMessages = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error' || message.type() === 'warning') {
            consoleMessages.push(message.type() + ': ' + message.text());
        }
    });

    try {

        // Run the portal-room ambush in an isolated page so it cannot alter
        // the health/timing assertions in the main boss combat scenario.
        const addPage = await context.newPage();
        const addPageErrors = [];
        addPage.on('pageerror', error => addPageErrors.push(error.message));
        await addPage.goto(origin + '/?seed=42817&nextLevel=1&bossTest=1', {
            waitUntil: 'load', timeout: 90000
        });
        await addPage.waitForFunction(() => window.__BlackKnightBossTest?.isReady() === true,
            null, { timeout: 90000 });
        await addPage.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.startGame();
            test.setPlayerDistance(96, 'south');
            test.resetBossToIdle();
        });
        await addPage.waitForFunction(() => {
            const state = window.__BlackKnightBossTest.getState();
            return state.bossReinforcementsSpawned && state.reinforcementCount === 3;
        }, null, { polling: 50, timeout: 12000 });
        const ambush = await addPage.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.deepEqual(ambush.reinforcements.map(enemy => enemy.presetId).sort(),
            ['ashenWarden', 'ashenWarden', 'floating-ghost'].sort());
        assert.ok(ambush.reinforcements.every(enemy =>
            enemy.provoked === true && enemy.targetMemoryRemainingMs > 0
        ), 'all three portal reinforcements must aggro the player immediately');
        await addPage.screenshot({
            path: outputDirectory + '/00-portal-room-ambush.png',
            animations: 'disabled'
        });
        assert.deepEqual(addPageErrors, [], 'portal ambush must not throw JavaScript errors');
        await addPage.close();

        await page.goto(origin + '/?seed=42817&nextLevel=1&bossTest=1', { waitUntil: 'load', timeout: 90000 });
        await page.waitForFunction(() => window.__BlackKnightBossTest?.isReady() === true, null, { timeout: 90000 });
        await page.bringToFront();
        await page.evaluate(() => window.focus());
        await page.evaluate(() => window.__BlackKnightBossTest.startGame());
        const initial = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(initial.hp, 300);
        assert.equal(initial.portalSealed, true);

        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.resetCooldowns({ combo: 30000, slam: 0 });
            test.setPlayerDistance(82, 'south');
        });
        try {
            await page.waitForFunction(
                () => window.__BlackKnightBossTest.getState().effects.tellVisible,
                null,
                { polling: 50, timeout: 12000 }
            );
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('Ground Slam telegraph did not appear: ' + JSON.stringify(diagnostics) +
                '; pageErrors=' + JSON.stringify(pageErrors) + '\\n' + error.message);
        }
        const tellState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(tellState.state, 'slam', 'warning ring must be tied to the real boss Slam state');
        await page.waitForTimeout(320);
        await page.screenshot({ path: outputDirectory + '/01-smash-warning.png', animations: 'disabled' });

        try {
            await page.waitForFunction(() => {
                const state = window.__BlackKnightBossTest.getState();
                return state.effects.waveActive && state.effects.fragmentCount > 0;
            }, null, { polling: 50, timeout: 7000 });
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('Ground Slam wave did not activate after warning. state=' +
                JSON.stringify(diagnostics) + '; pageErrors=' + JSON.stringify(pageErrors) +
                '; consoleMessages=' + JSON.stringify(consoleMessages) +
                '\\n' + error.message);
        }
        // Wait for the stable hit latch instead of a short-lived per-frame radius sample.
        // This proves the wave front travelled across the player AABB and applied damage.
        await page.waitForFunction(() => {
            const state = window.__BlackKnightBossTest.getState();
            return state.bossSlamHitPlayer === true;
        }, null, { polling: 50, timeout: 5000 });
        const collisionAfter = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.ok(collisionAfter.effects.shardTextureCount > 0,
            'cyan shard textures must be extracted from the original atlas');
        assert.ok(collisionAfter.playerHp < 100,
            'the expanding wave must damage the player once');
        assert.equal(collisionAfter.playerHp, 95,
            'one ground-slam wave must deal exactly 5 HP once');
        assert.equal(collisionAfter.bossSlamHitPlayer, true,
            'the radial front must latch the AABB intersection');
        await page.screenshot({ path: outputDirectory + '/02-expanding-crystal-wave.png', animations: 'disabled' });

        // Keep the recovery phase observable; do not let the 9-second cooldown
        // schedule a second slam while this test is waiting for the first one to end.
        await page.evaluate(() => window.__BlackKnightBossTest.resetCooldowns({
            combo: 30000,
            slam: 30000
        }));
        try {
            await page.waitForFunction(() => window.__BlackKnightBossTest.getState().state !== 'slam', null, { timeout: 7000 });
        } catch (error) {
            const state = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('Ground Slam did not recover: ' + JSON.stringify(state) + '\\n' + error.message);
        }
        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.resetCooldowns({ combo: 0, slam: 30000 });
            test.setPlayerDistance(42, 'south');
        });
        // Let the live AI select its combo, then place the real atlas playback
        // on each authored contact frame. This avoids headless RAF throttling
        // while still testing the real hitbox, collision and damage integration.
        try {
            await page.waitForFunction(
                () => window.__BlackKnightBossTest.getState().state === 'combo',
                null,
                { polling: 50, timeout: 20000 }
            );
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('Live AI did not choose its combo: ' + JSON.stringify(diagnostics) +
                '\\n' + error.message);
        }
        await page.evaluate(() => window.__BlackKnightBossTest.forceComboFrame(4));
        try {
            await page.waitForFunction(
                () => window.__BlackKnightBossTest.getState().playerHp <= 92,
                null,
                { polling: 50, timeout: 8000 }
            );
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('First combo contact did not damage player: ' + JSON.stringify(diagnostics) +
                '\\n' + error.message);
        }
        await page.evaluate(() => window.__BlackKnightBossTest.forceComboFrame(10));
        try {
            await page.waitForFunction(
                () => window.__BlackKnightBossTest.getState().playerHp <= 89,
                null,
                { polling: 50, timeout: 8000 }
            );
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            throw new Error('Second combo contact did not damage player: ' + JSON.stringify(diagnostics) +
                '\\n' + error.message);
        }
        const comboState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(comboState.playerHp, 89, 'the first and second punches must each apply 3 damage');
        assert.equal(comboState.animation, 'combo', 'the atlas combo should still be playing after the second contact');
        await page.screenshot({ path: outputDirectory + '/03-two-hit-combo.png', animations: 'disabled' });


        const slideSetup = await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.resetCooldowns({ combo: 30000, slam: 30000, slide: 0 });
            return test.setPlayerDistance(220, 'south', 170, true);
        });
        assert.ok(slideSetup.distance >= 2.65 * 64,
            'slide fixture must place the player inside the authored medium-range band');
        await page.waitForFunction(
            () => window.__BlackKnightBossTest.getState().state === 'slide',
            null, { polling: 50, timeout: 12000 }
        );
        try {
            await page.waitForFunction(
                () => window.__BlackKnightBossTest.getState().slideHitPlayer === true,
                null, { polling: 50, timeout: 8000 }
            );
        } catch (error) {
            const diagnostics = await page.evaluate(() => window.__BlackKnightBossTest.getState());
            const visibility = await page.evaluate(() => document.visibilityState);
            throw new Error('Crystal slide lane did not intersect the player. setup=' +
                JSON.stringify(slideSetup) + '; state=' + JSON.stringify(diagnostics) +
                '; visibility=' + visibility + '; hasFocus=' +
                await page.evaluate(() => document.hasFocus()) +
                '; pageErrors=' + JSON.stringify(pageErrors) +
                '; consoleMessages=' + JSON.stringify(consoleMessages) +
                '\\n' + error.message);
        }
        const slideDamageState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(slideDamageState.playerHp, 85,
            'the full slide lane must apply its four damage once');
        const slideLaneState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(slideLaneState.slideHitPlayer, true,
            'the lunge must apply its one-time damage across the full travelled lane');
        assert.ok(slideLaneState.effects.slideActive,
            'the luminous cyan slide lane must remain visible during its finishing strike');
        await page.screenshot({
            path: outputDirectory + '/05-crystal-slide-lane.png',
            animations: 'disabled'
        });
        await page.waitForFunction(
            () => window.__BlackKnightBossTest.getState().playerHp <= 80,
            null, { polling: 50, timeout: 5000 }
        );
        const slideFinisherState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(slideFinisherState.slideFinisherHit, true,
            'the second hand strike must hit at the end of the slide');

        const threshold = await page.evaluate(() => window.__BlackKnightBossTest.damageBoss(200));
        assert.equal(threshold.hp, 100);
        await page.waitForFunction(() => window.__BlackKnightBossTest.getState().enraged === true, null, { timeout: 4000 });
        const hud = await page.evaluate(() => window.__BlackKnightBossTest.getHudState());
        assert.equal(hud.visible, true);
        assert.equal(hud.enraged, true);
        assert.match(hud.phase, /ЯРОСТЬ/);
        await page.screenshot({ path: outputDirectory + '/04-enrage-health-bar.png', animations: 'disabled' });

        const fatal = await page.evaluate(() => window.__BlackKnightBossTest.damageBoss(100));
        assert.equal(fatal.killed, true);
        assert.equal(fatal.portalSealed, false);
        await page.waitForFunction(() => {
            const state = window.__BlackKnightBossTest.getState();
            return state.dead === true && state.portalSealed === false;
        }, null, { timeout: 3000 });
        const finalState = await page.evaluate(() => ({
            state: window.__BlackKnightBossTest.getState(),
            hud: window.__BlackKnightBossTest.getHudState()
        }));
        assert.equal(finalState.state.hp, 0);
        assert.equal(finalState.state.portalSealed, false);
        assert.equal(finalState.hud.visible, false);
        assert.deepEqual(pageErrors, [], 'full boss battle must not throw JavaScript errors');
        process.stdout.write('CRYSTAL_PENITENT_BROWSER_PASS=' + JSON.stringify({
            initial, wave: collisionAfter.effects, playerHpAfterWave: collisionAfter.playerHp,
            enrageHud: hud, final: finalState
        }) + '\n');
    } finally {
        await context.close();
    }
} catch (error) {
    process.stderr.write((error?.stack || String(error)) + '\n');
    process.exitCode = 1;
} finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
}