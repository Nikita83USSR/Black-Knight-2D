const assert = require('node:assert/strict');
const { createController, DEFAULT_SETTINGS } = require('../input-controls.js');

function createElement(id) {
    const listeners = new Map();
    const classes = new Set();
    return {
        id,
        value: '',
        textContent: '',
        hidden: id === 'mobile-controls' || id === 'mobile-immersive-hint' || id === 'mobile-fullscreen-retry',
        dataset: {},
        style: {
            setProperty(name, value) { this[name] = value; }
        },
        attributes: {},
        classList: {
            add(name) { classes.add(name); },
            remove(name) { classes.delete(name); },
            contains(name) { return classes.has(name); }
        },
        addEventListener(type, listener) {
            const items = listeners.get(type) || [];
            items.push(listener);
            listeners.set(type, items);
        },
        dispatch(type, event = {}) {
            const payload = {
                pointerId: 1,
                clientX: 0,
                clientY: 0,
                detail: 1,
                preventDefault() { this.defaultPrevented = true; },
                stopPropagation() { this.propagationStopped = true; },
                ...event
            };
            for (const listener of listeners.get(type) || []) listener(payload);
            return payload;
        },
        setAttribute(name, value) { this.attributes[name] = value; },
        setPointerCapture(pointerId) { this.capturedPointerId = pointerId; },
        getBoundingClientRect() {
            return {
                left: 100,
                top: 200,
                width: Number.parseFloat(this.style.width) || 152,
                height: Number.parseFloat(this.style.height) || 152
            };
        }
    };
}

function createEnvironment(options = {}) {
    const ids = [
        'mobile-controls', 'movement-touch-zone', 'attack-touch-zone',
        'movement-joystick', 'joystick-knob',
        'mobile-attack-button', 'intro-prompt',
        'mobile-immersive-hint', 'mobile-immersive-message',
        'mobile-fullscreen-retry', 'mobile-immersive-dismiss',
        'stick-position-x', 'stick-position-y', 'stick-size', 'stick-opacity',
        'stick-position-x-value', 'stick-position-y-value', 'stick-size-value',
        'stick-opacity-value', 'reset-stick-settings'
    ];
    const elements = Object.fromEntries(ids.map(id => [id, createElement(id)]));
    const stored = new Map();
    const windowListeners = new Map();
    const documentListeners = new Map();
    let fullscreenCalls = 0;
    let fullscreenOptions = null;
    let orientationLocks = 0;

    const gamepad = {
        connected: true,
        axes: [0, 0],
        buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
    };
    const navigator = {
        maxTouchPoints: options.maxTouchPoints ?? 5,
        userAgent: options.userAgent ||
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: options.platform || '',
        getGamepads: () => [gamepad]
    };
    const window = {
        navigator,
        innerWidth: options.width ?? 390,
        innerHeight: options.height ?? 844,
        matchMedia(query) {
            return { matches: query === '(pointer: coarse)' && options.coarsePointer !== false };
        },
        localStorage: {
            getItem(key) { return stored.get(key) ?? null; },
            setItem(key, value) { stored.set(key, value); }
        },
        screen: options.orientationAvailable === false ? {} : {
            orientation: {
                lock(value) {
                    assert.equal(value, 'landscape');
                    orientationLocks++;
                    return options.orientationBehavior === 'reject'
                        ? Promise.reject(new Error('Orientation lock denied by browser'))
                        : Promise.resolve();
                }
            }
        },
        addEventListener(type, listener) {
            const items = windowListeners.get(type) || [];
            items.push(listener);
            windowListeners.set(type, items);
        }
    };
    const documentElement = {};
    if (options.fullscreenAvailable !== false) {
        documentElement.requestFullscreen = requestOptions => {
            fullscreenCalls++;
            fullscreenOptions = requestOptions;
            return options.fullscreenBehavior === 'reject'
                ? Promise.reject(new Error('Fullscreen denied by browser'))
                : Promise.resolve();
        };
    }
    const document = {
        hidden: false,
        fullscreenElement: null,
        documentElement,
        getElementById(id) { return elements[id] || null; },
        addEventListener(type, listener) {
            const items = documentListeners.get(type) || [];
            items.push(listener);
            documentListeners.set(type, items);
        },
        dispatch(type, event = {}) {
            const payload = {
                cancelable: true,
                preventDefault() { this.defaultPrevented = true; },
                stopPropagation() { this.propagationStopped = true; },
                ...event
            };
            for (const listener of documentListeners.get(type) || []) listener(payload);
            return payload;
        }
    };
    window.document = document;
    return {
        window,
        document,
        elements,
        gamepad,
        stored,
        getFullscreenCalls: () => fullscreenCalls,
        getFullscreenOptions: () => fullscreenOptions,
        getOrientationLocks: () => orientationLocks
    };
}

