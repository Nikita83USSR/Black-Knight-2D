/* Black Knight — binary systems, compact clusters and real catalogue constellations.
 * Procedural systems use the dungeon seed; catalogue stars retain HYG J2000 data.
 * All sky structures are GPU-batched and kept behind the Moon.
 */
(function attachBlackKnightSkyStructures(root) {
    'use strict';

    const CONFIG = Object.freeze({
        binaryPairCount: 36,
        eclipsingBinaryPairCount: 2,
        binaryDepth: -620,
        binaryParallax: 0.19,
        clusterDepth: -1140,
        clusterParallax: 0.045,
        constellationDepth: -1360,
        constellationParallax: 0.025,
        coverageScale: 2.1
    });


    // HYG v4.1 catalogue subset. RA is decimal hours, Dec is degrees (J2000);
    // mag is apparent V magnitude, bv is measured B-V colour index.
    const STAR_CATALOG = Object.freeze([
        {
            id: 'ursa-major', name: 'Большая Медведица', stars: [
                { name: 'Dubhe', designation: 'α UMa', hip: 54061, ra: 11.062155, dec: 61.751033, mag: 1.81, bv: 1.061, spectral: 'F7V comp' },
                { name: 'Merak', designation: 'β UMa', hip: 53910, ra: 11.030677, dec: 56.382427, mag: 2.34, bv: 0.033, spectral: 'A1V' },
                { name: 'Phecda', designation: 'γ UMa', hip: 58001, ra: 11.897168, dec: 53.694760, mag: 2.41, bv: 0.044, spectral: 'A0V SB' },
                { name: 'Megrez', designation: 'δ UMa', hip: 59774, ra: 12.257086, dec: 57.032617, mag: 3.32, bv: 0.077, spectral: 'A3Vvar' },
                { name: 'Alioth', designation: 'ε UMa', hip: 62956, ra: 12.900472, dec: 55.959821, mag: 1.76, bv: -0.022, spectral: 'A0p' },
                { name: 'Mizar', designation: 'ζ UMa', hip: 65378, ra: 13.398747, dec: 54.925362, mag: 2.23, bv: 0.057, spectral: 'A2V' },
                { name: 'Alcor', designation: '80 UMa', hip: 65477, ra: 13.420413, dec: 54.987958, mag: 3.99, bv: 0.169, spectral: 'A5V SB' },
                { name: 'Alkaid', designation: 'η UMa', hip: 67301, ra: 13.792354, dec: 49.313265, mag: 1.85, bv: -0.099, spectral: 'B3V SB' }
            ]
        },
        {
            id: 'cassiopeia', name: 'Кассиопея', stars: [
                { name: 'Caph', designation: 'β Cas', hip: 746, ra: 0.152887, dec: 59.149780, mag: 2.28, bv: 0.380, spectral: 'F2III-IV' },
                { name: 'Schedar', designation: 'α Cas', hip: 3179, ra: 0.675116, dec: 56.537331, mag: 2.24, bv: 1.170, spectral: 'K0II-IIIvar' },
                { name: 'Cih', designation: 'γ Cas', hip: 4427, ra: 0.945143, dec: 60.716740, mag: 2.15, bv: -0.046, spectral: 'B0IV:evar' },
                { name: 'Ruchbah', designation: 'δ Cas', hip: 6686, ra: 1.430216, dec: 60.235283, mag: 2.66, bv: 0.160, spectral: 'A5Vv SB' },
                { name: 'Segin', designation: 'ε Cas', hip: 8886, ra: 1.906584, dec: 63.670101, mag: 3.35, bv: -0.150, spectral: 'B2pvar' }
            ]
        },
        {
            id: 'orion', name: 'Орион', stars: [
                { name: 'Tabit', designation: 'π³ Ori', hip: 22449, ra: 4.830669, dec: 6.961276, mag: 3.19, bv: 0.484, spectral: 'F6V' },
                { name: 'Rigel', designation: 'β Ori', hip: 24436, ra: 5.242298, dec: -8.201640, mag: 0.18, bv: -0.030, spectral: 'B8Ia' },
                { name: 'Bellatrix', designation: 'γ Ori', hip: 25336, ra: 5.418851, dec: 6.349702, mag: 1.64, bv: -0.224, spectral: 'B2III' },
                { name: 'Mintaka', designation: 'δ Ori', hip: 25930, ra: 5.533445, dec: -0.299092, mag: 2.25, bv: -0.175, spectral: 'O9.5II' },
                { name: 'Meissa', designation: 'λ Ori', hip: 26207, ra: 5.585633, dec: 9.934158, mag: 3.39, bv: -0.160, spectral: 'O...' },
                { name: 'Hatysa', designation: 'ι Ori', hip: 26241, ra: 5.590551, dec: -5.909901, mag: 2.75, bv: -0.210, spectral: 'O9III' },
                { name: 'Alnilam', designation: 'ε Ori', hip: 26311, ra: 5.603559, dec: -1.201920, mag: 1.69, bv: -0.184, spectral: 'B0Ia' },
                { name: 'Alnitak', designation: 'ζ Ori', hip: 26727, ra: 5.679313, dec: -1.942572, mag: 1.74, bv: -0.199, spectral: 'O9.5Ib SB' },
                { name: 'Saiph', designation: 'κ Ori', hip: 27366, ra: 5.795941, dec: -9.669605, mag: 2.07, bv: -0.168, spectral: 'B0.5Iavar' },
                { name: 'Betelgeuse', designation: 'α Ori', hip: 27989, ra: 5.919529, dec: 7.407063, mag: 0.45, bv: 1.500, spectral: 'M2Ib' }
            ]
        },
        {
            id: 'cygnus', name: 'Лебедь', stars: [
                { name: 'Albireo', designation: 'β¹ Cyg', hip: 95947, ra: 19.512023, dec: 27.959681, mag: 3.05, bv: 1.088, spectral: 'K3II+...' },
                { name: 'Fawaris', designation: 'δ Cyg', hip: 97165, ra: 19.749574, dec: 45.130810, mag: 2.86, bv: -0.002, spectral: 'B9.5III' },
                { name: 'Sadr', designation: 'γ Cyg', hip: 100453, ra: 20.370473, dec: 40.256679, mag: 2.23, bv: 0.673, spectral: 'F8Ib' },
                { name: 'Deneb', designation: 'α Cyg', hip: 102098, ra: 20.690532, dec: 45.280338, mag: 1.25, bv: 0.092, spectral: 'A2Ia' },
                { name: 'Aljanah', designation: 'ε Cyg', hip: 102488, ra: 20.770178, dec: 33.970256, mag: 2.48, bv: 1.021, spectral: 'K0III' }
            ]
        },
        {
            id: 'lyra', name: 'Лира', stars: [
                { name: 'Vega', designation: 'α Lyr', hip: 91262, ra: 18.615640, dec: 38.783692, mag: 0.03, bv: -0.001, spectral: 'A0Vvar' },
                { name: 'Epsilon¹ Lyrae', designation: 'ε¹ Lyr', hip: 91919, ra: 18.738984, dec: 39.670123, mag: 4.67, bv: 0.170, spectral: 'F1V' },
                { name: 'Epsilon² Lyrae', designation: 'ε² Lyr', hip: 91926, ra: 18.739661, dec: 39.612721, mag: 4.59, bv: 0.180, spectral: 'A8Vn' },
                { name: 'Sheliak', designation: 'β Lyr', hip: 92420, ra: 18.834665, dec: 33.362667, mag: 3.52, bv: 0.003, spectral: 'A8:V comp SB' },
                { name: 'Delta² Lyrae', designation: 'δ² Lyr', hip: 92791, ra: 18.908412, dec: 36.898613, mag: 4.22, bv: 1.575, spectral: 'M4IIvar' },
                { name: 'Sulafat', designation: 'γ Lyr', hip: 93194, ra: 18.982395, dec: 32.689557, mag: 3.25, bv: -0.049, spectral: 'B9III' }
            ]
        },
        {
            id: 'scorpius', name: 'Скорпион', stars: [
                { name: 'Fang', designation: 'π Sco', hip: 78265, ra: 15.980865, dec: -26.114105, mag: 2.89, bv: -0.180, spectral: 'B1V+B2V' },
                { name: 'Dschubba', designation: 'δ Sco', hip: 78401, ra: 16.005557, dec: -22.621710, mag: 2.29, bv: -0.117, spectral: 'B0.2IV' },
                { name: 'Acrab', designation: 'β¹ Sco', hip: 78820, ra: 16.090620, dec: -19.805453, mag: 2.56, bv: -0.065, spectral: 'B0.5V' },
                { name: 'Jabbah', designation: 'ν Sco', hip: 79374, ra: 16.199926, dec: -19.460708, mag: 4.00, bv: 0.076, spectral: 'B2IV' },
                { name: 'Alniyat', designation: 'σ Sco', hip: 80112, ra: 16.353143, dec: -25.592796, mag: 2.90, bv: 0.299, spectral: 'B1III' },
                { name: 'Antares', designation: 'α Sco', hip: 80763, ra: 16.490128, dec: -26.432002, mag: 1.06, bv: 1.865, spectral: 'M1Ib+B2.5V' },
                { name: 'Paikauhale', designation: 'τ Sco', hip: 81266, ra: 16.598043, dec: -28.216016, mag: 2.82, bv: -0.206, spectral: 'B0V' },
                { name: 'Larawag', designation: 'ε Sco', hip: 82396, ra: 16.836080, dec: -34.293232, mag: 2.29, bv: 1.144, spectral: 'K2IIIb' },
                { name: 'Xamidimura', designation: 'μ¹ Sco', hip: 82514, ra: 16.864509, dec: -38.047380, mag: 3.00, bv: -0.200, spectral: 'B1.5IV+B' },
                { name: 'Eta Scorpii', designation: 'η Sco', hip: 84143, ra: 17.202552, dec: -43.239189, mag: 3.32, bv: 0.441, spectral: 'F3p' },
                { name: 'Lesath', designation: 'υ Sco', hip: 85696, ra: 17.512732, dec: -37.295811, mag: 2.70, bv: -0.179, spectral: 'B2IV' },
                { name: 'Shaula', designation: 'λ Sco', hip: 85927, ra: 17.560145, dec: -37.103821, mag: 1.62, bv: -0.231, spectral: 'B1.5IV+...' },
                { name: 'Sargas', designation: 'θ Sco', hip: 86228, ra: 17.621980, dec: -42.997824, mag: 1.86, bv: 0.406, spectral: 'F1II' }
            ]
        },
        {
            id: 'leo', name: 'Лев', stars: [
                { name: 'Ras Elased Australis', designation: 'ε Leo', hip: 47908, ra: 9.764188, dec: 23.774255, mag: 2.97, bv: 0.808, spectral: 'G0II' },
                { name: 'Regulus', designation: 'α Leo', hip: 49669, ra: 10.139532, dec: 11.967207, mag: 1.36, bv: -0.087, spectral: 'B7V' },
                { name: 'Adhafera', designation: 'ζ Leo', hip: 50335, ra: 10.278171, dec: 23.417311, mag: 3.43, bv: 0.307, spectral: 'F0III' },
                { name: 'Algieba', designation: 'γ¹ Leo', hip: 50583, ra: 10.332873, dec: 19.841489, mag: 2.01, bv: 1.128, spectral: 'K0III' },
                { name: 'Zosma', designation: 'δ Leo', hip: 54872, ra: 11.235138, dec: 20.523717, mag: 2.56, bv: 0.128, spectral: 'A4V' },
                { name: 'Chertan', designation: 'θ Leo', hip: 54879, ra: 11.237335, dec: 15.429570, mag: 3.33, bv: -0.003, spectral: 'A2V' },
                { name: 'Denebola', designation: 'β Leo', hip: 57632, ra: 11.817663, dec: 14.572060, mag: 2.14, bv: 0.090, spectral: 'A3Vvar' },
                { name: 'Rasalas', designation: 'μ Leo', hip: 48455, ra: 9.879398, dec: 26.006951, mag: 3.88, bv: 1.222, spectral: 'K0III' }
            ]
        },
        {
            id: 'pegasus', name: 'Пегас', stars: [
                { name: 'Alpheratz', designation: 'α And (общая вершина Квадрата Пегаса)', hip: 677, ra: 0.139791, dec: 29.090432, mag: 2.07, bv: -0.038, spectral: 'B9p', sourceConstellation: 'And' },
                { name: 'Algenib', designation: 'γ Peg', hip: 1067, ra: 0.220598, dec: 15.183596, mag: 2.83, bv: -0.190, spectral: 'B2IV' },
                { name: 'Homam', designation: 'ζ Peg', hip: 112029, ra: 22.691033, dec: 10.831364, mag: 3.41, bv: -0.086, spectral: 'B8.5V' },
                { name: 'Matar', designation: 'η Peg', hip: 112158, ra: 22.716704, dec: 30.221245, mag: 2.93, bv: 0.852, spectral: 'G2II-III' },
                { name: 'Enif', designation: 'ε Peg', hip: 107315, ra: 21.736433, dec: 9.875011, mag: 2.38, bv: 1.520, spectral: 'K2Ibvar' },
                { name: 'Scheat', designation: 'β Peg', hip: 113881, ra: 23.062901, dec: 28.082789, mag: 2.44, bv: 1.655, spectral: 'M2II-IIIvar' },
                { name: 'Markab', designation: 'α Peg', hip: 113963, ra: 23.079348, dec: 15.205264, mag: 2.49, bv: -0.002, spectral: 'B9.5III' },
                { name: 'Biham', designation: 'θ Peg', hip: 109427, ra: 22.169996, dec: 6.197865, mag: 3.52, bv: 0.086, spectral: 'A2V' }
            ]
        },
        {
            id: 'ursa-minor', name: 'Малая Медведица', stars: [
                { name: 'Polaris', designation: 'α UMi', hip: 11767, ra: 2.529750, dec: 89.264109, mag: 1.97, bv: 0.636, spectral: 'F7:Ib-IIv SB', poleStar: true },
                { name: 'Kochab', designation: 'β UMi', hip: 72607, ra: 14.845105, dec: 74.155505, mag: 2.07, bv: 1.465, spectral: 'K4IIIvar' },
                { name: 'Pherkad', designation: 'γ UMi', hip: 75097, ra: 15.345483, dec: 71.834016, mag: 3.00, bv: 0.058, spectral: 'A3II-III' },
                { name: 'ζ UMi', designation: 'ζ UMi', hip: 77055, ra: 15.734299, dec: 77.794493, mag: 4.29, bv: 0.038, spectral: 'A3Vn' },
                { name: 'ε UMi', designation: 'ε UMi', hip: 82080, ra: 16.766159, dec: 82.037262, mag: 4.21, bv: 0.897, spectral: 'G5IIIvar' },
                { name: 'Yildun', designation: 'δ UMi', hip: 85822, ra: 17.536918, dec: 86.586460, mag: 4.35, bv: 0.021, spectral: 'A1Vn' },
                { name: '5 UMi', designation: '5 UMi', hip: 70692, ra: 14.458758, dec: 75.695993, mag: 4.25, bv: 1.431, spectral: 'K4III' }
            ]
        },
        {
            id: 'canis-major', name: 'Большой Пёс', stars: [
                { name: 'Furud', designation: 'ζ CMa', hip: 30122, ra: 6.338553, dec: -30.063367, mag: 3.02, bv: -0.160, spectral: 'B2.5V' },
                { name: 'Mirzam', designation: 'β CMa', hip: 30324, ra: 6.378329, dec: -17.955918, mag: 1.98, bv: -0.240, spectral: 'B1II/III' },
                { name: 'Sirius', designation: 'α CMa', hip: 32349, ra: 6.752481, dec: -16.716116, mag: -1.44, bv: 0.009, spectral: 'A0m...', brightest: true },
                { name: 'Adhara', designation: 'ε CMa', hip: 33579, ra: 6.977097, dec: -28.972084, mag: 1.50, bv: -0.211, spectral: 'B2II' },
                { name: 'Nganurganity', designation: 'σ CMa', hip: 33856, ra: 7.028652, dec: -27.934830, mag: 3.49, bv: 1.729, spectral: 'K4III' },
                { name: 'Omicron² CMa', designation: 'ο² CMa', hip: 33977, ra: 7.050409, dec: -23.833291, mag: 3.02, bv: -0.077, spectral: 'B3Ia' },
                { name: 'Muliphein', designation: 'γ CMa', hip: 34045, ra: 7.062637, dec: -15.633286, mag: 4.11, bv: -0.112, spectral: 'B8II' },
                { name: 'Wezen', designation: 'δ CMa', hip: 34444, ra: 7.139857, dec: -26.393200, mag: 1.83, bv: 0.671, spectral: 'F8Ia' },
                { name: 'Aludra', designation: 'η CMa', hip: 35904, ra: 7.401584, dec: -29.303104, mag: 2.45, bv: -0.083, spectral: 'B5Ia' }
            ]
        }
    ].map(item => Object.freeze({
        ...item,
        stars: Object.freeze(item.stars.map(star => Object.freeze(star)))
    })));
    const CONSTELLATION_LAYOUTS = STAR_CATALOG;

    const BV_COLOR_STOPS = Object.freeze([
        Object.freeze([-0.35, Object.freeze([0.60, 0.72, 1.00])]),
        Object.freeze([-0.15, Object.freeze([0.72, 0.82, 1.00])]),
        Object.freeze([0.00, Object.freeze([0.86, 0.91, 1.00])]),
        Object.freeze([0.30, Object.freeze([1.00, 0.96, 0.86])]),
        Object.freeze([0.65, Object.freeze([1.00, 0.86, 0.66])]),
        Object.freeze([1.00, Object.freeze([1.00, 0.70, 0.48])]),
        Object.freeze([1.50, Object.freeze([1.00, 0.51, 0.34])]),
        Object.freeze([2.00, Object.freeze([1.00, 0.38, 0.25])])
    ]);

    function getStarColorFromBv(bv) {
        const value = Number(bv);
        if (!Number.isFinite(value)) return [0.88, 0.92, 1.00];
        if (value <= BV_COLOR_STOPS[0][0]) return [...BV_COLOR_STOPS[0][1]];
        for (let index = 1; index < BV_COLOR_STOPS.length; index++) {
            const [upperBv, upperColor] = BV_COLOR_STOPS[index];
            const [lowerBv, lowerColor] = BV_COLOR_STOPS[index - 1];
            if (value <= upperBv) {
                const t = clamp((value - lowerBv) / (upperBv - lowerBv), 0, 1);
                return lowerColor.map((channel, channelIndex) =>
                    channel + (upperColor[channelIndex] - channel) * t
                );
            }
        }
        return [...BV_COLOR_STOPS[BV_COLOR_STOPS.length - 1][1]];
    }

    function getStarSizeFromMagnitude(magnitude) {
        const value = Number(magnitude);
        if (!Number.isFinite(value)) return 8;
        return clamp(6 + (4.5 - value) * 2.3, 6, 19);
    }

    function getStarBrightnessFromMagnitude(magnitude) {
        const value = Number(magnitude);
        if (!Number.isFinite(value)) return 0.9;
        return clamp(1.55 - (value + 1.44) * 0.13, 0.56, 1.55);
    }

    function projectConstellationStars(stars) {
        if (!Array.isArray(stars) || stars.length < 2 ||
            !stars.every(star => Number.isFinite(star.ra) &&
                Number.isFinite(star.dec) && star.dec >= -90 && star.dec <= 90)) return [];

        const vectors = stars.map(star => {
            const ra = star.ra * Math.PI / 12;
            const dec = star.dec * Math.PI / 180;
            const cosDec = Math.cos(dec);
            return [
                cosDec * Math.cos(ra),
                cosDec * Math.sin(ra),
                Math.sin(dec)
            ];
        });
        const center = [0, 1, 2].map(axis =>
            vectors.reduce((sum, vector) => sum + vector[axis], 0)
        );
        const centerLength = Math.hypot(...center);
        if (centerLength < 1e-8) return [];
        for (let axis = 0; axis < 3; axis++) center[axis] /= centerLength;

        const centerRa = Math.atan2(center[1], center[0]);
        const centerDec = Math.asin(clamp(center[2], -1, 1));
        const east = [-Math.sin(centerRa), Math.cos(centerRa), 0];
        const north = [
            -Math.sin(centerDec) * Math.cos(centerRa),
            -Math.sin(centerDec) * Math.sin(centerRa),
            Math.cos(centerDec)
        ];
        const projected = vectors.map((vector, index) => {
            const denominator = vector[0] * center[0] +
                vector[1] * center[1] + vector[2] * center[2];
            if (denominator <= 1e-5) return null;
            const x = (vector[0] * east[0] + vector[1] * east[1] +
                vector[2] * east[2]) / denominator;
            const z = (vector[0] * north[0] + vector[1] * north[1] +
                vector[2] * north[2]) / denominator;
            return { ...stars[index], x, z };
        });
        if (projected.some(item => !item)) return [];
        const maxExtent = Math.max(
            1e-6,
            ...projected.map(item => Math.max(Math.abs(item.x), Math.abs(item.z)))
        );
        return projected.map(item => ({
            ...item,
            x: item.x / maxExtent,
            z: item.z / maxExtent
        }));
    }


    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function smoothStep(edge0, edge1, value) {
        const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    function getEclipseVisibility(elapsedSeconds, eventPeriod, eventPhase = 0) {
        const values = [elapsedSeconds, eventPeriod, eventPhase];
        if (!values.every(Number.isFinite) || eventPeriod <= 0) return 1;
        const cycle = ((elapsedSeconds + eventPhase) % eventPeriod + eventPeriod) %
            eventPeriod / eventPeriod;
        const eclipse = 1 - smoothStep(0.027, 0.075, Math.abs(cycle - 0.5));
        return 1 - eclipse * 0.86;
    }


    function createRandom(seed) {
        let state = (Number(seed) >>> 0) || 0x9e3779b9;
        return function random() {
            state += 0x6D2B79F5;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randomBetween(random, min, max) {
        return min + (max - min) * random();
    }

    function getMapProgress(options = {}) {
        const {
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ
        } = options;
        const values = [targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ];
        if (!values.every(Number.isFinite)) return null;
        const progress = (value, start, end) => {
            const range = end - start;
            return range <= 1e-6 ? 0 : clamp((value - start) / range, 0, 1);
        };
        return {
            progressX: progress(targetX, startTargetX, endTargetX),
            progressY: progress(targetZ, startTargetZ, endTargetZ)
        };
    }

    function calculateLayerPosition(options = {}) {
        const {
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
            halfViewWidth, halfViewHeight, layerDepth, parallaxFactor,
            cameraHeight, cameraDepth
        } = options;
        const values = [
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
            halfViewWidth, halfViewHeight, layerDepth, parallaxFactor,
            cameraHeight, cameraDepth
        ];
        if (!values.every(Number.isFinite) || cameraHeight <= 0 ||
            halfViewWidth < 0 || halfViewHeight < 0 || parallaxFactor < 0) return null;
        const progress = getMapProgress(options);
        if (!progress) return null;
        const screenOffsetX = halfViewWidth * parallaxFactor * progress.progressX;
        const screenOffsetY = halfViewHeight * parallaxFactor * progress.progressY;
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        return {
            x: targetX + screenOffsetX,
            y: layerDepth,
            z: targetZ + (screenOffsetY * cameraDistance + layerDepth * cameraDepth) / cameraHeight,
            progressX: progress.progressX,
            progressY: progress.progressY,
            screenOffsetX,
            screenOffsetY
        };
    }

    function chooseColor(random) {
        const colors = [
            [0.91, 0.96, 1.00],
            [0.62, 0.80, 1.00],
            [1.00, 0.84, 0.58],
            [1.00, 0.68, 0.42]
        ];
        return colors[Math.floor(random() * colors.length)];
    }

    function createStarRecords(seed, halfViewWidth, halfViewDepth) {
        const random = createRandom(seed);
        const binaryStars = [];
        const eclipsingPairIndexes = [];
        while (eclipsingPairIndexes.length < CONFIG.eclipsingBinaryPairCount) {
            const pairIndex = Math.floor(random() * CONFIG.binaryPairCount);
            if (!eclipsingPairIndexes.includes(pairIndex)) eclipsingPairIndexes.push(pairIndex);
        }
        eclipsingPairIndexes.sort((a, b) => a - b);
        const eclipsingPairs = new Set(eclipsingPairIndexes);
        const coverageWidth = halfViewWidth * CONFIG.coverageScale;
        const coverageDepth = halfViewDepth * CONFIG.coverageScale;

        for (let pair = 0; pair < CONFIG.binaryPairCount; pair++) {
            const centerX = randomBetween(random, -coverageWidth, coverageWidth);
            const centerZ = randomBetween(random, -coverageDepth, coverageDepth);
            const angle = random() * Math.PI * 2;
            const separation = randomBetween(random, 4.5, 8.5);
            const dx = Math.cos(angle) * separation * 0.5;
            const dz = Math.sin(angle) * separation * 0.5;
            const firstColor = chooseColor(random);
            const secondColor = chooseColor(random);
            const isEclipsingPair = eclipsingPairs.has(pair);
            const eventPeriod = randomBetween(random, 38, 54);
            const eventPhase = randomBetween(random, 0, eventPeriod);
            binaryStars.push({
                x: centerX - dx, z: centerZ - dz, color: firstColor,
                size: randomBetween(random, 1.8, 2.8),
                brightness: randomBetween(random, 0.68, 0.94),
                phase: random() * Math.PI * 2,
                speed: randomBetween(random, 0.35, 0.85),
                twinkle: randomBetween(random, 0.19, 0.31),
                behavior: isEclipsingPair ? 5 : 1,
                eventPeriod,
                eventPhase
            });
            binaryStars.push({
                x: centerX + dx, z: centerZ + dz, color: secondColor,
                size: randomBetween(random, 1.7, 2.6),
                brightness: randomBetween(random, 0.62, 0.90),
                phase: random() * Math.PI * 2,
                speed: randomBetween(random, 0.35, 0.85),
                twinkle: randomBetween(random, 0.19, 0.31),
                behavior: 1,
                eventPeriod,
                eventPhase
            });
        }

        const clusterStars = [];
        const clusterDefinitions = [
            { name: 'Pleiades-like open cluster', cx: -0.60, cz: -0.28, count: 19, radius: 28 },
            { name: 'Beehive-like open cluster', cx: 0.62, cz: -0.18, count: 22, radius: 42 },
            { name: 'Double cluster north', cx: -0.14, cz: 0.60, count: 15, radius: 27 },
            { name: 'Double cluster south', cx: 0.14, cz: 0.60, count: 15, radius: 27 }
        ];
        for (const cluster of clusterDefinitions) {
            const centerX = cluster.cx * halfViewWidth;
            const centerZ = cluster.cz * halfViewDepth;
            for (let index = 0; index < cluster.count; index++) {
                const angle = random() * Math.PI * 2;
                const radius = Math.sqrt(random()) * cluster.radius;
                const color = chooseColor(random);
                clusterStars.push({
                    x: centerX + Math.cos(angle) * radius,
                    z: centerZ + Math.sin(angle) * radius,
                    color,
                    size: randomBetween(random, 1.3, 2.4),
                    brightness: randomBetween(random, 0.48, 0.88),
                    phase: random() * Math.PI * 2,
                    speed: randomBetween(random, 0.75, 1.45),
                    twinkle: randomBetween(random, 0.16, 0.28)
                });
            }
        }

        return { binaryStars, clusterStars, eclipsingPairIndexes };
    }

    function createStarGeometry(THREE, records, yOffset = 0.35) {
        const count = records.length;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const brightness = new Float32Array(count);
        const phases = new Float32Array(count);
        const speeds = new Float32Array(count);
        const twinkle = new Float32Array(count);
        const behaviors = new Float32Array(count);
        const eventPeriods = new Float32Array(count);
        const eventPhases = new Float32Array(count);
        const magnitudes = new Float32Array(count);
        const colorIndices = new Float32Array(count);
        const crossLengths = new Float32Array(count);
        const crossThicknesses = new Float32Array(count);
        const crossFlashStrengths = new Float32Array(count);

        for (let index = 0; index < count; index++) {
            const record = records[index];
            const offset = index * 3;
            positions[offset] = record.x;
            positions[offset + 1] = yOffset;
            positions[offset + 2] = record.z;
            colors[offset] = record.color[0];
            colors[offset + 1] = record.color[1];
            colors[offset + 2] = record.color[2];
            sizes[index] = record.size;
            brightness[index] = record.brightness;
            phases[index] = record.phase;
            speeds[index] = record.speed;
            twinkle[index] = record.twinkle;
            behaviors[index] = Number.isFinite(record.behavior) ? record.behavior : 1;
            eventPeriods[index] = Number.isFinite(record.eventPeriod) ? record.eventPeriod : 60;
            eventPhases[index] = Number.isFinite(record.eventPhase) ? record.eventPhase : 0;
            magnitudes[index] = Number.isFinite(record.mag) ? record.mag : 99;
            colorIndices[index] = Number.isFinite(record.bv) ? record.bv : 99;
            crossLengths[index] = Number.isFinite(record.crossLength) ? record.crossLength : 0.82;
            crossThicknesses[index] = Number.isFinite(record.crossThickness) ? record.crossThickness : 0.86;
            crossFlashStrengths[index] = Number.isFinite(record.crossFlashStrength)
                ? record.crossFlashStrength : 0;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1));
        geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
        geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));
        geometry.setAttribute('aBehavior', new THREE.BufferAttribute(behaviors, 1));
        geometry.setAttribute('aEventPeriod', new THREE.BufferAttribute(eventPeriods, 1));
        geometry.setAttribute('aEventPhase', new THREE.BufferAttribute(eventPhases, 1));
        geometry.setAttribute('aApparentMagnitude', new THREE.BufferAttribute(magnitudes, 1));
        geometry.setAttribute('aBvColorIndex', new THREE.BufferAttribute(colorIndices, 1));
        geometry.setAttribute('aCrossLength', new THREE.BufferAttribute(crossLengths, 1));
        geometry.setAttribute('aCrossThickness', new THREE.BufferAttribute(crossThicknesses, 1));
        geometry.setAttribute('aCrossFlashStrength', new THREE.BufferAttribute(crossFlashStrengths, 1));
        return geometry;
    }

    function createStarMaterial(THREE, crossStyle = false) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uPixelRatio: { value: 1 },
                uCrossStyle: { value: crossStyle ? 1 : 0 }
            },
            vertexShader: [
                'attribute vec3 aColor;',
                'attribute float aSize;',
                'attribute float aBrightness;',
                'attribute float aPhase;',
                'attribute float aSpeed;',
                'attribute float aTwinkle;',
                'attribute float aBehavior;',
                'attribute float aEventPeriod;',
                'attribute float aEventPhase;',
                'attribute float aCrossLength;',
                'attribute float aCrossThickness;',
                'attribute float aCrossFlashStrength;',
                'uniform float uTime;',
                'uniform float uPixelRatio;',
                'uniform float uCrossStyle;',
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'varying float vPulse;',
                'varying float vCrossLength;',
                'varying float vCrossThickness;',
                'varying float vCrossFlash;',
                'void main() {',
                '    float wave = 0.72 * sin(uTime * aSpeed + aPhase) +',
                '        0.28 * sin(uTime * aSpeed * 0.63 + aPhase * 1.71);',
                '    float pulse = clamp(1.0 + aTwinkle * wave, 0.42, 1.82);',
                '    float eventPeriod = max(aEventPeriod, 1.0);',
                '    float crossCycle = mod(uTime + aEventPhase, eventPeriod) / eventPeriod;',
                '    float crossFlashWindow = smoothstep(0.955, 0.965, crossCycle) *',
                '        (1.0 - smoothstep(0.975, 0.985, crossCycle));',
                '    vCrossFlash = crossFlashWindow * aCrossFlashStrength;',
                '    vCrossLength = aCrossLength;',
                '    vCrossThickness = aCrossThickness;',
                '    float eclipseCycle = mod(uTime + aEventPhase, eventPeriod) / eventPeriod;',
                '    float eclipseMask = step(4.5, aBehavior) * (1.0 - step(5.5, aBehavior));',
                '    float eclipseEnvelope = 1.0 - smoothstep(0.027, 0.075, abs(eclipseCycle - 0.5));',
                '    float eclipse = eclipseEnvelope * eclipseMask;',
                '    float visibility = 1.0 - eclipse * 0.86;',
                '    vColor = aColor;',
                '    vBrightness = aBrightness * pulse * visibility;',
                '    vPulse = pulse;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    gl_PointSize = max(4.0, aSize * uPixelRatio * (0.78 + 0.24 * pulse));',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uCrossStyle;',
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'varying float vPulse;',
                'varying float vCrossLength;',
                'varying float vCrossThickness;',
                'varying float vCrossFlash;',
                'void main() {',
                '    vec2 centered = gl_PointCoord - vec2(0.5);',
                '    float radius = length(centered) * 2.0;',
                '    float core = 1.0 - smoothstep(0.08, 0.55, radius);',
                '    float halo = exp(-radius * radius * (3.2 / max(0.6, vPulse))) * (0.14 + 0.18 * vPulse);',
                '    float rayLimit = mix(0.34, 0.42, clamp(vCrossLength, 0.0, 1.0));',
                '    float rayHalfWidth = mix(0.055, 0.075, clamp(vCrossThickness, 0.0, 1.0));',
                '    float horizontalEnd = 1.0 - smoothstep(rayLimit * 0.86, rayLimit, abs(centered.x));',
                '    float verticalEnd = 1.0 - smoothstep(rayLimit * 0.86, rayLimit, abs(centered.y));',
                '    float horizontalRay = (1.0 - smoothstep(rayHalfWidth * 0.62, rayHalfWidth, abs(centered.y))) * horizontalEnd;',
                '    float verticalRay = (1.0 - smoothstep(rayHalfWidth * 0.62, rayHalfWidth, abs(centered.x))) * verticalEnd;',
                '    float crossGlow = max(horizontalRay, verticalRay) * uCrossStyle;',
                '    float starAlpha = max(core, halo) * vBrightness;',
                '    float crossAlpha = crossGlow * vBrightness * (0.38 + 0.62 * vCrossFlash);',
                '    float alpha = clamp(max(starAlpha, crossAlpha), 0.0, 1.0);',
                '    gl_FragColor = vec4(vColor, alpha);',
                '}'
            ].join('\n'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthTest: true,
            depthWrite: false,
            toneMapped: false
        });
    }

    function buildConstellationGeometry(THREE, halfViewWidth, halfViewDepth) {
        const records = [];
        const columnCenters = [-0.82, -0.41, 0, 0.41, 0.82];
        const rowCenters = [-0.48, 0.48];
        const groupScale = Math.min(halfViewWidth * 0.185, halfViewDepth * 0.26);

        STAR_CATALOG.forEach((layout, layoutIndex) => {
            const row = Math.floor(layoutIndex / 5);
            const column = layoutIndex % 5;
            const centerX = columnCenters[column] * halfViewWidth;
            const centerZ = rowCenters[row] * halfViewDepth;
            const projectedStars = projectConstellationStars(layout.stars);

            projectedStars.forEach(star => {
                const isPolaris = Boolean(star.poleStar);
                const isSirius = Boolean(star.brightest);
                const idPhase = ((Number(star.hip) || layoutIndex * 29) % 97) / 97;
                records.push({
                    x: centerX + star.x * groupScale,
                    z: centerZ + star.z * groupScale,
                    color: getStarColorFromBv(star.bv),
                    size: getStarSizeFromMagnitude(star.mag) *
                        (isPolaris ? 1.18 : isSirius ? 1.12 : 1),
                    brightness: getStarBrightnessFromMagnitude(star.mag) *
                        (isPolaris ? 1.12 : isSirius ? 1.08 : 1),
                    phase: idPhase * Math.PI * 2,
                    speed: isPolaris ? 0.68 : 0.58 + ((Number(star.hip) || 0) % 9) * 0.105,
                    twinkle: isPolaris ? 0.48 : 0.34 + ((Number(star.hip) || 0) % 5) * 0.025,
                    eventPeriod: 22 + ((Number(star.hip) || 0) % 17),
                    eventPhase: (((Number(star.hip) || 0) * 7) % 31) / 31 *
                        (22 + ((Number(star.hip) || 0) % 17)),
                    crossLength: 0.68 + ((Number(star.hip) || 0) % 9) * 0.032,
                    crossThickness: 0.72 + ((Number(star.hip) || 0) % 7) * 0.04,
                    crossFlashStrength: 0.72,
                    mag: star.mag,
                    bv: star.bv,
                    spectral: star.spectral,
                    hip: star.hip,
                    name: star.name,
                    designation: star.designation,
                    poleStar: isPolaris,
                    brightest: isSirius
                });
            });
        });

        const starGeometry = createStarGeometry(THREE, records, 0.45);
        return {
            starGeometry,
            anchorCount: records.length,
            starRecords: records
        };
    }

    function create(THREE, parent, camera, options = {}) {
        if (!THREE || !parent || !camera) {
            throw new TypeError('BlackKnightSkyStructures.create requires THREE, parent and camera.');
        }
        if (!Array.isArray(options.grid) || options.grid.length === 0) {
            console.warn('[BlackKnightSkyStructures] Dungeon grid unavailable; sky structures skipped.');
            return Object.freeze({
                available: false, update() {}, setAnimationTime() {},
                setLayerVisible() { return false; }, dispose() {},
                getStatus: () => ({
                    available: false, binaryPairs: 0, eclipsingBinaryPairs: 0,
                    clusterStars: 0, constellations: 0
                })
            });
        }

        const tileSize = Math.max(1, Number(options.tileSize) || 64);
        const worldWidth = Math.max(0, ...options.grid.map(row => Array.isArray(row) ? row.length : 0)) * tileSize;
        const worldDepth = options.grid.length * tileSize;
        const cameraHeight = Math.max(1, Number(options.cameraHeight) || 900);
        const cameraDepth = Math.max(1, Number(options.cameraDepth) || 520);
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        const halfViewWidth = Math.max(1, Math.abs(camera.right - camera.left) * 0.5);
        const halfViewHeight = Math.max(1, Math.abs(camera.top - camera.bottom) * 0.5);
        const halfViewDepth = halfViewHeight * cameraDistance / cameraHeight;
        const minTargetX = halfViewWidth;
        const maxTargetX = Math.max(minTargetX, worldWidth - halfViewWidth);
        const minTargetZ = halfViewDepth;
        const maxTargetZ = Math.max(minTargetZ, worldDepth - halfViewDepth);
        const initialTarget = options.initialTarget || {};
        const startTargetX = clamp(
            Number.isFinite(initialTarget.x) ? initialTarget.x : worldWidth * 0.5,
            minTargetX, maxTargetX
        );
        const startTargetZ = clamp(
            Number.isFinite(initialTarget.z) ? initialTarget.z : worldDepth * 0.5,
            minTargetZ, maxTargetZ
        );
        const seed = Number.isFinite(options.seed) ? options.seed : 0x424b5354;
        const groups = [];
        const pointMaterials = [];
        const geometries = [];


        function addPointLayer(id, name, depth, parallax, records, renderOrder) {
            const group = new THREE.Group();
            group.name = 'Black Knight — ' + name;
            const geometry = createStarGeometry(THREE, records);
            const material = createStarMaterial(THREE);
            const points = new THREE.Points(geometry, material);
            points.name = name;
            points.renderOrder = renderOrder;
            points.frustumCulled = false;
            group.add(points);
            parent.add(group);
            groups.push({ id, group, depth, parallax });
            pointMaterials.push(material);
            geometries.push(geometry);
        }

        const records = createStarRecords(
            (seed ^ 0x5A17B1A2) >>> 0,
            halfViewWidth,
            halfViewDepth
        );
        addPointLayer(
            'binaries',
            'Binary star pairs behind the Moon',
            CONFIG.binaryDepth,
            CONFIG.binaryParallax,
            records.binaryStars,
            -1140
        );
        addPointLayer(
            'clusters',
            'Compact star clusters',
            CONFIG.clusterDepth,
            CONFIG.clusterParallax,
            records.clusterStars,
            -1130
        );

        const constellationGroup = new THREE.Group();
        constellationGroup.name = 'Black Knight — recognizable constellation guides';
        const constellation = buildConstellationGeometry(THREE, halfViewWidth, halfViewDepth);
        const constellationStarsMaterial = createStarMaterial(THREE, true);
        const constellationStars = new THREE.Points(constellation.starGeometry, constellationStarsMaterial);
        constellationStars.name = 'Constellation anchor stars';
        constellationStars.renderOrder = -1120;
        constellationStars.frustumCulled = false;
        constellationGroup.add(constellationStars);
        parent.add(constellationGroup);
        groups.push({
            id: 'constellations',
            group: constellationGroup,
            depth: CONFIG.constellationDepth,
            parallax: CONFIG.constellationParallax
        });
        geometries.push(constellation.starGeometry);
        pointMaterials.push(constellationStarsMaterial);

        let disposed = false;

        function setAnimationTime(timestampMs) {
            const value = Number(timestampMs);
            if (!Number.isFinite(value)) return;
            const timeSeconds = Math.max(0, value) / 1000;
            for (const material of pointMaterials) {
                material.uniforms.uTime.value = timeSeconds;
            }
        }

        function update(cameraTargetX, cameraTargetZ, deltaMs = 0, pixelRatio = 1) {
            if (disposed) return;
            const targetX = Number(cameraTargetX);
            const targetZ = Number(cameraTargetZ);
            if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;
            const halfWidth = Math.abs(camera.right - camera.left) * 0.5;
            const halfHeight = Math.abs(camera.top - camera.bottom) * 0.5;
            const viewDepth = halfHeight * cameraDistance / cameraHeight;
            const endTargetX = Math.max(halfWidth, worldWidth - halfWidth);
            const endTargetZ = Math.max(viewDepth, worldDepth - viewDepth);
            const safePixelRatio = clamp(
                Number.isFinite(pixelRatio) ? pixelRatio : 1, 0.5, 3
            );

            for (const item of groups) {
                const position = calculateLayerPosition({
                    targetX,
                    targetZ,
                    startTargetX,
                    startTargetZ,
                    endTargetX,
                    endTargetZ,
                    halfViewWidth: halfWidth,
                    halfViewHeight: halfHeight,
                    layerDepth: item.depth,
                    parallaxFactor: item.parallax,
                    cameraHeight,
                    cameraDepth
                });
                if (position) item.group.position.set(position.x, position.y, position.z);
            }
            for (const material of pointMaterials) {
                material.uniforms.uPixelRatio.value = safePixelRatio;
            }
        }

        function setLayerVisible(layerId, enabled) {
            const key = String(layerId);
            if (disposed) return false;
            const layer = groups.find(item => item.id === key);
            if (!layer) return false;
            layer.group.visible = Boolean(enabled);
            return true;
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            for (const item of groups) parent.remove(item.group);
            for (const geometry of geometries) geometry.dispose();
            for (const material of pointMaterials) material.dispose();
        }

        return Object.freeze({
            available: true,
            update,
            setAnimationTime,
            setLayerVisible,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                binaryPairs: CONFIG.binaryPairCount,
                eclipsingBinaryPairs: records.eclipsingPairIndexes.length,
                binaryStars: records.binaryStars.length,
                clusterStars: records.clusterStars.length,
                constellations: STAR_CATALOG.length,
                constellationAnchors: constellation.anchorCount,
                catalogStars: constellation.anchorCount,
                polarisIncluded: constellation.starRecords.some(star => star.poleStar),
                siriusIncluded: constellation.starRecords.some(star => star.brightest)
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        STAR_CATALOG,
        CONSTELLATION_LAYOUTS,
        getStarColorFromBv,
        getStarSizeFromMagnitude,
        getStarBrightnessFromMagnitude,
        projectConstellationStars,
        createRandom,
        getMapProgress,
        calculateLayerPosition,
        createStarRecords,
        getEclipseVisibility,
        create
    });
    root.BlackKnightSkyStructures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
