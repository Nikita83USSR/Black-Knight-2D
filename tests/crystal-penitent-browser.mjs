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
            test.advanceSimulation(1, 100);
        });
        const ambushReady = await addPage.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(ambushReady.bossReinforcementsSpawned, true);
        assert.equal(ambushReady.reinforcementCount, 3);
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
            test.advanceSimulation(4, 100);
        });
        const tellState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(tellState.effects.tellVisible, true,
            'deterministic updates must enter the real Ground Slam warning state');
        assert.equal(tellState.state, 'slam', 'warning ring must be tied to the real boss Slam state');
        await page.screenshot({ path: outputDirectory + '/01-smash-warning.png', animations: 'disabled' });
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(7, 100));
        const slamProgress = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(slamProgress.effects.waveActive, true,
            'Ground Slam should create its expanding wave at the authored impact frame');
        assert.equal(slamProgress.bossSlamHitPlayer, true,
            'the shockwave should cross the player body hitbox in the real update path');
        // The sweep is advanced in seven 100 ms update ticks, not by a wall-clock wait,
        // so software WebGL frame throttling cannot create a false-negative browser test.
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
        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.resetCooldowns({ combo: 30000, slam: 30000 });
            test.advanceSimulation(10, 100);
        });
        const slamRecovery = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.notEqual(slamRecovery.state, 'slam', 'Ground Slam must recover after its animation duration');
        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.resetCooldowns({ combo: 0, slam: 30000 });
            test.setPlayerDistance(42, 'south');
            test.advanceSimulation(1, 100);
        });
        const comboStart = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(comboStart.state, 'combo', 'live AI should choose its combo at close range');
        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.forceComboFrame(4);
            test.advanceSimulation(1, 100);
        });
        assert.equal((await page.evaluate(() => window.__BlackKnightBossTest.getState())).playerHp, 92,
            'first authored combo contact must apply exactly 3 damage');
        await page.evaluate(() => {
            const test = window.__BlackKnightBossTest;
            test.forceComboFrame(10);
            test.advanceSimulation(1, 100);
        });
        assert.equal((await page.evaluate(() => window.__BlackKnightBossTest.getState())).playerHp, 89,
            'second authored combo contact must apply exactly 3 damage');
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
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(1, 100));
        assert.equal((await page.evaluate(() => window.__BlackKnightBossTest.getState())).slidePhase,
            'windup', 'Slide should begin with its warning tell');
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(4, 100));
        assert.equal((await page.evaluate(() => window.__BlackKnightBossTest.getState())).slidePhase,
            'travel', 'Slide should transition from warning to straight-line travel');
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(5, 100));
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
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(2, 100));
        const slideFinisherState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(slideFinisherState.slideFinisherHit, true,
            'the second hand strike must hit at the end of the slide');
        assert.equal(slideFinisherState.playerHp, 80,
            'the slide lane and finishing hand strike must apply 4 + 5 damage exactly once');

        const threshold = await page.evaluate(() => window.__BlackKnightBossTest.damageBoss(200));
        assert.equal(threshold.hp, 100);
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(1, 100));
        assert.equal((await page.evaluate(() => window.__BlackKnightBossTest.getState())).enraged, true,
            'boss should enter Enrage when the live update observes the 35% threshold');
        const hud = await page.evaluate(() => window.__BlackKnightBossTest.getHudState());
        assert.equal(hud.visible, true);
        assert.equal(hud.enraged, true);
        assert.match(hud.phase, /ЯРОСТЬ/);
        await page.screenshot({ path: outputDirectory + '/04-enrage-health-bar.png', animations: 'disabled' });

        const fatal = await page.evaluate(() => window.__BlackKnightBossTest.damageBoss(100));
        assert.equal(fatal.killed, true);
        assert.equal(fatal.portalSealed, false);
        await page.evaluate(() => window.__BlackKnightBossTest.advanceSimulation(1, 100));
        const deathState = await page.evaluate(() => window.__BlackKnightBossTest.getState());
        assert.equal(deathState.dead, true);
        assert.equal(deathState.portalSealed, false);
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