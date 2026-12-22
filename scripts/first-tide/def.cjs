// FIRST TIDE: the scene, as a def for the core repo's scripts/author-templates.cjs (its header is the
// schema). build.cjs feeds it in, then swaps the meshes named in SHAPES for the shapes in geo.cjs.
const path = require('path');
const core = path.resolve(process.env.CORE_REPO || path.join(__dirname, '../../../core'));
const { graphBuilder } = require(path.join(core, 'scripts/templates/_builders.cjs'));
const { LETTERS, rulesSource } = require('./gen-rules.cjs');
const facts = require('./facts.json');

const PI = Math.PI;
const SX = -260; // the sea set stands far behind the dunes, never in view from the beach
const SURF = 6.4;
const INK = '#f6efe2', SOFT = '#c9d6df', GLOW = '#ffd9a0', CARD = 'rgba(12, 24, 44, 0.86)', LINE = 'rgba(255, 217, 160, 0.28)';

/** a mesh whose geometry build.cjs replaces */
const SHAPES = {};
const shape = (name, geo, extra = {}) => { SHAPES[name] = geo; return { type: 'box', name, size: [0.1, 0.1, 0.1], color: 0xffffff, roughness: 0.9, ...extra }; };

// ---- shader documents: one GLSL expression each, on the shared clock (`a` = seconds)
const WP = '(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz)';
const surface = (taps, speed = 1, knob = '') => {
	const nodes = [{ id: 't', type: 'time', position: { x: 0, y: 0 }, data: { speed } }, { id: 's', type: 'surface', position: { x: 640, y: 80 }, data: {} }];
	const edges = [];
	Object.entries(taps).forEach(([tap, [type, expression]], i) => {
		nodes.push({ id: tap, type: 'glsl', position: { x: 260, y: i * 170 }, data: { type, expression: expression.replace(/WP/g, WP) } });
		edges.push({ id: 'e-t-' + tap, source: 't', sourceHandle: 'out', target: tap, targetHandle: 'a' }, { id: 'e-' + tap + '-s', source: tap, sourceHandle: 'out', target: 's', targetHandle: tap });
	});
	// a number the graph can write (`b` in the expressions): Set Shader Uniform
	if (knob) {
		nodes.push({ id: knob, type: 'float', position: { x: 0, y: 200 }, data: { value: 0 } });
		for (const tap of Object.keys(taps)) edges.push({ id: 'e-' + knob + '-' + tap, source: knob, sourceHandle: 'out', target: tap, targetHandle: 'b' });
	}
	return { nodes, edges, domain: 'surface', backend: 'inject', changedAt: 0 };
};
const caustic = (s) => `pow(0.5 + 0.5 * sin(WP.x * ${s} + sin(WP.z * ${s} * 1.31 + a * 0.6) * 1.7 + a * 0.5) * cos(WP.z * ${s} * 0.9 - sin(WP.x * ${s} * 1.17 - a * 0.45) * 1.6), 4.0)`;
/** metres behind the edge of the wave that is running up the sand now */
const TIDE = '(WP.x - (10.9 - 1.0 * sin(a * 0.55) + 0.24 * sin(WP.z * 0.7) + 0.1 * sin(WP.z * 2.3 + a * 0.4)))';
/** 0 on dry sand, 1 where the last waves reached */
const WET = 'smoothstep(8.9, 10.6, WP.x + 0.35 * sin(WP.z * 0.7) + 0.15 * sin(WP.z * 2.1))';
const D = '(normalize(WP - vec3(0.0, 1.0, 0.0)))';
/** a row of pressed commas along the crawl, `off` metres from this line */
const mark = (off, phase) => `exp(-95.0 * (${off}) * (${off})) * (0.5 + 0.5 * sin(WP.x * 13.2 + ${phase})) * (0.5 + 0.5 * sin(WP.x * 13.2 + ${phase}))`;
const shaders = {
	// first light: a warm band low over the sea (+x), night still overhead and behind
	'Sky at first light': surface({
		albedo: ['vec3', 'vec3(0.0)'],
		emissive: ['vec3', `(mix(mix(vec3(0.72, 0.3, 0.17), vec3(0.36, 0.2, 0.33), smoothstep(0.0, 0.16, DD.y)), mix(vec3(0.11, 0.13, 0.31), vec3(0.006, 0.012, 0.055), smoothstep(0.2, 0.62, DD.y)), smoothstep(0.05, 0.34, DD.y)) * (0.3 + 0.7 * smoothstep(-0.8, 0.75, DD.x - DD.z * 0.35)) + vec3(0.5, 0.2, 0.05) * pow(max(0.0, dot(DD, normalize(vec3(0.84, 0.02, -0.54)))), 7.0) + vec3(0.2, 0.08, 0.06) * smoothstep(0.52, 0.8, 0.5 + 0.5 * sin(DD.z * 5.0 + sin(DD.y * 42.0 + DD.z * 7.0) * 0.9 + a * 0.008)) * smoothstep(0.03, 0.09, DD.y) * smoothstep(0.24, 0.12, DD.y) * smoothstep(-0.1, 0.9, DD.x))`.replace(/DD/g, D)]
	}),
	'Sea backdrop': surface({
		albedo: ['vec3', 'vec3(0.0)'],
		emissive: ['vec3', `mix(mix(vec3(0.006, 0.05, 0.12), vec3(0.02, 0.2, 0.32), smoothstep(-3.0, 3.2, WP.y)), vec3(0.22, 0.62, 0.62), smoothstep(2.6, 8.5, WP.y)) + vec3(0.03, 0.09, 0.09) * smoothstep(0.35, 1.0, sin(WP.x * 0.55 + WP.y * 0.16 + a * 0.05) * sin(WP.x * 0.23 - a * 0.07)) * smoothstep(-1.0, 7.0, WP.y)`]
	}),
	'Sea surface': surface({ albedo: ['vec3', 'vec3(0.0)'], emissive: ['vec3', `mix(vec3(0.2, 0.62, 0.64), vec3(1.0, 0.97, 0.84), ${caustic('1.1')} * 0.85) * mix(1.0, 0.8, smoothstep(2.0, 15.0, abs(WP.z)))`] }),
	Seabed: surface({ emissive: ['vec3', `vec3(0.1, 0.3, 0.3) * ${caustic('2.1')} + vec3(0.0, 0.035, 0.06)`] }),
	'Sun shafts': surface({ albedo: ['vec3', 'vec3(0.0)'], emissive: ['vec3', 'vec3(0.75, 0.95, 0.85)'], opacity: ['float', '0.24 * vColor.r * smoothstep(-0.5, 6.0, WP.y) * (0.6 + 0.4 * sin(a * 0.4 + floor(WP.x * 0.42) * 2.1))'] }),
	// wind ripples and a little glitter where it is dry; dark, smooth and shining where the sea has been
	Sand: surface({
		albedo: ['vec3', `vColor.rgb * mix(1.0 + 0.2 * sin(WP.x * 10.0 + sin(WP.z * 1.9) * 1.7 + sin(WP.z * 0.6 + WP.x * 0.8) * 2.2) * smoothstep(0.35, 1.1, abs(WP.z)) + 0.16 * (fract(sin(dot(floor(WP.xz * 70.0), vec2(12.99, 78.23))) * 43758.5) - 0.5), 1.05, ${WET}) * vec3(1.12, 1.16, 1.3)`],
		roughness: ['float', `mix(0.95, 0.38, ${WET})`],
		emissive: ['vec3', `vec3(0.46, 0.27, 0.27) * ${WET} * pow(1.0 - clamp(normalize(cameraPosition - WP).y, 0.0, 1.0), 3.0) * 0.55`]
	}),
	// the crawl: a comma each side for every stroke and a soft drag between, only where it has been
	'Turtle tracks': surface({
		albedo: ['vec3', 'vec3(0.13, 0.075, 0.075)'],
		opacity: ['float', `0.9 * smoothstep(b - 0.15, b - 0.55, WP.x) * smoothstep(0.7, 1.1, WP.x) * (${mark('WP.z - 0.4 - 0.1 * sin(WP.x * 6.6)', '0.0')} + ${mark('WP.z + 0.4 + 0.1 * sin(WP.x * 6.6 + 3.14)', '3.14')} + 0.42 * exp(-34.0 * WP.z * WP.z))`]
	}, 1, 'reach'),
	// each wave: a bright broken line of foam, and behind it a thin film the sand shows through
	Swash: surface({
		albedo: ['vec3', `mix(vec3(0.34, 0.42, 0.55), vec3(1.0, 0.96, 0.92), exp(-3.0 * max(0.0, ${TIDE})))`],
		opacity: ['float', `smoothstep(0.0, 0.05, ${TIDE}) * (0.1 + 0.8 * exp(-4.5 * max(0.0, ${TIDE})) * (0.62 + 0.38 * sin(WP.x * 19.0 + sin(WP.z * 13.0) * 2.0) * sin(WP.z * 17.0 + sin(WP.x * 11.0) * 2.0)))`]
	})
};

