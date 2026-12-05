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

        // A broad, soft golden shaft descends from above and lands on the knight.
        const rayMaterial = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 } },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform float uTime;
                varying vec2 vUv;

                void main() {
                    float down = 1.0 - vUv.y;
                    float center = mix(0.68, 0.53, down)
                        + 0.012 * sin(uTime * 0.22 + down * 3.0);
                    float width = 0.030 + down * 0.075;
                    float distanceFromRay = abs(vUv.x - center);
                    float core = exp(-pow(distanceFromRay / width, 2.0) * 2.0);
                    float halo = exp(-pow(distanceFromRay / (width * 2.9), 2.0) * 1.5);
                    float streak = 0.88 + 0.12 * sin(vUv.x * 74.0 + vUv.y * 8.0 - uTime * 0.32);
                    float fadeIn = smoothstep(0.0, 0.12, down);
                    float fadeOut = 1.0 - smoothstep(0.86, 1.0, down);
                    float alpha = (core * 0.32 + halo * 0.105) * fadeIn * fadeOut * streak;
                    vec3 gold = mix(vec3(1.0, 0.56, 0.19), vec3(1.0, 0.91, 0.63), core);
                    gl_FragColor = vec4(gold, alpha);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const ray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rayMaterial);
        ray.renderOrder = 1;
        scene.add(ray);

        // Light bloom around the point where the ray touches the knight's armor.
        const impactMaterial = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 } },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    vec2 p = (vUv - 0.5) * vec2(1.05, 1.0);
                    float glow = exp(-dot(p, p) * 8.5);
                    float halo = exp(-dot(p, p) * 2.0);
                    float pulse = 0.88 + 0.12 * sin(uTime * 1.4);
                    vec3 color = vec3(1.0, 0.70, 0.34);
                    gl_FragColor = vec4(color, (glow * 0.19 + halo * 0.045) * pulse);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const impactGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), impactMaterial);
        impactGlow.renderOrder = 2;
        scene.add(impactGlow);

        // Fine ember sparks retain the warm movement already present in the menu.
        const emberCount = 92;
        const emberPositions = new Float32Array(emberCount * 3);
        const emberSpeeds = new Float32Array(emberCount);
        const emberDrift = new Float32Array(emberCount);
        for (let i = 0; i < emberCount; i++) {
            emberPositions[i * 3] = Math.random() * width;
            emberPositions[i * 3 + 1] = Math.random() * height;
            emberPositions[i * 3 + 2] = 3;
            emberSpeeds[i] = 8 + Math.random() * 20;
            emberDrift[i] = (Math.random() - 0.5) * 8;
        }

        const emberGeometry = new THREE.BufferGeometry();
        emberGeometry.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
        const emberMaterial = new THREE.PointsMaterial({
            color: 0xff432b,
            size: 2.1,
            sizeAttenuation: false,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const embers = new THREE.Points(emberGeometry, emberMaterial);
        embers.renderOrder = 3;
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
        const sizeScale = () => Math.min(width / 1366, height / 768);

        for (let i = 0; i < petalCount; i++) {
            const mesh = new THREE.Mesh(petalGeometry, petalMaterial);
            const scale = sizeScale();
            const petal = {
                mesh,
                x: Math.random(),
                y: 0.40 + Math.random() * 0.70,
                speed: 0.018 + Math.random() * 0.035,
                drift: (Math.random() - 0.5) * 0.018,
                sway: 0.006 + Math.random() * 0.014,
                swayPhase: Math.random() * Math.PI * 2,
                rotation: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 1.7,
                baseWidth: (7 + Math.random() * 10) * scale,
                baseHeight: (14 + Math.random() * 18) * scale
            };
            mesh.scale.set(petal.baseWidth, petal.baseHeight, 1);
            mesh.position.z = 4;
            mesh.renderOrder = 4;
            scene.add(mesh);
            petals.push(petal);
        }

        function placeScreenEffects() {
            const rayLeft = width * 0.56;
            const rayTop = height * 0.035;
            const rayWidth = width * 0.43;
            const rayHeight = height * 0.73;
            ray.position.set(rayLeft + rayWidth / 2, height - (rayTop + rayHeight / 2), 1);
            ray.scale.set(rayWidth, rayHeight, 1);

            const glowWidth = width * 0.22;
            const glowHeight = height * 0.24;
            impactGlow.position.set(width * 0.825, height * 0.62, 1.8);
            impactGlow.scale.set(glowWidth, glowHeight, 1);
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
                petal.mesh.scale.set(petal.baseWidth * scale / Math.max(sizeScale(), 0.0001),
                    petal.baseHeight * scale / Math.max(sizeScale(), 0.0001), 1);
            }
            placeScreenEffects();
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

            rayMaterial.uniforms.uTime.value = elapsed;
            impactMaterial.uniforms.uTime.value = elapsed;
            updateLabels(elapsed);

            for (let i = 0; i < emberCount; i++) {
                const index = i * 3;
                emberPositions[index + 1] += emberSpeeds[i] * delta;
                emberPositions[index] += emberDrift[i] * delta;

                if (emberPositions[index + 1] > height + 8) {
                    emberPositions[index + 1] = -8;
                    emberPositions[index] = Math.random() * width;
                }
                if (emberPositions[index] < -8) emberPositions[index] = width + 8;
                if (emberPositions[index] > width + 8) emberPositions[index] = -8;
            }
            emberGeometry.attributes.position.needsUpdate = true;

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