(async () => {
    // Production calls createController() without an explicit environment.
    // It must bind to globalThis instead of a factory-local variable.
    const defaultController = createController();
    assert.equal(typeof defaultController.update, 'function');
    assert.equal(defaultController.isTouchDevice, false);
    assert.equal(defaultController.isMobileDevice, false);
    assert.deepEqual(defaultController.update(16), { x: 0, y: 0 });
    assert.equal(defaultController.consumeAttackPress(), false);
    assert.equal(defaultController.requestImmersiveMode(), false);

    const env = createEnvironment();
    const controller = createController(env.window);

    assert.equal(controller.isTouchDevice, true);
    assert.equal(controller.isMobileDevice, true);
    assert.equal(env.elements['mobile-immersive-hint'].hidden, true);
    assert.equal(env.elements['mobile-controls'].hidden, true);
    assert.equal(env.elements['intro-prompt'].textContent, 'КОСНИТЕСЬ, ЧТОБЫ ПРОДОЛЖИТЬ');
    assert.deepEqual(controller.getSettings(), DEFAULT_SETTINGS);

    controller.setGameplayActive(true);
    assert.equal(env.elements['mobile-controls'].hidden, false);
    assert.equal(env.elements['mobile-controls'].attributes['aria-hidden'], 'false');

    const stick = env.elements['movement-joystick'];
    const movementZone = env.elements['movement-touch-zone'];
    const attackZone = env.elements['attack-touch-zone'];
    const stickDown = movementZone.dispatch('pointerdown', {
        pointerId: 11,
        clientX: 120,
        clientY: 280,
        isPrimary: false
    });
    assert.equal(stickDown.defaultPrevented, true);
    assert.equal(movementZone.capturedPointerId, 11);
    assert.equal(stick.classList.contains('is-active'), true);
    assert.equal(stick.style.left, '120px',
        'the stick base appears at the initial touch point on the left half');
    assert.equal(stick.style.top, '280px');

    // The base stays anchored to the first touch point; only the thumb moves.
    movementZone.dispatch('pointermove', {
        pointerId: 11,
        clientX: 170,
        clientY: 280
    });
    let movement = controller.update(16);
    assert.ok(movement.x > 0, 'dragging right from the touch origin moves right');
    assert.equal(stick.style.left, '120px',
        'moving the finger does not make the whole joystick jump');

    // A second finger can independently invoke a floating attack while moving.
    const attack = env.elements['mobile-attack-button'];
    attackZone.dispatch('pointerdown', {
        pointerId: 12,
        clientX: 310,
        clientY: 260
    });
    assert.equal(attackZone.capturedPointerId, 12);
    assert.equal(attack.classList.contains('is-floating'), true);
    assert.equal(attack.classList.contains('is-pressed'), true);
    assert.equal(attack.style.left, '310px',
        'the attack control appears at the actual right-side touch point');
    assert.equal(attack.style.top, '260px');
    assert.equal(controller.consumeAttackPress(), true);
    assert.equal(controller.consumeAttackPress(), false,
        'one press creates one attack event, not an auto-repeat');
    attackZone.dispatch('pointermove', {
        pointerId: 12,
        clientX: 330,
        clientY: 280
    });
    assert.equal(attack.style.left, '310px',
        'the attack control remains stable for the duration of the touch');
    attackZone.dispatch('pointerup', { pointerId: 12 });
    assert.equal(attack.classList.contains('is-floating'), false);
    assert.equal(attack.classList.contains('is-pressed'), false);
    assert.equal(attack.style.left, '', 'attack returns to its resting position');

    movementZone.dispatch('pointermove', {
        pointerId: 11,
        clientX: 70,
        clientY: 280
    });
    movement = controller.update(16);
    assert.ok(movement.x < 0, 'captured pointer movement updates the stick direction');

    movementZone.dispatch('pointerup', { pointerId: 11 });
    assert.equal(stick.classList.contains('is-active'), false);
    assert.equal(stick.style.left, '35px', 'the stick returns to its configured home position');
    assert.match(env.elements['joystick-knob'].style.transform, /translate\(-50%, -50%\)/);
    const beforeRelease = Math.abs(controller.update(16).x);
    const afterRelease = Math.abs(controller.update(100).x);
    assert.ok(afterRelease < beforeRelease,
        'movement eases back after the finger releases the joystick');

    // Slider changes update the live stick and persist on this device.
    const positionInput = env.elements['stick-position-x'];
    positionInput.value = '25';
    positionInput.dispatch('input');
    assert.equal(controller.getSettings().positionX, 25);
    assert.equal(env.elements['stick-position-x-value'].textContent, '25%');
    const opacityInput = env.elements['stick-opacity'];
    opacityInput.value = '82';
    opacityInput.dispatch('input');
    assert.equal(env.elements['mobile-controls'].style['--control-opacity'], '0.82',
        'the opacity slider affects both floating controls through one shared value');
    const storedSettings = JSON.parse(env.stored.get('black-knight.mobile-controls.v1'));
    assert.equal(storedSettings.positionX, 25);
    assert.equal(storedSettings.opacity, 82);

    env.elements['reset-stick-settings'].dispatch('click');
    assert.deepEqual(controller.getSettings(), DEFAULT_SETTINGS);

    // Standard gamepad movement and a single attack edge are polled by the live controller.
    env.gamepad.axes = [0.9, 0];
    env.gamepad.buttons[0] = { pressed: true, value: 1 };
    movement = controller.update(100);
    assert.ok(movement.x > 0.5);
    assert.equal(controller.consumeAttackPress(), true);
    controller.update(16);
    assert.equal(controller.consumeAttackPress(), false,
        'a held gamepad attack button does not repeat');
    env.gamepad.buttons[0] = { pressed: false, value: 0 };
    controller.update(16);
    env.gamepad.buttons[0] = { pressed: true, value: 1 };
    controller.update(16);
    assert.equal(controller.consumeAttackPress(), true,
        'a fresh gamepad press triggers a new attack');

    // Fullscreen is requested from the user-gesture flow and orientation locking is best effort.
    assert.equal(controller.requestImmersiveMode(), true);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(env.getFullscreenCalls(), 1);
    assert.deepEqual(env.getFullscreenOptions(), { navigationUI: 'hide' });
    assert.equal(env.getOrientationLocks(), 0, "fullscreen must not force landscape orientation");

    controller.setGameplayActive(false);
    assert.equal(env.elements['mobile-controls'].hidden, true);
    assert.equal(env.elements['mobile-controls'].attributes['aria-hidden'], 'true');

    // A browser rejection is reported to the player with a retry and dismiss action.
    const deniedEnv = createEnvironment({ fullscreenBehavior: 'reject' });
    const deniedController = createController(deniedEnv.window);
    assert.equal(deniedController.requestImmersiveMode(), true,
        'the browser request is attempted synchronously from the gesture');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(deniedEnv.elements['mobile-immersive-hint'].hidden, false);
    assert.match(deniedEnv.elements['mobile-immersive-message'].textContent, /не разрешил полный экран/);
    deniedEnv.elements['mobile-fullscreen-retry'].dispatch('click');
    assert.equal(deniedEnv.getFullscreenCalls(), 2, 'retry repeats the native fullscreen request');
    deniedEnv.elements['mobile-immersive-dismiss'].dispatch('click');
    assert.equal(deniedEnv.elements['mobile-immersive-hint'].hidden, true);

    // iPhone Safari has no document fullscreen API on a normal browser tab.
    const iosEnv = createEnvironment({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        fullscreenAvailable: false
    });
    const iosController = createController(iosEnv.window);
    assert.equal(iosController.isMobileDevice, true);
    assert.equal(iosController.requestImmersiveMode(), false);
    assert.equal(iosEnv.elements['mobile-immersive-hint'].hidden, false);
    assert.match(iosEnv.elements['mobile-immersive-message'].textContent, /На экран Домой/);
    assert.equal(iosEnv.elements['mobile-fullscreen-retry'].hidden, true);

    // Safari edge-swipe navigation and browser panning are blocked during gameplay.
    iosController.setGameplayActive(true);
    const edgeBackSwipe = iosEnv.document.dispatch('touchstart', {
        cancelable: true,
        changedTouches: [{ clientX: 4 }]
    });
    assert.equal(edgeBackSwipe.defaultPrevented, true,
        'an iOS history swipe started in the reserved edge strip must be cancelled');
    const ordinaryTouch = iosEnv.document.dispatch('touchstart', {
        cancelable: true,
        changedTouches: [{ clientX: 80 }]
    });
    assert.equal(ordinaryTouch.defaultPrevented, undefined,
        'ordinary in-game touch starts must not be cancelled');
    const movementTouchMove = iosEnv.elements['mobile-controls'].dispatch('touchmove', {
        cancelable: true,
        target: iosEnv.elements['movement-touch-zone']
    });
    assert.equal(movementTouchMove.defaultPrevented, true,
        'Safari must not take over joystick drags as page panning');

    // iOS Safari double-tap zoom is suppressed only during gameplay.
    const iosControls = iosEnv.elements['mobile-controls'];
    const firstIosTap = iosControls.dispatch('touchend', {
        cancelable: true,
        timeStamp: 1000
    });
    assert.equal(firstIosTap.defaultPrevented, undefined,
        'the first gameplay tap remains untouched');
    const secondIosTap = iosControls.dispatch('touchend', {
        cancelable: true,
        timeStamp: 1200
    });
    assert.equal(secondIosTap.defaultPrevented, true,
        'a rapid second tap is cancelled to prevent Safari page zoom');
    const laterIosTap = iosControls.dispatch('touchend', {
        cancelable: true,
        timeStamp: 1600
    });
    assert.equal(laterIosTap.defaultPrevented, undefined,
        'ordinary taps after the double-tap window remain untouched');
    iosEnv.elements['attack-touch-zone'].dispatch('pointerdown', {
        pointerId: 77,
        clientX: 320,
        clientY: 260
    });
    assert.equal(iosController.consumeAttackPress(), true,
        'iOS attack is still queued on pointerdown');
    iosController.setGameplayActive(false);

    // Portrait and landscape remain available even if the browser rejects orientation locking.
    const orientationDeniedEnv = createEnvironment({ orientationBehavior: 'reject' });
    const orientationDeniedController = createController(orientationDeniedEnv.window);
    assert.equal(orientationDeniedController.requestImmersiveMode(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(orientationDeniedEnv.elements['mobile-immersive-hint'].hidden, true,
        'orientation-lock rejection must not show a warning or require rotation');
    assert.equal(orientationDeniedEnv.getOrientationLocks(), 0,
        'the game must never request a forced landscape lock');

    // Fullscreen works even when the Screen Orientation API is unavailable.
    const noOrientationApiEnv = createEnvironment({ orientationAvailable: false });
    const noOrientationApiController = createController(noOrientationApiEnv.window);
    assert.equal(noOrientationApiController.requestImmersiveMode(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(noOrientationApiEnv.elements['mobile-immersive-hint'].hidden, true);
    assert.equal(noOrientationApiEnv.getOrientationLocks(), 0);

    // A Windows touchscreen desktop is touch-capable, but must not expose the
    // mobile stick/attack overlay or the mobile-only settings on the PC.
    const touchDesktopEnv = createEnvironment({
        width: 1440,
        height: 900,
        maxTouchPoints: 10,
        coarsePointer: true,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0 Safari/537.36'
    });
    const touchDesktopController = createController(touchDesktopEnv.window);
    assert.equal(touchDesktopController.isTouchDevice, true);
    assert.equal(touchDesktopController.isMobileDevice, false,
        'touchscreen capability alone must not classify a Windows desktop as mobile');
    touchDesktopController.setGameplayActive(true);
    assert.equal(touchDesktopEnv.elements['mobile-controls'].hidden, true,
        'mobile controls stay hidden on a touch-capable Windows desktop');
    assert.equal(touchDesktopController.requestImmersiveMode(), false);

    // Desktop remains untouched even when this module is used on the same page.
    const desktopEnv = createEnvironment({
        width: 1440,
        height: 900,
        maxTouchPoints: 0,
        coarsePointer: false,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0 Safari/537.36'
    });
    const desktopController = createController(desktopEnv.window);
    assert.equal(desktopController.isMobileDevice, false);
    assert.equal(desktopController.requestImmersiveMode(), false);
    assert.equal(desktopEnv.getFullscreenCalls(), 0);
    assert.equal(desktopEnv.elements['mobile-immersive-hint'].hidden, true);

    console.log('PASS: touch controls, saved options, gamepad, mobile-only fullscreen, denial fallback and desktop isolation.');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