// ---- the turtle: seven parts, posed by the scripts
const arm = (name, pos, mirror) => ({ type: 'group', name, pos, children: [shape(name + ' arm', 'arm', { roughness: 0.55, ...(mirror ? { rot: [0, PI, 0] } : {}) }), flip(name + ' hand', 'flipperFront', [0, 0, mirror ? -0.14 : 0.14], mirror)] });
const flip = (name, geo, pos, mirror) => ({ type: 'group', name, pos, children: [shape(name + ' blade', geo, { roughness: 0.55, side: 'double', ...(mirror ? { scale: [1, 1, -1] } : {}) })] });
const eye = (side) => [
	{ type: 'sphere', name: 'Eye ' + side, r: 0.031, pos: [0.055, 0.03, side * 0.079], color: 0x0b1216, roughness: 0.12 },
	{ type: 'sphere', name: 'Eye light ' + side, r: 0.0095, pos: [0.074, 0.045, side * 0.101], color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2, shadow: false }
];
const turtle = {
	type: 'group', name: 'Turtle', pos: [0, 0.06, 0],
	children: [
		shape('Shell', 'shell', { roughness: 0.42 }),
		{ type: 'group', name: 'Turtle head', pos: [0.4, 0.035, 0], children: [shape('Head', 'head', { roughness: 0.5 }), { type: 'capsule', name: 'Neck', r: 0.062, h: 0.12, pos: [-0.1, -0.02, 0], rot: [0, 0, PI / 2 - 0.2], color: 0xb9b49c, roughness: 0.7 }, ...eye(1), ...eye(-1)] },
		arm('Flipper front left', [0.2, -0.005, -0.2], true),
		arm('Flipper front right', [0.2, -0.005, 0.2], false),
		flip('Flipper back left', 'flipperBack', [-0.25, -0.02, -0.14], true),
		flip('Flipper back right', 'flipperBack', [-0.25, -0.02, 0.14], false)
	]
};

const whole = (i, x, z, y, r) => ({ type: 'sphere', name: 'Egg ' + i, r: 0.2, scale: [1, 1.08, 1], pos: [x, y, z], rot: [r, 0, r * 0.7], color: 0xf1e7d6, roughness: 0.62 });
const kelpAt = (i, x, z, s, y) => ({ ...shape('Kelp ' + i, 'kelp', { side: 'double', roughness: 0.7 }), pos: [SX + x, y, z], scale: s });
const coralAt = (i, x, z, s, y, turn) => ({ ...shape('Coral ' + i, 'coral', { roughness: 0.75 }), pos: [SX + x, y, z], scale: s, rot: [0, turn, 0] });

