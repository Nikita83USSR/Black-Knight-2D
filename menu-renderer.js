import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const menuScreen = document.getElementById('menu-screen');
const menuCanvas = document.getElementById('menu-canvas');

if (menuScreen && menuCanvas) {
    try {
        const renderer = new THREE.WebGLRenderer({
            canvas: menuCanvas,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power'
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        let width = window.innerWidth;
        let height = window.innerHeight;
        const camera = new THREE.OrthographicCamera(0, width, height, 0, 0.1, 100);
        camera.position.set(width / 2, height / 2, 20);
        camera.lookAt(width / 2, height / 2, 0);

        const textMeshes = [];

        function makeTextTexture(label) {
            const surface = document.createElement('canvas');
            surface.width = 1536;
            surface.height = 256;
            const context = surface.getContext('2d');
            context.clearRect(0, 0, surface.width, surface.height);
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.font = '700 142px Georgia, "Times New Roman", serif';
            context.shadowColor = 'rgba(255, 24, 42, 0.75)';
            context.shadowBlur = 26;
            context.fillStyle = '#ffffff';
            context.fillText(label.toLocaleUpperCase('ru-RU'), surface.width / 2, surface.height / 2, 1460);

            const texture = new THREE.CanvasTexture(surface);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
            texture.needsUpdate = true;
            return texture;
        }

        const bloodShader = {
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform sampler2D uText;
                uniform float uTime;
                uniform float uHover;
                varying vec2 vUv;

                void main() {
                    float mask = texture2D(uText, vUv).a;
                    if (mask < 0.012) discard;

                    float flowA = 0.5 + 0.5 * sin(vUv.x * 17.0 + sin(vUv.y * 12.0 - uTime * 0.8) * 2.1 - uTime * 1.55);
                    float flowB = 0.5 + 0.5 * sin(vUv.y * 31.0 - vUv.x * 8.0 - uTime * 1.2);
                    float marbling = 0.5 + 0.5 * sin(vUv.x * 41.0 + sin(vUv.y * 18.0 + uTime) * 2.8);
                    float vein = pow(max(0.0, sin(vUv.x * 10.0 - uTime * 1.05 + sin(vUv.y * 7.0) * 0.8)), 17.0);
                    float glint = pow(max(0.0, sin(vUv.x * 8.0 + vUv.y * 3.5 - uTime * 0.72)), 26.0);

                    vec3 nearBlack = vec3(0.10, 0.002, 0.012);
                    vec3 deepBlood = vec3(0.37, 0.006, 0.028);
                    vec3 freshBlood = vec3(0.78, 0.018, 0.052);
                    vec3 wetHighlight = vec3(1.0, 0.24, 0.27);

                    float redMix = clamp(0.24 + flowA * 0.36 + marbling * 0.24 + uHover * 0.13, 0.0, 1.0);
                    vec3 color = mix(nearBlack, deepBlood, redMix);
                    color = mix(color, freshBlood, flowB * 0.22 + vein * 0.20);
                    color += wetHighlight * (vein * 0.48 + glint * 0.26 + uHover * 0.10);

                    gl_FragColor = vec4(color, mask * (0.94 + uHover * 0.06));
                }
            `
        };

        function addMenuLabel(button) {
            const texture = makeTextTexture(button.textContent.trim());
            const material = new THREE.ShaderMaterial({
                uniforms: {
                    uText: { value: texture },
                    uTime: { value: 0 },
                    uHover: { value: 0 }
                },
                vertexShader: bloodShader.vertexShader,
                fragmentShader: bloodShader.fragmentShader,
                transparent: true,
                depthWrite: false,
                blending: THREE.NormalBlending
            });
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
            mesh.renderOrder = 8;
            mesh.userData.button = button;
            scene.add(mesh);
            textMeshes.push(mesh);
        }

        document.querySelectorAll('#menu-screen .menu-action').forEach(addMenuLabel);

        // Warm embers rise from the lower edge and sink from the upper edge.
        // Each group is distributed in equal-width bands so the whole screen is covered.
        const emberCount = 144;
        const embersPerSide = emberCount / 2;
        const emberPositions = new Float32Array(emberCount * 3);
        const emberSpeeds = new Float32Array(emberCount);
        const emberDrift = new Float32Array(emberCount);
        const emberDirections = new Float32Array(emberCount);
        const emberLife = new Float32Array(emberCount);
        const emberLifeRate = new Float32Array(emberCount);
        const emberSizes = new Float32Array(emberCount);
        const emberPhases = new Float32Array(emberCount);

        for (let i = 0; i < emberCount; i++) {
            const slot = i % embersPerSide;
            const direction = i < embersPerSide ? 1 : -1;
            emberDirections[i] = direction;

            // In this orthographic scene, larger Y is the top of the screen.
            emberPositions[i * 3] =
                ((slot + 0.08 + Math.random() * 0.84) / embersPerSide) * width;
            emberPositions[i * 3 + 1] = direction > 0
                ? height * (0.82 + Math.random() * 0.18)
                : height * Math.random() * 0.18;
            emberPositions[i * 3 + 2] = 10;

            emberSpeeds[i] = 11 + Math.random() * 13;
            emberDrift[i] = (Math.random() - 0.5) * 8;
            emberLife[i] = Math.random() * 0.72;
            emberLifeRate[i] = 0.014 + Math.random() * 0.016;
            emberSizes[i] = 4.0 + Math.random() * 2.8;
            emberPhases[i] = Math.random() * Math.PI * 2;
        }

        const emberGeometry = new THREE.BufferGeometry();
        emberGeometry.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
        emberGeometry.setAttribute('aSize', new THREE.BufferAttribute(emberSizes, 1));
        emberGeometry.setAttribute('aPhase', new THREE.BufferAttribute(emberPhases, 1));
        emberGeometry.setAttribute('aLife', new THREE.BufferAttribute(emberLife, 1));

        const emberMaterial = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 } },
            vertexShader: `
                attribute float aSize;
                attribute float aPhase;
                attribute float aLife;
                uniform float uTime;
                varying float vAlpha;
                varying vec3 vColor;

                void main() {
                    float flicker = 0.5
                        + 0.32 * sin(uTime * (2.8 + aPhase * 0.22) + aPhase)
                        + 0.18 * sin(uTime * (7.0 + aPhase * 0.35) + aPhase * 2.1);
                    flicker = clamp(flicker, 0.08, 1.0);

                    // Every ember slowly burns out, dims and then gets reborn.
                    float dying = 1.0 - smoothstep(0.48, 1.0, aLife);
                    vAlpha = dying * (0.42 + flicker * 0.58);
                    vColor = mix(
                        vec3(0.68, 0.045, 0.008),
                        vec3(1.0, 0.66, 0.16),
                        flicker * 0.82
                    );

                    gl_PointSize = aSize * (0.72 + flicker * 0.62);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                varying float vAlpha;
                varying vec3 vColor;

                void main() {
                    float distanceToCenter = length(gl_PointCoord - vec2(0.5));
                    float core = 1.0 - smoothstep(0.04, 0.25, distanceToCenter);
                    float halo = 1.0 - smoothstep(0.10, 0.50, distanceToCenter);
                    float alpha = (core * 0.82 + halo * 0.26) * vAlpha;
                    if (alpha < 0.012) discard;

                    vec3 color = vColor * (0.56 + core * 1.15);
                    gl_FragColor = vec4(color, alpha);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        const embers = new THREE.Points(emberGeometry, emberMaterial);
        embers.renderOrder = 10;
        scene.add(embers);

        // Irregular black ash petals: soft silhouettes with a faint scorched edge.
        function makePetalTexture() {
            const surface = document.createElement('canvas');
            surface.width = 64;
            surface.height = 96;
            const context = surface.getContext('2d');
            context.clearRect(0, 0, 64, 96);

            const fill = context.createLinearGradient(9, 12, 55, 82);
            fill.addColorStop(0, 'rgba(92, 82, 86, 0.92)');
            fill.addColorStop(0.35, 'rgba(27, 25, 29, 0.98)');
            fill.addColorStop(1, 'rgba(5, 5, 8, 0.88)');

            context.beginPath();
            context.moveTo(32, 3);
            context.bezierCurveTo(53, 18, 59, 43, 43, 70);
            context.bezierCurveTo(39, 82, 31, 91, 27, 94);
            context.bezierCurveTo(25, 76, 7, 66, 9, 43);
            context.bezierCurveTo(10, 22, 21, 9, 32, 3);
            context.closePath();
            context.fillStyle = fill;
            context.fill();

            context.strokeStyle = 'rgba(139, 107, 100, 0.34)';
            context.lineWidth = 1.5;
            context.stroke();

            context.beginPath();
            context.moveTo(32, 9);
            context.quadraticCurveTo(36, 42, 27, 89);
            context.strokeStyle = 'rgba(155, 129, 123, 0.26)';
            context.lineWidth = 1;
            context.stroke();

            context.beginPath();
            context.moveTo(31, 36);
            context.lineTo(18, 52);
            context.moveTo(32, 52);
            context.lineTo(44, 64);
            context.strokeStyle = 'rgba(116, 99, 101, 0.17)';
            context.stroke();

            const texture = new THREE.CanvasTexture(surface);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
            return texture;
        }

        const petalTexture = makePetalTexture();
        const petalGeometry = new THREE.PlaneGeometry(1, 1);
        const petalMaterial = new THREE.MeshBasicMaterial({
            map: petalTexture,
            color: 0xaaa0a5,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        const petals = [];
        const petalCount = 30;
        const sizeScale = () => Math.max(0.72, Math.min(1.35, Math.min(width / 1366, height / 768)));

        for (let i = 0; i < petalCount; i++) {
            const mesh = new THREE.Mesh(petalGeometry, petalMaterial);
            const scale = sizeScale();
            const petal = {
                mesh,
                x: Math.random(),
                y: 0.40 + Math.random() * 0.70,
                speed: 0.009 + Math.random() * 0.014,
                drift: (Math.random() - 0.5) * 0.018,
                sway: 0.006 + Math.random() * 0.014,
                swayPhase: Math.random() * Math.PI * 2,
                rotation: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 1.7,
                widthFactor: 7 + Math.random() * 10,
                heightFactor: 14 + Math.random() * 18
            };
            mesh.scale.set(petal.widthFactor * scale, petal.heightFactor * scale, 1);
            mesh.position.z = 11;
            mesh.renderOrder = 11;
            scene.add(mesh);
            petals.push(petal);
        }

        function resize() {
            const oldWidth = width;
            const oldHeight = height;
            width = window.innerWidth;
            height = window.innerHeight;
            renderer.setSize(width, height, false);

            camera.left = 0;
            camera.right = width;
            camera.top = height;
            camera.bottom = 0;
            camera.position.set(width / 2, height / 2, 20);
            camera.lookAt(width / 2, height / 2, 0);
            camera.updateProjectionMatrix();

            if (oldWidth > 0 && oldHeight > 0) {
                for (let i = 0; i < emberCount; i++) {
                    emberPositions[i * 3] *= width / oldWidth;
                    emberPositions[i * 3 + 1] *= height / oldHeight;
                }
            }
            const scale = sizeScale();
            for (const petal of petals) {
                petal.mesh.scale.set(petal.widthFactor * scale, petal.heightFactor * scale, 1);
            }
        }

        function updateLabels(time) {
            for (const mesh of textMeshes) {
                const button = mesh.userData.button;
                const rect = button.getBoundingClientRect();
                const visible = rect.width > 0 && rect.height > 0 && !button.closest('.hidden');
                mesh.visible = !!visible;

                if (!visible) continue;

                mesh.position.set(
                    rect.left + rect.width / 2,
                    height - (rect.top + rect.height / 2),
                    7
                );
                mesh.scale.set(rect.width, rect.height, 1);
                mesh.material.uniforms.uTime.value = time;
                mesh.material.uniforms.uHover.value =
                    button.matches(':hover') || button === document.activeElement ? 1 : 0;
            }
        }

        const clock = new THREE.Clock();
        let animationActive = false;
        let frameRequested = false;

        function animate() {
            frameRequested = false;
            if (menuScreen.classList.contains('hidden')) {
                animationActive = false;
                return;
            }

            const delta = Math.min(clock.getDelta(), 0.05);
            const elapsed = clock.elapsedTime;

            emberMaterial.uniforms.uTime.value = elapsed;
            updateLabels(elapsed);

            for (let i = 0; i < emberCount; i++) {
                const index = i * 3;
                emberPositions[index + 1] += emberSpeeds[i] * emberDirections[i] * delta;
                emberPositions[index] += emberDrift[i] * delta;
                emberLife[i] += emberLifeRate[i] * delta;

                const crossedEdge = emberDirections[i] > 0
                    ? emberPositions[index + 1] > height + 8
                    : emberPositions[index + 1] < -8;

                if (crossedEdge || emberLife[i] >= 1) {
                    const slot = i % embersPerSide;
                    emberPositions[index] =
                        ((slot + 0.08 + Math.random() * 0.84) / embersPerSide) * width;
                    emberPositions[index + 1] = emberDirections[i] > 0 ? -8 : height + 8;
                    emberLife[i] = 0;
                }

                if (emberPositions[index] < -8) emberPositions[index] += width + 16;
                if (emberPositions[index] > width + 8) emberPositions[index] -= width + 16;
            }
            emberGeometry.attributes.position.needsUpdate = true;
            emberGeometry.attributes.aLife.needsUpdate = true;

            for (const petal of petals) {
                petal.y += petal.speed * delta;
                petal.x += (petal.drift + Math.sin(elapsed * 0.72 + petal.swayPhase) * petal.sway) * delta;
                petal.rotation += petal.spin * delta;

                if (petal.y > 1.12) {
                    petal.y = -0.08 - Math.random() * 0.28;
                    petal.x = Math.random();
                }
                if (petal.x < -0.08) petal.x = 1.08;
                if (petal.x > 1.08) petal.x = -0.08;

                petal.mesh.position.set(petal.x * width, height - petal.y * height, 4);
                petal.mesh.rotation.z = petal.rotation;
            }

            renderer.render(scene, camera);
            frameRequested = true;
            requestAnimationFrame(animate);
        }

        function startAnimation() {
            if (animationActive || frameRequested || menuScreen.classList.contains('hidden')) return;
            animationActive = true;
            clock.start();
            frameRequested = true;
            requestAnimationFrame(animate);
        }

        resize();
        window.addEventListener('resize', resize, { passive: true });
        const observer = new MutationObserver(startAnimation);
        observer.observe(menuScreen, { attributes: true, attributeFilter: ['class'] });

        // Never hide the HTML menu labels when WebGL initializes: they are both
        // the click targets and the guaranteed fallback if a shader fails to compile.
        startAnimation();
    } catch (error) {
        console.warn('Three.js menu renderer unavailable; using CSS-only menu fallback.', error);
        menuScreen.classList.remove('webgl-ready');
    }
}
