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
            const label = button.textContent.trim();
            const texture = makeTextTexture(label);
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
            mesh.renderOrder = 5;
            mesh.userData.button = button;
            scene.add(mesh);
            textMeshes.push(mesh);
        }

        document.querySelectorAll('#menu-screen .menu-action').forEach(addMenuLabel);

        // Small embers drift independently over the still menu artwork.
        const emberCount = 92;
        const emberPositions = new Float32Array(emberCount * 3);
        const emberSpeeds = new Float32Array(emberCount);
        const emberDrift = new Float32Array(emberCount);

        for (let i = 0; i < emberCount; i++) {
            emberPositions[i * 3] = Math.random() * width;
            emberPositions[i * 3 + 1] = Math.random() * height;
            emberPositions[i * 3 + 2] = 2;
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

        function resize() {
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

        function animate() {
            if (menuScreen.classList.contains('hidden')) {
                animationActive = false;
                return;
            }

            const delta = Math.min(clock.getDelta(), 0.05);
            const elapsed = clock.elapsedTime;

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
            renderer.render(scene, camera);
            requestAnimationFrame(animate);
        }

        function startAnimation() {
            if (animationActive || menuScreen.classList.contains('hidden')) return;
            animationActive = true;
            clock.start();
            requestAnimationFrame(animate);
        }

        resize();
        window.addEventListener('resize', resize, { passive: true });
        const observer = new MutationObserver(startAnimation);
        observer.observe(menuScreen, { attributes: true, attributeFilter: ['class'] });

        menuScreen.classList.add('webgl-ready');
        startAnimation();
    } catch (error) {
        console.warn('Three.js menu renderer unavailable; using accessible menu fallback.', error);
        menuScreen.classList.remove('webgl-ready');
    }
}