const objects = [
	// ---- the beach at first light
	shape('Sand', 'sand', { roughness: 0.96 }),
	{ ...shape('Swash', 'swash', { roughness: 0.25, opacity: 0.9, shadow: false }), pos: [0, 0.014, 0] },
	{ ...shape('Turtle tracks', 'tracks', { roughness: 1, opacity: 0.9, shadow: false }), pos: [0, 0.006, 0] },
	shape('Beach grass', 'grass', { side: 'double', shadow: false }),
	shape('Pebbles', 'pebbles', { roughness: 0.7 }),
	shape('Sky at first light', 'sky', { side: 'double', shadow: false }),
	{ ...shape('Stars', 'stars', { emissive: 0xffffff, emissiveIntensity: 1.6, side: 'double', shadow: false }) },
	{ type: 'sphere', name: 'Moon', r: 3.4, pos: [70, 47, -62], color: 0xfff3dc, emissive: 0xffe9c4, emissiveIntensity: 1.15, shadow: false },
	{ type: 'box', name: 'Sea', size: [130, 6, 190], pos: [73.5, -4, 0], color: 0x1c4a63, shadow: false, water: { preset: 'ocean', shape: 'plane', waves: { amplitude: 0.1, wavelength: 9, speed: 0.6 }, look: { shallowColor: '#5f9fae', deepColor: '#0b2440', clarity: 3, foam: 0.35 } } },
	{ type: 'cylinder', name: 'Driftwood', r: 0.09, r2: 0.13, h: 2.6, pos: [5.6, -0.28, -4.6], rot: [0.12, 0.5, PI / 2 - 0.08], color: 0x9a8a78, roughness: 0.95 },
	{ type: 'cylinder', name: 'Driftwood branch', r: 0.03, r2: 0.05, h: 0.8, pos: [6.1, -0.12, -4.75], rot: [-0.5, 0, -0.7], color: 0x9a8a78, roughness: 0.95 },
	{ type: 'dodecahedron', name: 'Rock one', r: 0.85, scale: [1.3, 0.8, 1], pos: [9.4, -0.75, 5.2], rot: [0.2, 0.5, 0.1], color: 0x6c6a72, flatShading: true, roughness: 0.9 },
	{ type: 'dodecahedron', name: 'Rock two', r: 0.5, scale: [1.2, 0.8, 1], pos: [10.5, -0.9, 4.1], rot: [0.6, 0.1, 0.4], color: 0x77747a, flatShading: true, roughness: 0.9 },
	{ type: 'dodecahedron', name: 'Rock three', r: 1.1, scale: [1.2, 0.7, 1.1], pos: [11.3, -1.05, -7.2], rot: [0.2, 1.5, 0.3], color: 0x65636c, flatShading: true, roughness: 0.9 },
	// the nest
	whole(1, -0.34, -0.36, -0.14, 0.3), whole(2, -0.5, 0.12, -0.15, -0.4), whole(3, -0.16, 0.44, -0.17, 0.6), whole(4, 0.24, -0.46, -0.18, -0.2), whole(5, 0.36, 0.36, -0.2, 0.9),
	{ ...shape('Hatching egg top', 'eggTop', { side: 'double', roughness: 0.6 }), pos: [0, 0.09, 0] },
	{ ...shape('Hatching egg', 'eggLow', { side: 'double', roughness: 0.6 }), pos: [0, 0.09, 0] },
	turtle,
	// ---- under the surface
	{ ...shape('Seabed', 'seabed', { shadow: false }), pos: [SX, 0, 0] },
	{ type: 'plane', name: 'Sea backdrop', size: [90, 34], pos: [SX, 5, -16.5], color: 0x0a2c44, shadow: false },
	{ type: 'plane', name: 'Sea surface', size: [90, 34], pos: [SX, SURF, 0], rot: [PI / 2, 0, 0], color: 0x3f9aa0, side: 'double', shadow: false },
	{ ...shape('Sun shafts', 'shafts', { opacity: 0.2, side: 'double', shadow: false }), pos: [SX, 0, 0] },
	{ ...shape('Bubbles', 'bubbles', { emissive: 0x9fdfe6, emissiveIntensity: 0.5, opacity: 0.55, roughness: 0.1, shadow: false }), pos: [SX, 0, 0] },
	kelpAt(1, -2.2, -3.2, 1.15, -0.2), kelpAt(2, 2.4, -4.6, 1.4, -0.3), kelpAt(3, 6.4, -2.9, 0.9, -0.3), kelpAt(4, 10.2, -5.2, 1.5, -0.9), kelpAt(5, 14.6, -4.8, 1.2, -1.2),
	coralAt(1, 0.4, -2.1, 1.3, 0, 0), coralAt(2, 4.2, -2.4, 1.6, -0.1, 1), coralAt(3, 8.6, -2.3, 1.2, -0.3, 2), coralAt(4, 3.1, 0.7, 0.8, -0.1, 3), coralAt(5, 12.8, -3.2, 1.7, -0.7, 4),
	{ type: 'dodecahedron', name: 'Sea rock one', r: 0.9, scale: [1.4, 0.8, 1], pos: [SX + 1.6, 0, -3.6], rot: [0.3, 0.4, 0], color: 0x3f6f7a, flatShading: true, shadow: false },
	{ type: 'dodecahedron', name: 'Sea rock two', r: 1.3, scale: [1.3, 0.7, 1], pos: [SX + 7.6, -0.2, -4.4], rot: [0.1, 1.4, 0.2], color: 0x3a6673, flatShading: true, shadow: false },
	{ ...shape('Fish', 'fish', { roughness: 0.35, side: 'double', shadow: false }), pos: [SX, 3, -3] },
	{ ...shape('Drifting seaweed', 'weed', { side: 'double', roughness: 0.6, shadow: false }), pos: [SX + 17.5, SURF - 0.7, -4.6], scale: 1.9 },
	{ ...shape('Drifting seaweed two', 'weed', { side: 'double', roughness: 0.6, shadow: false }), pos: [SX + 25.8, SURF - 0.7, -4.2], scale: 2.1, rot: [0, 2, 0] },
	{ type: 'camera', name: 'Game camera', pos: [-1.6, 1.05, 1.5], lookAt: [0.15, 0.1, 0], fov: 46 }
];

