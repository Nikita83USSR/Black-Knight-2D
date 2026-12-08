(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightInputControls = api;
})(globalThis, function () {
    'use strict';

    const STORAGE_KEY = 'black-knight.mobile-controls.v1';
    const DEFAULT_SETTINGS = Object.freeze({
        positionX: 9,
        positionY: 7,
        size: 152,
        opacity: 68
    });

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function finiteNumber(value, fallback = 0) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function sanitizeSettings(value) {
        const source = value && typeof value === 'object' ? value : {};
        return {
            positionX: Math.round(clamp(finiteNumber(source.positionX, DEFAULT_SETTINGS.positionX), 4, 42)),
            positionY: Math.round(clamp(finiteNumber(source.positionY, DEFAULT_SETTINGS.positionY), 3, 24)),
            size: Math.round(clamp(finiteNumber(source.size, DEFAULT_SETTINGS.size), 120, 188)),
            opacity: Math.round(clamp(finiteNumber(source.opacity, DEFAULT_SETTINGS.opacity), 35, 85))
        };
    }

    // Convert a raw circular stick vector into a stable, normalized movement vector.
    // The dead zone removes hardware drift; the response curve keeps small movements controllable.
    function normalizeMovement(x, y, deadZone = 0.12) {
        const dx = clamp(finiteNumber(x), -1, 1);
        const dy = clamp(finiteNumber(y), -1, 1);
        const magnitude = Math.hypot(dx, dy);
        const zone = clamp(finiteNumber(deadZone, 0.12), 0, 0.8);
        if (magnitude <= zone || magnitude === 0) return { x: 0, y: 0 };

        const normalizedMagnitude = clamp((Math.min(magnitude, 1) - zone) / (1 - zone), 0, 1);
        const response = normalizedMagnitude * (0.62 + normalizedMagnitude * 0.38);
        return {
            x: (dx / magnitude) * response,
            y: (dy / magnitude) * response
        };
    }

    function smoothVector(current, target, deltaMs, responseMs = 68) {
        const elapsed = clamp(finiteNumber(deltaMs), 0, 100);
        const response = Math.max(1, finiteNumber(responseMs, 68));
        const alpha = 1 - Math.exp(-elapsed / response);
        let x = finiteNumber(current && current.x) +
            (finiteNumber(target && target.x) - finiteNumber(current && current.x)) * alpha;
        let y = finiteNumber(current && current.y) +
            (finiteNumber(target && target.y) - finiteNumber(current && current.y)) * alpha;
        const magnitude = Math.hypot(x, y);
        if (magnitude > 1) {
            x /= magnitude;
            y /= magnitude;
        }
        if (Math.abs(x) < 0.002) x = 0;
        if (Math.abs(y) < 0.002) y = 0;
        return { x, y };
    }

    function isButtonPressed(button) {
        if (!button) return false;
        return button.pressed === true || finiteNumber(button.value) > 0.5;
    }

    // Standard gamepad layout: left stick / D-pad move, button 0 (A / Cross) attacks.
    function readGamepadState(gamepads, previousAttackDown = false) {
        let pad = null;
        try {
            pad = Array.from(gamepads || []).find(candidate =>
                candidate && candidate.connected !== false
            ) || null;
        } catch {
            pad = null;
        }

        if (!pad) {
            return {
                connected: false,
                movement: { x: 0, y: 0 },
                attackDown: false,
                attackPressed: false
            };
        }

        let x = finiteNumber(pad.axes && pad.axes[0]);
        let y = finiteNumber(pad.axes && pad.axes[1]);
        const buttons = pad.buttons || [];
        const dpadX = (isButtonPressed(buttons[15]) ? 1 : 0) -
            (isButtonPressed(buttons[14]) ? 1 : 0);
        const dpadY = (isButtonPressed(buttons[13]) ? 1 : 0) -
            (isButtonPressed(buttons[12]) ? 1 : 0);

        if (Math.hypot(x, y) < 0.08) {
            x = dpadX;
            y = dpadY;
        } else {
            x = clamp(x + dpadX, -1, 1);
            y = clamp(y + dpadY, -1, 1);
        }

        const attackDown = isButtonPressed(buttons[0]);
        return {
            connected: true,
            movement: normalizeMovement(x, y, 0.18),
            attackDown,
            attackPressed: attackDown && !previousAttackDown
        };
    }

    function createController(environment) {
        const env = environment || globalThis;
        const doc = env.document || null;
        const win = env.window || env;
        const nav = env.navigator || (win && win.navigator) || {};
        const getElement = id => doc && doc.getElementById ? doc.getElementById(id) : null;

        const mobileControls = getElement('mobile-controls');
        const movementZone = getElement('movement-touch-zone');
        const attackZone = getElement('attack-touch-zone');
        const joystick = getElement('movement-joystick');
        const knob = getElement('joystick-knob');
        const attackButton = getElement('mobile-attack-button');
        const immersiveHint = getElement('mobile-immersive-hint');
        const immersiveMessage = getElement('mobile-immersive-message');
        const fullscreenRetryButton = getElement('mobile-fullscreen-retry');
        const immersiveDismissButton = getElement('mobile-immersive-dismiss');
        const introPrompt = getElement('intro-prompt');
        const settingsInputs = {
            positionX: getElement('stick-position-x'),
            positionY: getElement('stick-position-y'),
            size: getElement('stick-size'),
            opacity: getElement('stick-opacity')
        };
        const settingsOutputs = {
            positionX: getElement('stick-position-x-value'),
            positionY: getElement('stick-position-y-value'),
            size: getElement('stick-size-value'),
            opacity: getElement('stick-opacity-value')
        };
        const resetSettingsButton = getElement('reset-stick-settings');

        let coarsePointer = false;
        try {
            coarsePointer = Boolean(win && win.matchMedia &&
                win.matchMedia('(pointer: coarse)').matches);
        } catch {
            coarsePointer = false;
        }
        const touchCapable = finiteNumber(nav.maxTouchPoints) > 0 ||
            coarsePointer || Boolean(win && ('ontouchstart' in win));
        const userAgent = String(nav.userAgent || '');
        const isIPadOS = nav.platform === 'MacIntel' && finiteNumber(nav.maxTouchPoints) > 1;
        const isMobileDevice = Boolean(nav.userAgentData && nav.userAgentData.mobile === true) ||
            /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(userAgent) ||
            isIPadOS;
        const isIosDevice = /iPhone|iPad|iPod/i.test(userAgent) ||
            (nav.platform === 'MacIntel' && finiteNumber(nav.maxTouchPoints) > 1);
        let gameplayActive = false;
        let activePointerId = null;
        let attackPointerId = null;
        let stickOrigin = { x: 0, y: 0 };
        let renderedStickSize = DEFAULT_SETTINGS.size;
        let joystickHomeLeft = '0px';
        let joystickHomeBottom = '0px';
        let touchTarget = { x: 0, y: 0 };
        let smoothedMovement = { x: 0, y: 0 };
        let attackQueued = false;
        let previousGamepadAttackDown = false;
        let lastIosGameplayTouchEnd = null;
        let settings = { ...DEFAULT_SETTINGS };

        try {
            const stored = win && win.localStorage
                ? win.localStorage.getItem(STORAGE_KEY)
                : null;
            settings = sanitizeSettings(stored ? JSON.parse(stored) : DEFAULT_SETTINGS);
        } catch {
            settings = { ...DEFAULT_SETTINGS };
        }

        function persistSettings() {
            try {
                if (win && win.localStorage) {
                    win.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
                }
            } catch {
                // Private browsing and storage restrictions must not block gameplay.
            }
        }

        function updateSettingsLabels() {
            const formats = {
                positionX: value => value + '%',
                positionY: value => value + '%',
                size: value => value + ' px',
                opacity: value => value + '%'
            };
            for (const key of Object.keys(settingsInputs)) {
                const input = settingsInputs[key];
                const output = settingsOutputs[key];
                if (input) input.value = String(settings[key]);
                if (output) output.textContent = formats[key](settings[key]);
            }
        }

        function applySettings() {
            if (!joystick && !attackButton) return;
            const viewportWidth = Math.max(280, finiteNumber(win && win.innerWidth, 390));
            const viewportHeight = Math.max(320, finiteNumber(win && win.innerHeight, 700));
            const attackButtonSize = clamp(viewportHeight * 0.17, 108, 142);
            const edgeGap = 18;
            // Keep a configurable idle position, but let the stick float to
            // the first touch point while held.
            const maxRenderedSize = Math.max(
                112,
                viewportWidth - attackButtonSize - edgeGap * 3
            );
            const renderedSize = Math.min(settings.size, maxRenderedSize);
            const maxLeft = Math.max(
                12,
                viewportWidth - renderedSize - attackButtonSize - edgeGap * 2
            );
            const left = clamp(viewportWidth * settings.positionX / 100, 12, maxLeft);
            const bottom = clamp(settings.positionY, 3, 24);

            renderedStickSize = renderedSize;
            joystickHomeLeft = Math.round(left) + 'px';
            joystickHomeBottom = 'calc(env(safe-area-inset-bottom, 0px) + ' +
                bottom + 'vh)';

            if (joystick) {
                joystick.style.width = renderedSize + 'px';
                joystick.style.height = renderedSize + 'px';
                joystick.style.setProperty('--stick-size', renderedSize + 'px');
                joystick.style.setProperty('--stick-knob-size', Math.round(renderedSize * 0.43) + 'px');
                joystick.style.setProperty('--stick-max-travel', Math.round(renderedSize * 0.31) + 'px');
                joystick.dataset.viewportHeight = String(viewportHeight);
                if (activePointerId === null) restoreJoystickHome();
            }
            if (mobileControls) {
                mobileControls.style.setProperty('--control-opacity', String(settings.opacity / 100));
            }
            updateSettingsLabels();
        }

        function restoreJoystickHome() {
            if (!joystick) return;
            joystick.style.left = joystickHomeLeft;
            joystick.style.right = 'auto';
            joystick.style.top = 'auto';
            joystick.style.bottom = joystickHomeBottom;
            joystick.style.transform = 'none';
        }

        function resetStickVisual() {
            activePointerId = null;
            stickOrigin = { x: 0, y: 0 };
            touchTarget = { x: 0, y: 0 };
            if (joystick) joystick.classList.remove('is-active');
            if (knob) knob.style.transform = 'translate(-50%, -50%)';
            restoreJoystickHome();
        }

        function positionFloatingControl(element, event, size) {
            if (!element) return;
            const viewportWidth = Math.max(280, finiteNumber(win && win.innerWidth, 390));
            const viewportHeight = Math.max(320, finiteNumber(win && win.innerHeight, 700));
            const margin = size / 2 + 6;
            const x = clamp(finiteNumber(event.clientX), margin, viewportWidth - margin);
            const y = clamp(finiteNumber(event.clientY), margin, viewportHeight - margin);
            element.style.left = Math.round(x) + 'px';
            element.style.right = 'auto';
            element.style.top = Math.round(y) + 'px';
            element.style.bottom = 'auto';
            element.style.transform = 'translate(-50%, -50%)';
        }

        function updateStickFromPointer(event) {
            if (!joystick || !knob) return;
            const dx = finiteNumber(event.clientX) - stickOrigin.x;
            const dy = finiteNumber(event.clientY) - stickOrigin.y;
            const radius = renderedStickSize * 0.34;
            const distance = Math.hypot(dx, dy);
            const scale = distance > radius ? radius / distance : 1;
            const offsetX = dx * scale;
            const offsetY = dy * scale;

            knob.style.transform = 'translate(calc(-50% + ' + offsetX.toFixed(2) +
                'px), calc(-50% + ' + offsetY.toFixed(2) + 'px))';
            touchTarget = normalizeMovement(dx / radius, dy / radius, 0.10);
        }

        function resetAttackVisual() {
            attackPointerId = null;
            if (!attackButton) return;
            attackButton.classList.remove('is-floating');
            attackButton.classList.remove('is-pressed');
            attackButton.style.left = '';
            attackButton.style.right = '';
            attackButton.style.top = '';
            attackButton.style.bottom = '';
            attackButton.style.transform = '';
        }

        function beginAttack(event) {
            if (!attackButton || attackPointerId !== null) return;
            event.preventDefault();
            event.stopPropagation();
            attackPointerId = event.pointerId;
            const viewportHeight = Math.max(320, finiteNumber(win && win.innerHeight, 700));
            const attackButtonSize = clamp(viewportHeight * 0.17, 108, 142);
            positionFloatingControl(attackButton, event, attackButtonSize);
            attackButton.style.transform = 'translate(-50%, -50%) scale(0.93)';
            attackButton.classList.add('is-floating');
            attackButton.classList.add('is-pressed');
            try {
                if (attackZone && attackZone.setPointerCapture) {
                    attackZone.setPointerCapture(event.pointerId);
                }
            } catch {
                // The zone still works if pointer capture is unavailable.
            }
            queueAttack();
        }

        function endAttack(event) {
            if (event && event.pointerId !== attackPointerId) return;
            resetAttackVisual();
        }

        function queueAttack(event) {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            attackQueued = true;
        }

        function setGameplayActive(active) {
            gameplayActive = Boolean(active);
            if (mobileControls) {
                mobileControls.hidden = !(gameplayActive && isMobileDevice);
                mobileControls.setAttribute('aria-hidden',
                    gameplayActive && isMobileDevice ? 'false' : 'true');
            }
            if (!gameplayActive) {
                lastIosGameplayTouchEnd = null;
                resetStickVisual();
                resetAttackVisual();
                smoothedMovement = { x: 0, y: 0 };
                attackQueued = false;
            }
        }

        function refreshLayout() {
            applySettings();
        }

        function hideImmersiveHint() {
            if (immersiveHint) immersiveHint.hidden = true;
        }

        function showImmersiveHint(message, canRetry = true) {
            if (!isMobileDevice || !immersiveHint) return;
            if (immersiveMessage) immersiveMessage.textContent = message;
            if (fullscreenRetryButton) fullscreenRetryButton.hidden = !canRetry;
            if (immersiveDismissButton) immersiveDismissButton.hidden = false;
            immersiveHint.hidden = false;
        }

        function requestImmersiveMode() {
            // Fullscreen is optional. The player may use either portrait or landscape orientation.
            if (!isMobileDevice || !doc || !doc.documentElement) return false;
            const standalone = Boolean(nav.standalone) || Boolean(
                win && win.matchMedia &&
                (win.matchMedia('(display-mode: standalone)').matches ||
                    win.matchMedia('(display-mode: fullscreen)').matches)
            );
            if (standalone || doc.fullscreenElement || doc.webkitFullscreenElement) {
                hideImmersiveHint();
                return true;
            }

            const element = doc.documentElement;
            let request = null;
            let useOptions = false;
            if (typeof element.requestFullscreen === 'function') {
                request = element.requestFullscreen;
                useOptions = true;
            } else if (typeof element.webkitRequestFullscreen === 'function') {
                request = element.webkitRequestFullscreen;
            }
            if (!request) {
                const message = isIosDevice
                    ? 'В Safari на iPhone/iPad полный экран для обычной вкладки недоступен. ' +
                      'При желании нажмите «Поделиться» → «На экран Домой», чтобы запускать игру отдельно. ' +
                      'Играть можно и в вертикальном, и в горизонтальном положении.'
                    : 'Этот браузер не разрешает игре включить полный экран автоматически. ' +
                      'При желании откройте меню браузера и выберите «Полный экран». ' +
                      'Игра работает в вертикальном и горизонтальном положении.';
                showImmersiveHint(message, false);
                return false;
            }

            try {
                // Must execute synchronously inside the trusted mobile tap/click.
                const result = useOptions
                    ? request.call(element, { navigationUI: 'hide' })
                    : request.call(element);
                if (result && typeof result.then === 'function') {
                    result.then(hideImmersiveHint).catch(() => {
                        showImmersiveHint(
                            'Браузер не разрешил полный экран автоматически. ' +
                            'Нажмите «Повторить запрос» или включите полный экран в меню браузера.'
                        );
                    });
                } else {
                    hideImmersiveHint();
                }
                return true;
            } catch {
                showImmersiveHint(
                    'Браузер не разрешил полный экран автоматически. ' +
                    'Нажмите «Повторить запрос» или включите полный экран в меню браузера.'
                );
                return false;
            }
        }

        function update(deltaMs) {
            if (!gameplayActive) return { x: 0, y: 0 };

            let gamepads = [];
            try {
                if (typeof nav.getGamepads === 'function') {
                    gamepads = nav.getGamepads() || [];
                }
            } catch {
                gamepads = [];
            }
            const gamepadState = readGamepadState(gamepads, previousGamepadAttackDown);
            previousGamepadAttackDown = gamepadState.attackDown;
            if (gamepadState.attackPressed) attackQueued = true;

            const target = activePointerId !== null
                ? touchTarget
                : gamepadState.movement;
            smoothedMovement = smoothVector(
                smoothedMovement, target, deltaMs, activePointerId !== null ? 72 : 56
            );
            return { x: smoothedMovement.x, y: smoothedMovement.y };
        }

        function consumeAttackPress() {
            const pressed = attackQueued;
            attackQueued = false;
            return pressed;
        }

        if (isMobileDevice && introPrompt) {
            introPrompt.textContent = 'КОСНИТЕСЬ, ЧТОБЫ ПРОДОЛЖИТЬ';
        }

        // iOS Safari owns history swipes that begin at the physical screen edge.
        // Keep a small edge strip reserved for the browser and cancel touchstart
        // there before Safari turns it into Back/Forward navigation.
        const IOS_EDGE_GESTURE_GUARD_PX = 30;
        if (isIosDevice && doc && doc.addEventListener) {
            doc.addEventListener('touchstart', event => {
                if (!gameplayActive || !event.cancelable) return;
                const touches = event.changedTouches?.length
                    ? event.changedTouches
                    : event.touches;
                if (!touches) return;
                const viewportWidth = Math.max(1,
                    finiteNumber(win && win.innerWidth, 0));
                for (let index = 0; index < touches.length; index++) {
                    const x = finiteNumber(touches[index]?.clientX, NaN);
                    if (Number.isFinite(x) &&
                        (x <= IOS_EDGE_GESTURE_GUARD_PX ||
                            x >= viewportWidth - IOS_EDGE_GESTURE_GUARD_PX)) {
                        event.preventDefault();
                        return;
                    }
                }
            }, { capture: true, passive: false });
        }

        if (mobileControls) {
            mobileControls.addEventListener('touchmove', event => {
                if (!gameplayActive || !event.cancelable) return;
                // Cancel browser panning only for touches owned by the game zones.
                // The Pointer Events handlers continue to process the same drag.
                if (event.target === movementZone || event.target === attackZone) {
                    event.preventDefault();
                }
            }, { passive: false });
        }

        // Older iOS Safari versions may still treat two fast taps as a page-zoom gesture
        // even when touch-action is disabled. Attacks are queued on pointerdown, so
        // cancelling only the second touchend prevents browser zoom without losing hits.
        if (isIosDevice && mobileControls) {
            mobileControls.addEventListener('touchend', event => {
                if (!gameplayActive || !event.cancelable) return;
                const now = Number.isFinite(Number(event.timeStamp))
                    ? Number(event.timeStamp)
                    : Date.now();
                const elapsed = lastIosGameplayTouchEnd === null
                    ? Infinity
                    : now - lastIosGameplayTouchEnd;
                if (elapsed >= 0 && elapsed < 350) event.preventDefault();
                lastIosGameplayTouchEnd = now;
            }, { passive: false });
        }

        if (movementZone) {
            movementZone.addEventListener('pointerdown', event => {
                if (activePointerId !== null) return;
                event.preventDefault();
                event.stopPropagation();
                activePointerId = event.pointerId;
                stickOrigin = {
                    x: finiteNumber(event.clientX),
                    y: finiteNumber(event.clientY)
                };
                positionFloatingControl(joystick, event, renderedStickSize);
                if (joystick) joystick.classList.add('is-active');
                try {
                    if (movementZone.setPointerCapture) {
                        movementZone.setPointerCapture(event.pointerId);
                    }
                } catch {
                    // Pointer capture can fail when the browser interrupts a gesture.
                }
                updateStickFromPointer(event);
            });
            movementZone.addEventListener('pointermove', event => {
                if (event.pointerId !== activePointerId) return;
                event.preventDefault();
                updateStickFromPointer(event);
            });
            const endStick = event => {
                if (event && event.pointerId !== activePointerId) return;
                resetStickVisual();
            };
            movementZone.addEventListener('pointerup', endStick);
            movementZone.addEventListener('pointercancel', endStick);
            movementZone.addEventListener('lostpointercapture', endStick);
        }

        if (attackZone) {
            attackZone.addEventListener('pointerdown', beginAttack);
            attackZone.addEventListener('pointermove', event => {
                if (event.pointerId !== attackPointerId) return;
                event.preventDefault();
            });
            attackZone.addEventListener('pointerup', endAttack);
            attackZone.addEventListener('pointercancel', endAttack);
            attackZone.addEventListener('lostpointercapture', endAttack);
        }

        if (attackButton) {
            attackButton.addEventListener('click', event => {
                if (event.detail === 0) queueAttack(event);
            });
            attackButton.addEventListener('contextmenu', event => event.preventDefault());
        }

        for (const key of Object.keys(settingsInputs)) {
            const input = settingsInputs[key];
            if (!input) continue;
            input.addEventListener('input', () => {
                settings = sanitizeSettings({ ...settings, [key]: input.value });
                applySettings();
                persistSettings();
            });
        }

        if (resetSettingsButton) {
            resetSettingsButton.addEventListener('click', () => {
                settings = { ...DEFAULT_SETTINGS };
                applySettings();
                persistSettings();
            });
        }

        if (fullscreenRetryButton) {
            fullscreenRetryButton.addEventListener('click', event => {
                event.preventDefault();
                requestImmersiveMode();
            });
        }
        if (immersiveDismissButton) {
            immersiveDismissButton.addEventListener('click', event => {
                event.preventDefault();
                hideImmersiveHint();
            });
        }

        if (win && win.addEventListener) {
            win.addEventListener('resize', refreshLayout, { passive: true });
            win.addEventListener('orientationchange', refreshLayout, { passive: true });
            win.addEventListener('blur', () => {
                resetStickVisual();
                resetAttackVisual();
            });
        }
        if (doc && doc.addEventListener) {
            doc.addEventListener('visibilitychange', () => {
                if (doc.hidden) {
                    resetStickVisual();
                    resetAttackVisual();
                }
            });
            const handleFullscreenChange = () => {
                refreshLayout();
                if (doc.fullscreenElement || doc.webkitFullscreenElement) {
                    hideImmersiveHint();
                }
            };
            doc.addEventListener('fullscreenchange', handleFullscreenChange);
            doc.addEventListener('webkitfullscreenchange', handleFullscreenChange);
        }

        applySettings();
        setGameplayActive(false);

        return Object.freeze({
            isTouchDevice: touchCapable,
            isMobileDevice,
            setGameplayActive,
            update,
            consumeAttackPress,
            requestImmersiveMode,
            refreshLayout,
            getSettings: () => ({ ...settings })
        });
    }

    return Object.freeze({
        DEFAULT_SETTINGS,
        sanitizeSettings,
        normalizeMovement,
        smoothVector,
        readGamepadState,
        createController
    });
});
