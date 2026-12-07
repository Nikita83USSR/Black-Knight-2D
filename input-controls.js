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
        opacity: 78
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
            opacity: Math.round(clamp(finiteNumber(source.opacity, DEFAULT_SETTINGS.opacity), 35, 100))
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
        const isMobileDevice = /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(userAgent) ||
            (touchCapable && Math.min(
                finiteNumber(win && win.innerWidth, 0),
                finiteNumber(win && win.innerHeight, 0)
            ) <= 600);
        const isIosDevice = /iPhone|iPad|iPod/i.test(userAgent) ||
            (nav.platform === 'MacIntel' && finiteNumber(nav.maxTouchPoints) > 1);
        let gameplayActive = false;
        let activePointerId = null;
        let touchTarget = { x: 0, y: 0 };
        let smoothedMovement = { x: 0, y: 0 };
        let attackQueued = false;
        let previousGamepadAttackDown = false;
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
            if (!joystick) return;
            const viewportWidth = Math.max(280, finiteNumber(win && win.innerWidth, 390));
            const viewportHeight = Math.max(320, finiteNumber(win && win.innerHeight, 700));
            const attackButtonSize = clamp(viewportHeight * 0.17, 108, 142);
            const edgeGap = 18;
            // On narrow phones, keep both controls fully separated even when
            // the saved stick size is larger than the available left-hand area.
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

            joystick.style.left = Math.round(left) + 'px';
            joystick.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + ' +
                bottom + 'vh)';
            joystick.style.width = renderedSize + 'px';
            joystick.style.height = renderedSize + 'px';
            joystick.style.opacity = String(settings.opacity / 100);
            joystick.style.setProperty('--stick-size', renderedSize + 'px');
            joystick.style.setProperty('--stick-knob-size', Math.round(renderedSize * 0.43) + 'px');
            joystick.style.setProperty('--stick-max-travel', Math.round(renderedSize * 0.31) + 'px');
            joystick.dataset.viewportHeight = String(viewportHeight);
            updateSettingsLabels();
        }

        function resetStickVisual() {
            activePointerId = null;
            touchTarget = { x: 0, y: 0 };
            if (joystick) joystick.classList.remove('is-active');
            if (knob) knob.style.transform = 'translate(-50%, -50%)';
        }

        function updateStickFromPointer(event) {
            if (!joystick || !knob) return;
            const rect = joystick.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const dx = finiteNumber(event.clientX) - centerX;
            const dy = finiteNumber(event.clientY) - centerY;
            const radius = rect.width * 0.34;
            const distance = Math.hypot(dx, dy);
            const scale = distance > radius ? radius / distance : 1;
            const offsetX = dx * scale;
            const offsetY = dy * scale;

            knob.style.transform = 'translate(calc(-50% + ' + offsetX.toFixed(2) +
                'px), calc(-50% + ' + offsetY.toFixed(2) + 'px))';
            touchTarget = normalizeMovement(dx / radius, dy / radius, 0.10);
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
                mobileControls.hidden = !(gameplayActive && touchCapable);
                mobileControls.setAttribute('aria-hidden',
                    gameplayActive && touchCapable ? 'false' : 'true');
            }
            if (!gameplayActive) {
                resetStickVisual();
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

        function handleLandscapeLockResult(locked) {
            const portrait = finiteNumber(win && win.innerHeight, 0) >
                finiteNumber(win && win.innerWidth, 0);
            // If rotation is still portrait and the browser lacks/rejects the API,
            // keep the game usable and explain the one manual device setting.
            if (portrait && (locked === false || locked === null)) {
                showImmersiveHint(
                    'Полный экран включён, но браузер не смог повернуть экран автоматически. ' +
                    'Включите «Автоповорот» в быстрых настройках телефона и поверните его горизонтально.',
                    false
                );
            }
        }

        function requestImmersiveMode() {
            // Do not change fullscreen, orientation or prompts on desktop.
            if (!isMobileDevice || !doc || !doc.documentElement) return false;
            const standalone = Boolean(nav.standalone) || Boolean(
                win && win.matchMedia &&
                (win.matchMedia('(display-mode: standalone)').matches ||
                    win.matchMedia('(display-mode: fullscreen)').matches)
            );
            if (standalone || doc.fullscreenElement || doc.webkitFullscreenElement) {
                hideImmersiveHint();
                lockLandscape().then(handleLandscapeLockResult);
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
                    ? 'На iPhone/iPad Safari полный экран для обычной вкладки недоступен. ' +
                      'Нажмите «Поделиться» → «На экран Домой», затем запустите игру с новой иконки. ' +
                      'Для горизонтального режима включите «Автоповорот».'
                    : 'Этот браузер не разрешает игре включить полный экран автоматически. ' +
                      'Откройте меню браузера и выберите «Полный экран», затем включите «Автоповорот» на телефоне.';
                showImmersiveHint(message, false);
                return false;
            }

            try {
                // Must execute synchronously inside the trusted mobile tap/click.
                const result = useOptions
                    ? request.call(element, { navigationUI: 'hide' })
                    : request.call(element);
                if (result && typeof result.then === 'function') {
                    result.then(() => {
                        hideImmersiveHint();
                        return lockLandscape();
                    }).then(handleLandscapeLockResult).catch(() => {
                        showImmersiveHint(
                            'Браузер не разрешил полный экран автоматически. ' +
                            'Нажмите «Повторить запрос» или включите полный экран в меню браузера.'
                        );
                    });
                } else {
                    hideImmersiveHint();
                    lockLandscape().then(handleLandscapeLockResult);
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

        function lockLandscape() {
            try {
                const orientation = win && win.screen && win.screen.orientation;
                if (!orientation || typeof orientation.lock !== 'function') {
                    return Promise.resolve(null);
                }
                return Promise.resolve(orientation.lock('landscape')).then(
                    () => true,
                    () => false
                );
            } catch {
                return Promise.resolve(false);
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

        if (touchCapable && introPrompt) {
            introPrompt.textContent = 'КОСНИТЕСЬ, ЧТОБЫ ПРОДОЛЖИТЬ';
        }

        if (joystick) {
            joystick.addEventListener('pointerdown', event => {
                if (activePointerId !== null) return;
                event.preventDefault();
                event.stopPropagation();
                activePointerId = event.pointerId;
                joystick.classList.add('is-active');
                try {
                    if (joystick.setPointerCapture) joystick.setPointerCapture(event.pointerId);
                } catch {
                    // Pointer capture can fail when the browser interrupts a gesture.
                }
                updateStickFromPointer(event);
            });
            joystick.addEventListener('pointermove', event => {
                if (event.pointerId !== activePointerId) return;
                event.preventDefault();
                updateStickFromPointer(event);
            });
            const endStick = event => {
                if (event && event.pointerId !== activePointerId) return;
                resetStickVisual();
            };
            joystick.addEventListener('pointerup', endStick);
            joystick.addEventListener('pointercancel', endStick);
            joystick.addEventListener('lostpointercapture', endStick);
        }

        if (attackButton) {
            attackButton.addEventListener('pointerdown', event => {
                event.preventDefault();
                event.stopPropagation();
                queueAttack();
                attackButton.classList.add('is-pressed');
                try {
                    if (attackButton.setPointerCapture) attackButton.setPointerCapture(event.pointerId);
                } catch {
                    // The button still works if pointer capture is unavailable.
                }
            });
            const releaseAttack = () => attackButton.classList.remove('is-pressed');
            attackButton.addEventListener('pointerup', releaseAttack);
            attackButton.addEventListener('pointercancel', releaseAttack);
            attackButton.addEventListener('lostpointercapture', releaseAttack);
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
            win.addEventListener('blur', resetStickVisual);
        }
        if (doc && doc.addEventListener) {
            doc.addEventListener('visibilitychange', () => {
                if (doc.hidden) resetStickVisual();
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