// ---- the Main graph
const { N, E, B, T, S, G, done } = graphBuilder();
const num = (...names) => names.map((name) => ({ name, type: 'number', value: 0 }));
B('rules', 'First Tide rules', rulesSource(), 0, 0);

// keys, taps and buttons in
LETTERS.forEach((l, i) => {
	// a short pulse, so a double letter (KEEP) typed fast is two presses
	N('key' + l, 'keypress', 'Key ' + l, -760 + (i % 3) * 170, i * 60, { code: 'Key' + l, edge: 'down', pulse: 0.06, action: 'Type ' + l });
	E('key' + l, 'rules', 'k' + l);
});
const press = (id, element, inputs) => { N(id, 'hudbutton', 'Button ' + element, -1000, 0, { element }); for (const i of inputs) E(id, 'rules', i); };
press('bStart', 'start-btn', ['begin']);
press('bAgain', 'again-btn', ['begin']);
press('bCont', 'cont-btn', ['cont']);
['A', 'B', 'C', 'D'].forEach((l) => press('bTap' + l, 'tap' + l, ['tap' + l]));
press('bSwTap', 'sw-tap', ['swTap']);
press('bSwVoice', 'sw-voice', ['swVoice']);
press('bSwMusic', 'sw-music', ['swMusic']);
press('bSwVoice2', 'sw-voice2', ['swVoice']);
press('bSwMusic2', 'sw-music2', ['swMusic']);
N('gPlaying', 'setgamestate', 'Start', 300, -420, { state: 'playing', outcome: '', reset: false });
E('bStart', 'gPlaying', 'trigger'); E('bAgain', 'gPlaying', 'trigger');
N('gOver', 'setgamestate', 'Show the end card', 300, -340, { state: 'over', outcome: 'open sea', reset: false });
E('rules', 'gOver', 'trigger', 'finished');
N('arrive', 'onplaystart', 'On Play start', -560, -300, { who: 'session' });
E('arrive', 'rules', 'arrive');
N('arriveMe', 'onplaystart', 'I press Play', -560, -400, { who: 'me' });
N('look', 'setcamera', 'Look through the game camera', -300, -400, { camera: 'Game camera' });
E('arriveMe', 'look', 'trigger');
for (const st of ['menu', 'playing', 'over']) N('cam-' + st, 'gamestart', 'Camera: ' + st, -300, -320, { camera: 'Game camera', state: st });

// words out
const words = { letter: 'letter', coming: 'coming', word: 'wordLine', hint: 'hint', place: 'place', tapA: 'a', tapB: 'b', tapC: 'c', tapD: 'd', 'fact-title': 'factTitle', 'fact-text': 'factText', 'fact-source': 'factSource', 'sw-voice': 'voiceLabel', 'sw-music': 'musicLabel', 'sw-voice2': 'voiceLabel', 'sw-music2': 'musicLabel', 'sw-tap': 'tapLabel' };
Object.entries(words).forEach(([element, out], i) => { N('w-' + element, 'hudtext', 'HUD ' + element, 620, i * 90, { element, format: '' }); E('rules', 'w-' + element, 'format', out); });
N('w-bar', 'hudbar', 'HUD progress', 620, -90, { element: 'progress', min: 0, max: 100 });
E('rules', 'w-bar', 'value', 'bar');
const shows = { letter: 'showKey', coming: 'showKey', 'key-card': 'showKey', word: 'showWord', 'word-card': 'showWord', hint: 'showPlay', tapA: 'showTap', tapB: 'showTap', tapC: 'showTap', tapD: 'showTap', 'fact-card': 'showFact', 'fact-title': 'showFact', 'fact-text': 'showFact', 'fact-source': 'showFact', 'cont-btn': 'showFact', 'sw-tap': 'showPlay' };
Object.entries(shows).forEach(([element, out], i) => { N('v-' + element, 'hudvisible', 'Show ' + element, 840, i * 90, { element, action: 'hide' }); E('rules', 'v-' + element, 'visible', out); });

// ---- motion: one script works out the turtle, small ones pose each part
S('motion', 'Where the turtle is', `// the same easing as moveTo() in the rules: from, to, since, for how long
const ease = (f, t, at, d) => { const p = clamp((time - at) / Math.max(0.01, d), 0, 1); return f + (t - f) * (1 - (1 - p) * (1 - p)); };
const S = (p) => { const k = clamp(p, 0, 1); return k * k * (3 - 2 * k); };
const x = ease(inputs.fx, inputs.tx, inputs.t0, inputs.dur);
const cam = ease(inputs.cf, inputs.ct, inputs.c0, inputs.cd);
const out = inputs.hatched > 0 ? S((time - inputs.hatched - 0.35) / 1.9) : 0;
const w = time - inputs.wrongAt;
const no = inputs.wrongAt > 0 && w < 1.4 ? Math.sin(w * 15) * Math.exp(-w * 3.4) * 0.16 : 0;
return { x, cam, out, no };`, num('fx', 'tx', 't0', 'dur', 'cf', 'ct', 'c0', 'cd', 'hatched', 'wrongAt'), num('x', 'cam', 'out', 'no'), 300, 0);
for (const k of ['fx', 'tx', 't0', 'dur', 'cf', 'ct', 'c0', 'cd', 'hatched', 'wrongAt']) E('rules', 'motion', k, k);
/** an effect script on one object @param {string} id @param {string[]} fromMotion @param {string[]} fromRules */
const pose = (id, name, target, code, fromMotion, fromRules, y) => {
	S(id, name, code, num(...fromMotion, ...fromRules), [], 1100, y);
	for (const k of fromMotion) E('motion', id, k, k);
	for (const k of fromRules) E('rules', id, k, k);
	N('o-' + id, 'objectselector', target, 1360, y, { selected: target });
	E(id, 'o-' + id);
};
pose('pTurtle', 'Turtle', 'Turtle', `const { x, out, no, stage } = inputs;
if (stage < 1.5) {
	object.visible = out > 0;
	const g = x * 6.6;
	object.position.set(x, (x < 1 ? 0 : -0.088 * (x - 1)) + 0.075 - (1 - out) * 0.06 + Math.abs(Math.sin(g)) * 0.03 + Math.sin(out * Math.PI) * 0.2, 0);
	object.rotation.set(Math.sin(g) * 0.06, Math.sin(g) * 0.1 + no, (x > 1 ? -0.088 : 0) + Math.sin(out * Math.PI) * 0.5);
	object.scale.setScalar(0.5 + 0.5 * out);
} else {
	const g = x * 2.6 + time * 1.5;
	object.position.set(${SX} + x, 2.75 + Math.sin(time * 0.8) * 0.09 + Math.sin(g) * 0.03, Math.sin(x * 0.5) * 0.25);
	object.rotation.set(Math.sin(time * 0.6) * 0.09 + 0.16, no + Math.cos(x * 0.5) * -0.06, 0.05 + Math.sin(g + 0.8) * 0.06);
	object.scale.setScalar(1);
}`, ['x', 'out', 'no'], ['stage'], 0);
pose('pHead', 'Head', 'Turtle head', `const { x, no, out, stage } = inputs;
// on the sand the head is up, and now and then it looks round at you
const land = stage < 1.5 ? out : 0, glance = Math.max(0, Math.sin(time * 0.5)) ** 2;
object.rotation.set(0, no * 1.6 + Math.sin(time * 0.7) * 0.09 - land * (0.3 + glance * 0.45), Math.sin(time * 1.1) * 0.05 + (stage < 1.5 ? 0.16 : 0.02));
object.position.x = base.pos[0] + land * 0.035 - (1 - out) * (stage < 1.5 ? 0.1 : 0);
object.position.y = base.pos[1] + land * 0.075;`, ['x', 'no', 'out'], ['stage'], 150);
const flipCode = (side, front) => `const { x, stage } = inputs;
const crawl = Math.sin(x * 6.6 + ${front === side > 0 ? 0 : PI.toFixed(4)});
const swim = Math.sin(x * 2.6 + time * 1.5${front ? '' : ' + 1.2'});
const rest = Math.sin(time * 1.2 + ${side}) * 0.04;
if (stage < 1.5) object.rotation.set(${side} * (${front ? 0.02 : 0.1} + rest - Math.max(0, crawl) * 0.42), ${side} * (${front ? 0.5 : -0.45} + crawl * ${front ? 0.6 : 0.45}), ${front ? 0.3 : 0.4});
else object.rotation.set(${side} * (0.12 + swim * ${front ? 0.72 : 0.22}), ${side} * (${front ? 0.28 : -0.7} + swim * ${front ? -0.3 : 0.12}), ${front ? 'swim * 0.18' : '0'});`;
[['front left', -1, true], ['front right', 1, true], ['back left', -1, false], ['back right', 1, false]].forEach(([n, side, front], i) =>
	pose('pFlip' + i, 'Flipper ' + n, 'Flipper ' + n, flipCode(side, front), ['x'], ['stage'], 300 + i * 150));
// the hand bends after the arm: pressed down and back on the push, trailing on the way forward
[['front left', -1], ['front right', 1]].forEach(([n, side], i) => pose('pHand' + i, 'Hand ' + n, 'Flipper ' + n + ' hand', `const { x, stage } = inputs;
const crawl = Math.sin(x * 6.6 - 0.9 + ${side > 0 ? 0 : PI.toFixed(4)}), swim = Math.sin(x * 2.6 + time * 1.5 - 0.8);
if (stage < 1.5) object.rotation.set(${side} * (0.2 - Math.max(0, crawl) * 0.5), ${side} * (-0.35 + crawl * 0.4), 0.18 + crawl * 0.25);
else object.rotation.set(${side} * swim * 0.5, ${side} * -0.18, swim * 0.2);`, ['x'], ['stage'], 2700 + i * 150));
pose('pEggTop', 'Egg, top half', 'Hatching egg top', `const { cracks, crackAt, hatched } = inputs;
const d = time - crackAt, k = crackAt > 0 && d < 1.2 ? Math.sin(d * 34) * Math.exp(-d * 5) : 0;
const breathe = Math.sin(time * 1.7) * 0.012;
if (hatched > 0) {
	const p = clamp((time - hatched - 0.1) / 1.0, 0, 1);
	object.position.set(-0.3 * p, base.pos[1] + 0.05 + Math.sin(p * Math.PI) * 0.5 - 0.16 * p, 0.95 * p);
	object.rotation.set(1.5 * p, 0.4 * p, 2.5 * p);
} else {
	object.position.y = base.pos[1] + cracks * 0.013;
	object.rotation.set(k * 0.13 + breathe + cracks * 0.015, 0, k * 0.1 - cracks * 0.02);
}`, [], ['cracks', 'crackAt', 'hatched'], 900);
pose('pEggLow', 'Egg, lower half', 'Hatching egg', `const { crackAt, hatched } = inputs;
const d = time - crackAt, k = crackAt > 0 && d < 1.2 ? Math.sin(d * 34) * Math.exp(-d * 5) : 0;
const p = hatched > 0 ? clamp((time - hatched - 0.3) / 1.2, 0, 1) : 0;
object.position.set(-0.3 * p, base.pos[1] - 0.05 * p, -0.08 * p);
object.rotation.set(k * 0.07, 0, k * 0.06 + 0.75 * p);`, [], ['crackAt', 'hatched'], 1050);
pose('pCamera', 'Camera', 'Game camera', `const { cam, stage, near, hatched, talk, talkAt } = inputs;
const S = (p) => { const k = clamp(p, 0, 1); return k * k * (3 - 2 * k); };
let p, q;
if (stage < 1.5) {
	// from the nest to a walk beside the turtle: its face in view, the light over the sea ahead of it
	const b = hatched > 0 ? S((time - hatched - 1.2) / 4.5) : 0, y = cam < 1 ? 0 : -0.088 * (cam - 1);
	const s = Math.sin(time * 0.25) * 0.05, n = near > 0 ? S((time - near) / 2.6) : 0;
	p = [lerp(lerp(-2.7, -1.7, n), cam - 2.05, b), lerp(lerp(0.8, 0.8, n), y + 0.84, b) + s * 0.4, lerp(lerp(2.9, 2.3, n), 2.95, b) + s];
	q = [lerp(lerp(0.3, 0.05, n), cam + 0.18, b), lerp(lerp(0.4, -0.2, n), y - 0.03, b), lerp(lerp(-0.3, 0, n), 0, b)];
} else {
	// at the end it looks lower, so the turtle swims on above the card
	const s = Math.sin(time * 0.3) * 0.08, e = talk === 4 ? S((time - talkAt) / 3) : 0;
	p = [${SX} + cam + 0.4, 2.97 + s, 3.6 + e * 0.6];
	q = [${SX} + cam + 0.03, 2.42 + s * 0.5 - e * 1.42, 0];
}
const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
const h = Math.atan2(-dx, -dz) / 2, v = Math.atan2(dy, Math.hypot(dx, dz)) / 2;
object.position.set(p[0], p[1], p[2]);
object.quaternion.set(Math.cos(h) * Math.sin(v), Math.sin(h) * Math.cos(v), -Math.sin(h) * Math.sin(v), Math.cos(h) * Math.cos(v));`, ['cam'], ['stage', 'near', 'hatched', 'talk', 'talkAt'], 1200);
// the backdrop, the surface and the bubbles go along with the camera, so the sea has no end
for (const [i, name] of ['Sea backdrop', 'Sea surface', 'Bubbles'].entries())
	pose('pAlong' + i, name + ' goes along', name, i === 2 ? `object.position.x = ${SX} + Math.round(inputs.cam / 4) * 4;\nobject.position.y = Math.sin(time * 0.35) * 0.5;` : `object.position.x = ${SX} + inputs.cam;`, ['cam'], [], 1350 + i * 150);
pose('pFish', 'Fish pass by', 'Fish', `const t = (time * 0.42 + inputs.cam * 0.55) % 24;\nobject.position.set(${SX} + inputs.cam + 11 - t, 3.5 + Math.sin(time * 0.4) * 0.35, -3.6 + Math.sin(time * 0.23) * 0.7);\nobject.rotation.set(0, Math.PI + Math.sin(time * 1.1) * 0.06, 0);`, ['cam'], [], 1800);
for (let i = 1; i <= 5; i++) pose('pKelp' + i, 'Kelp sways', 'Kelp ' + i, `object.rotation.z = Math.sin(time * 0.5 + ${i * 1.7}) * 0.09;\nobject.rotation.x = Math.cos(time * 0.37 + ${i}) * 0.05;`, [], [], 1950 + i * 150);

// the tracks end where the turtle is
N('reach', 'setuniform', 'Tracks reach the turtle', 1100, 2600, { uniform: 'u_reach_value', value: 0 });
E('motion', 'reach', 'value', 'x');
N('o-reach', 'objectselector', 'Turtle tracks', 1360, 2600, { selected: 'Turtle tracks' });
E('reach', 'o-reach');

// ---- sound: every clip sits on the camera, so distance never changes it
S('mix', 'The mix', `// how loud each sound is right now; the music steps back while a fact is read
const { stage, since, hatched, talk, talkAt, voice, music, letter } = inputs;
const on = clamp((time - since) / 3, 0, 1);
const say = (n) => (talk === n && voice ? 0.95 : 0);
const reading = talk > 0 && voice ? clamp((time - talkAt) / 0.8, 0, 1) * (1 - clamp((time - talkAt - 14) / 3, 0, 1)) : 0;
return { waves: stage < 1.5 ? 0.42 * (1 - 0.4 * reading) : 0.42 * Math.max(0, 1 - on * 3), under: stage < 1.5 ? 0 : 0.34 * on, music: music * 0.3 * (1 - 0.55 * reading), one: say(1), two: say(2), three: say(3), four: say(4) };`,
	num('stage', 'since', 'talk', 'talkAt', 'voice', 'music'), num('waves', 'under', 'music', 'one', 'two', 'three', 'four'), 300, 600);
for (const k of ['stage', 'since', 'talk', 'talkAt', 'voice', 'music']) E('rules', 'mix', k, k);
N('ears', 'objectselector', 'Sounds play at the camera', 1360, 2900, { selected: 'Game camera' });
const sound = (id, key, label, data, trigger, vol) => {
	N('s-' + id, 'sound', label, 1100, 2900, { hash: '$sound:' + key, file: key + '.mp3', volume: 0.5, radius: 50, rolloff: 0, loop: false, playing: false, ...data });
	E('s-' + id, 'ears');
	if (trigger) E('rules', 's-' + id, 'trigger', trigger);
	if (vol) E('mix', 's-' + id, 'volume', vol);
};
sound('waves', 'waves', 'Waves', { loop: true, playing: true, volume: 0 }, '', 'waves');
sound('under', 'under', 'Under water', { loop: true, playing: true, volume: 0 }, '', 'under');
sound('music', 'music', 'Music', { loop: true, playing: true, volume: 0 }, '', 'music');
for (let i = 0; i < 5; i++) sound('note' + i, 'note' + i, 'Right key, note ' + (i + 1), { volume: 0.3 }, 'good' + i);
sound('slide', 'slide', 'Slide back', { volume: 0.4 }, 'bad');
sound('crack', 'crack', 'Egg cracks', { volume: 0.55 }, 'cracked');
sound('word', 'word', 'Word done', { volume: 0.32 }, 'wordDone');
sound('splash', 'splash', 'Into the water', { volume: 0.5 }, 'dive');
Object.entries(facts).forEach(([k, f], i) => sound('voice-' + k, 'voice-' + k, 'Read aloud: ' + f.title, { volume: 0, caption: f.title }, 'say' + k[0].toUpperCase() + k.slice(1), ['one', 'two', 'three', 'four'][i]));
N('flash', 'screenflash', 'Under the surface', 620, -260, { color: '#0a2c44', strength: 1, seconds: 2.6, who: 'everyone', vibrate: false });
N('flashWait', 'delay', 'As the turtle goes under', 420, -260, { seconds: 1.8 });
E('rules', 'flashWait', 'trigger', 'dive'); E('flashWait', 'flash', 'trigger');

T('n-read', 'First Tide: read me first', 'Type the letters to take a hatchling from the nest to the open sea. **First Tide rules** is the whole game: letters, words, checkpoints, facts. The keys on the left go into it; its outputs write the HUD, move the turtle and play the sounds. Words, step and slide sizes are its params.', -60, -300, { w: 340, h: 200, color: 'blue' });
T('n-link', 'The charity link', 'The end card keeps a place for a charity link: the HUD elements `donate-place` and `donate-text`, which now say to look up a sea turtle group near you. A HUD button cannot open a web page yet, so put the address there as text, or use Send to Page when the game is embedded.', 340, -300, { w: 340, h: 170, color: 'pink' });

// the graph opens as a few cards round the rules; double-click a group to see inside
const main = done();
const pick = (re) => main.nodes.filter((n) => re.test(n.id) && n.type !== 'group' && n.type !== 'note').map((n) => n.id);
G('g-keys', 'Letter keys', pick(/^key[A-Z]$/), -420, -40);
G('g-buttons', 'Buttons and switches', pick(/^b(Start|Again|Cont|Tap|Sw)/), -420, 160);
G('g-game', 'Start, end and camera', pick(/^(gPlaying|gOver|arrive|arriveMe|look|cam-.*)$/), -420, 360);
G('g-words', 'HUD: words', pick(/^w-/), 480, -40);
G('g-shows', 'HUD: what is shown', pick(/^v-/), 480, 160);
G('g-motion', 'Motion', pick(/^(motion|p[A-Z].*|o-.*|reach)$/), 480, 360);
G('g-sound', 'Sound', pick(/^(mix|ears|s-.*|flash|flashWait)$/), 480, 560);

// ---- the HUD: all of it fits a phone held upright (390 px)
const text = (id, anchor, x, y, w, h, label, style = {}, extra = {}) => ({ id, kind: 'text', anchor, x, y, w, h, z: 2, label, style: { color: INK, align: 'center', size: 15, ...style }, ...extra });
const panel = (id, anchor, x, y, w, h, style = {}) => ({ id, kind: 'panel', anchor, x, y, w, h, z: 1, label: '', style: { bg: CARD, radius: 22, border: LINE, ...style } });
const button = (id, anchor, x, y, w, h, label, style = {}) => ({ id, kind: 'button', anchor, x, y, w, h, z: 3, label, enabled: true, style: { size: 17, weight: '600', align: 'center', bg: '#f0b46c', color: '#1b2436', border: '#ffd9a0', radius: 16, ...style } });
const quiet = { size: 13, weight: '500', bg: 'rgba(12, 24, 44, 0.62)', color: SOFT, border: LINE, radius: 14 };
const TAP = { size: 34, weight: '700', bg: 'rgba(246, 239, 226, 0.94)', color: '#1b2436', border: '#ffd9a0', radius: 20 };
const screens = [
	{
		id: 'menu', name: 'Menu', showWhile: 'menu', input: 'menu',
		elements: [
			text('title', 'top-center', 0, 92, 360, 64, 'First Tide', { size: 52, weight: '600', color: '#fff4e0' }),
			text('subtitle', 'top-center', 0, 160, 330, 50, 'A baby turtle, a quiet beach and a long way to swim. One letter is one step.', { size: 17, color: '#f4e3cc' }, { wrap: true }),
			button('start-btn', 'bottom-center', 0, 122, 240, 58, 'Begin', { size: 20 }),
			text('menu-hint', 'bottom-center', 0, 78, 350, 34, 'Type, or tap the letters. There is no timer.', { size: 13, color: '#e8dccb' }, { wrap: true }),
			button('sw-voice2', 'bottom-center', -66, 28, 124, 40, 'Voice: on', quiet),
			button('sw-music2', 'bottom-center', 66, 28, 124, 40, 'Music: on', quiet)
		]
	},
	{
		id: 'play', name: 'Play', showWhile: 'playing', input: 'menu',
		elements: [
			// Enter and Space press the first button that shows: Keep going on a fact, else the harmless switch
			button('cont-btn', 'bottom-center', 0, 80, 190, 48, 'Keep going'),
			button('sw-tap', 'bottom-center', 0, 20, 116, 36, 'Tap letters: on', { ...quiet, size: 12 }),
			text('place', 'top-center', 0, 58, 340, 24, '', { size: 14, weight: '500', color: '#fbeedb' }),
			{ id: 'progress', kind: 'bar', anchor: 'top-center', x: 0, y: 86, w: 240, h: 7, z: 2, label: '', min: 0, max: 100, value: 0, style: { color: GLOW, bg: 'rgba(12, 24, 44, 0.5)', radius: 4 } },
			panel('key-card', 'bottom-center', 0, 176, 116, 106, { radius: 26 }),
			text('letter', 'bottom-center', 0, 196, 116, 78, '', { size: 62, weight: '700', color: '#fff4e0' }),
			text('coming', 'bottom-center', 0, 180, 116, 18, '', { size: 13, weight: '500', color: '#9fb3c8' }),
			panel('word-card', 'bottom-center', 0, 180, 340, 92, { radius: 26 }),
			{ id: 'word', kind: 'richtext', anchor: 'bottom-center', x: 0, y: 198, w: 340, h: 60, z: 2, label: '', style: { size: 42, weight: '600', color: '#fff4e0', align: 'center' } },
			text('hint', 'bottom-center', 0, 149, 350, 24, '', { size: 15, color: '#fbeedb' }),
			...['A', 'B', 'C', 'D'].map((l, i) => button('tap' + l, 'bottom-center', -132 + i * 88, 66, 80, 78, '', TAP)),
			button('sw-voice', 'bottom-center', -112, 20, 100, 36, 'Voice: on', quiet),
			button('sw-music', 'bottom-center', 112, 20, 100, 36, 'Music: on', quiet),
			panel('fact-card', 'bottom-center', 0, 66, 356, 256),
			text('fact-title', 'bottom-center', 0, 276, 320, 34, '', { size: 21, weight: '600', color: GLOW }),
			text('fact-text', 'bottom-center', 0, 160, 316, 114, '', { size: 17, color: INK }, { wrap: true }),
			text('fact-source', 'bottom-center', 0, 136, 320, 20, '', { size: 12, color: '#9fb3c8' })
		]
	},
	{
		id: 'end', name: 'End card', showWhile: 'over', input: 'menu',
		elements: [
			panel('end-card', 'bottom-center', 0, 16, 360, 440),
			text('end-title', 'bottom-center', 0, 408, 330, 34, facts.home.title, { size: 22, weight: '600', color: GLOW }),
			text('end-text', 'bottom-center', 0, 338, 316, 66, facts.home.text, { size: 16 }, { wrap: true }),
			text('end-source', 'bottom-center', 0, 316, 320, 18, 'Source: ' + facts.home.source, { size: 12, color: '#9fb3c8' }),
			text('help-title', 'bottom-center', 0, 270, 320, 28, 'Help save real turtles', { size: 19, weight: '600' }),
			text('help-text', 'bottom-center', 0, 206, 316, 60, 'On a nesting beach: turn off or shield lights, fill in holes, flatten sandcastles and keep your distance.', { size: 14, color: SOFT }, { wrap: true }),
			// THE PLACE FOR A LINK: these two elements. Once a charity is chosen, put its name and address in
			// donate-text (or a button here when the app can open a web page). The game itself takes no money.
			panel('donate-place', 'bottom-center', 0, 138, 316, 58, { bg: 'rgba(240, 180, 108, 0.12)', border: '#f0b46c', radius: 14 }),
			text('donate-text', 'bottom-center', 0, 140, 296, 54, 'To do more, look up a sea turtle group near you. This game takes no money.', { size: 14, color: GLOW }, { wrap: true }),
			button('again-btn', 'bottom-center', 0, 74, 220, 50, 'Hatch again'),
			text('end-facts', 'bottom-center', 0, 26, 330, 38, 'Facts: fisheries.noaa.gov/species/green-turtle and /loggerhead-turtle', { size: 12, color: '#9fb3c8' }, { wrap: true })
		]
	}
];

const sounds = ['waves', 'under', 'music', 'note0', 'note1', 'note2', 'note3', 'note4', 'slide', 'crack', 'word', 'splash', ...Object.keys(facts).map((k) => 'voice-' + k)].map((key) => ({ key, name: key + '.mp3', file: path.join(__dirname, 'audio', key + '.mp3') }));

module.exports = {
	SHAPES,
	/** drawn at their own colour whatever the distance */
	NO_FOG: ['Sky at first light', 'Stars', 'Moon', 'Sea backdrop', 'Sea surface', 'Sun shafts'],
	def: {
		kind: 'game',
		slug: 'first-tide',
		title: 'First Tide',
		description: 'A calm typing game. Type the right letters and a baby turtle hatches, crawls down the beach at first light and swims out to the open sea; a wrong key only lets it slide back a little. True facts on the way, read aloud. No timer. Tap the letters on a phone.',
		author: 'theprototype',
		license: 'CC0-1.0',
		tags: ['typing', 'calm', 'learning', 'touch'],
		env: {
			preset: 'custom', base: 'sunset', exposure: 1.05,
			background: { top: '#0c1838', bottom: '#f0a582' },
			fog: { color: '#c08a86', near: 26, far: 150 },
			sun: { color: '#ffc999', intensity: 3.3, dir: [0.82, 0.32, 0.3] },
			hemi: { sky: '#6f8cf0', ground: '#5a3f4a', intensity: 0.95 }
		},
		physics: { ground: { enabled: false }, play: { interaction: 'off', walker: false, simOnPlay: false, cursor: 'free', banner: { mode: 'hide' } } },
		post: {
			enabled: true, changedAt: 0,
			effects: [
				{ id: 'tone', kind: 'tonemapping', enabled: true, params: { mode: 'AGX' } },
				{ id: 'bloom', kind: 'bloom', enabled: true, params: { intensity: 0.55, luminanceThreshold: 0.95 } },
				{ id: 'aa', kind: 'smaa', enabled: true, params: {} }
			]
		},
		view: { pos: [-3.6, 2.6, 4.2], target: [2.2, 0, 0] },
		thumb: { camera: 'Game camera' },
		objects,
		graphs: { scene: main },
		shaders,
		sounds,
		hud: { scene: { active: '', changedAt: 0, screens } }
	}
};
