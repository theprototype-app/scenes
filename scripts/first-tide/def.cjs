// FIRST TIDE: the scene, as a def for the core repo's scripts/author-templates.cjs (its header is the
// schema). build.cjs feeds it in, then swaps the meshes named in SHAPES for the shapes in geo.cjs.
const path = require('path');
const core = path.resolve(process.env.CORE_REPO || path.join(__dirname, '../../../core'));
const { graphBuilder } = require(path.join(core, 'scripts/templates/_builders.cjs'));
const THREE = require(path.join(core, 'node_modules/three'));
const { LETTERS, EASY, SEA_ONE, SEA_TWO, STEP, SLIP, NEST, BEACH, WORDS, GLIDE, language, dice, code } = require('./logic.cjs');
const facts = require('./facts.json');
// LANGS=1: the same game with a language button on the title: English, Spanish, Russian, Chinese (langs.cjs)
const MULTI = process.env.LANGS === '1';
const { LANGS, words: W, letters: RU, keys: RU_KEYS, easy: EASY_RU, ui: UI, gloss: GLOSS } = require('./langs.cjs');
const BASE = MULTI ? RU.length : 26;

const factsIn = (j) => (j ? require('./facts-' + LANGS[j].id + '.json') : facts);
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
const arm = (name, pos, mirror) => ({ type: 'group', name, pos, children: [shape(name + ' arm', 'arm', { roughness: 0.55, ...(mirror ? { rot: [0, PI, 0] } : {}) }), { ...flip(name + ' hand', 'flipperFront', [0, 0, mirror ? -0.14 : 0.14], mirror), rot: [mirror ? -0.2 : 0.2, mirror ? 0.35 : -0.35, 0.18] }] });
const flip = (name, geo, pos, mirror) => ({ type: 'group', name, pos, children: [shape(name + ' blade', geo, { roughness: 0.55, side: 'double', ...(mirror ? { scale: [1, 1, -1] } : {}) })] });
const eye = (side) => [
	{ type: 'sphere', name: 'Eye ' + side, r: 0.031, pos: [0.055, 0.03, side * 0.079], color: 0x0b1216, roughness: 0.12 },
	{ type: 'sphere', name: 'Eye light ' + side, r: 0.0095, pos: [0.074, 0.045, side * 0.101], color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2, shadow: false }
];
/** the whole animal; there are two, one on the sand and one in the sea, so neither has to change its act */
const turtle = (tag, extra, head, front, back) => {
	const named = (o) => (SHAPES[o.name] && (SHAPES[o.name + tag] = SHAPES[o.name]), { ...o, name: o.name + tag, ...(o.children ? { children: o.children.map(named) } : {}) });
	const all = named({
		type: 'group', name: 'Turtle', children: [
			shape('Shell', 'shell', { roughness: 0.42 }),
			{ type: 'group', name: 'Turtle head', ...head, children: [shape('Head', 'head', { roughness: 0.5 }), { type: 'capsule', name: 'Neck', r: 0.062, h: 0.12, pos: [-0.1, -0.02, 0], rot: [0, 0, PI / 2 - 0.2], color: 0xb9b49c, roughness: 0.7 }, ...eye(1), ...eye(-1)] },
			{ ...arm('Flipper front left', [0.2, -0.005, -0.2], true), rot: front.map((v, i) => (i < 2 ? -v : v)) },
			{ ...arm('Flipper front right', [0.2, -0.005, 0.2], false), rot: front },
			{ ...flip('Flipper back left', 'flipperBack', [-0.25, -0.02, -0.14], true), rot: back.map((v, i) => (i < 2 ? -v : v)) },
			{ ...flip('Flipper back right', 'flipperBack', [-0.25, -0.02, 0.14], false), rot: back }
		]
	});
	return { ...all, ...extra };
};
/** a view: where a camera (or a place it goes to) stands and looks */
const view = (pos, to) => {
	const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...pos), new THREE.Vector3(...to), new THREE.Vector3(0, 1, 0)));
	const e = new THREE.Euler().setFromQuaternion(q);
	return { pos, rot: [e.x, e.y, e.z] };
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
	turtle('', { pos: [0, 0.015, 0], scale: 0.5 }, { pos: [0.435, 0.11, 0], rot: [0, -0.36, 0.16] }, [0.02, 0.5, 0.3], [0.1, -0.45, 0.4]),
	// ---- under the surface
	turtle(' at sea', { pos: [SX, 2.75, 0], rot: [0.14, 0, 0.05] }, { pos: [0.4, 0.035, 0], rot: [0, 0, 0.02] }, [0.12, 0.28, 0], [0.12, -0.7, 0]),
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
	// ---- cameras. The beach camera starts at the menu's view, goes in to the nest, then walks beside the
	// turtle; the two places it goes to are empties, the second one carried along by a dolly
	{ type: 'camera', name: 'Game camera', pos: [-2.7, 0.8, 2.9], lookAt: [0.3, 0.4, -0.3], fov: 46 },
	{ type: 'empty', name: 'Nest view', ...view([-1.7, 0.8, 2.3], [0.05, -0.2, 0]) },
	{ type: 'group', name: 'Camera dolly', pos: [0, 0, 0], children: [{ type: 'empty', name: 'Walk view', ...view([-2.05, 0.84, 2.95], [0.18, -0.03, 0]) }] },
	{ type: 'camera', name: 'Sea camera', pos: [SX + 0.4, 2.97, 3.6], lookAt: [SX + 0.03, 2.42, 0], fov: 46 }
];

// ---- the Main graph
const builder = graphBuilder();
const { N, E, T, G } = builder;
const say_ = language(builder);
const { wire, M, C, B, any, every, sum, pick, V, set, when, table, say, count, later, vars } = say_;

// what comes in
const node = (id, output) => [id, output];
const button = (element, label = element) => node(N('b-' + element, 'hudbutton', 'Button ' + label, -1000, 0, { element }));
const bStart = button('start-btn'), bAgain = button('again-btn'), bCont = button('cont-btn'), bNew = button('new-btn'), bBack = button('back-btn');
const arrive = node(N('arrive', 'onplaystart', 'On Play start', -560, -300, { who: 'session' }));
const arriveMe = node(N('arriveMe', 'onplaystart', 'I press Play', -560, -400, { who: 'me' }));
// every way back to the title (Restart in the app's menu, leaving Play) ends in the state `menu`
const toMenu = node(N('toMenu', 'ongamestate', 'Back at the title', -560, -200, { state: 'menu', edge: 'enter', pulse: 0.3 }));
const paused = node(N('paused', 'ongamestate', 'Paused', -560, -100, { state: 'paused', edge: 'enter', pulse: 0.3 })), unpaused = node(N('unpaused', 'ongamestate', 'Goes on', -560, 0, { state: 'paused', edge: 'exit', pulse: 0.3 }));
const start = [bStart, bAgain, bNew], home = [arrive, toMenu], fresh = [...start, ...home];
N('gResume', 'setgamestate', 'Continue', 300, -500, { state: 'playing', outcome: '', reset: false });
wire(bBack, 'gResume', 'trigger');
N('gPlaying', 'setgamestate', 'Start', 300, -420, { state: 'playing', outcome: '', reset: false });
wire(start, 'gPlaying', 'trigger');
// moves are timed on the game's own clock: it stands still in a pause, and reads the same in the rules (which the app
// runs on real time) and in the motion (which it runs on time without pauses). 0 at the title, from 0 again on Begin
const clock = node(N('clock', 'gametime', 'Game time', 100, 0, { read: 'elapsed', length: 60 }));
const wall = node(N('wall', 'time', 'Clock', 100, 60, { mode: 't', rate: 1 })); // for the seed and for what never stops

// the switches; a real key puts the big tap buttons away
const keys = LETTERS.map((l) => node(N('key' + l, 'keypress', 'Key ' + l, -760, 0, { code: 'Key' + l, edge: 'down', pulse: 20, action: 'Type ' + l }))); // a pulse longer than anyone holds a key: a held key is one press
const latch = (name, buttons, more = {}) => { const id = N('is-' + name, 'latch', 'Switch: ' + name, -300, 700, { initial: true, perPlay: true, ...more }); wire(buttons, id, 'toggle'); return node(id); };
const tapOn = latch('tap', [button('sw-tap')]), voice = latch('voice', [button('sw-voice'), button('sw-voice2'), button('sw-voice3')]), music = latch('music', [button('sw-music'), button('sw-music2'), button('sw-music3')]);
wire(keys, 'is-tap', 'reset');

// ---- the language: 0 English, 1 Spanish, 2 Russian, 3 Chinese; kept on this device
const lg = MULTI ? node(N('lang', 'storedvalue', 'Language', -300, 1100, { key: 'ft-language', output: 'number', fallback: 0 })) : 0;
/** one value for each language @param {any[]} list en, es, ru, zh */
const byLang = (list, label) => (MULTI ? table(lg, list.map((v) => (Array.isArray(v) ? v : typeof v === 'string' ? say(v) : count(v, String(v)))), label) : list[0]);
const isRu = MULTI ? C.eq(lg, 2, 'Russian') : 0, isZh = MULTI ? C.eq(lg, 3, 'Chinese') : 0;
if (MULTI) {
	N('keepLang', 'storevalue', 'Keep the language', 300, 1100, { key: 'ft-language', mode: 'set', value: 0 });
	wire(button('lang-btn'), 'keepLang', 'trigger'); wire(M.mod(M.add(lg, 1), LANGS.length), 'keepLang', 'value');
}
const nLetters = MULTI ? pick(isRu, RU.length, 26) : 26, half = MULTI ? pick(isRu, RU.length / 2, 13) : 13;
const wordCode = (w) => { const abc = /[А-Я]/.test(w) ? RU : LETTERS; return [...w].reduce((t, c, i) => t + abc.indexOf(c) * BASE ** i, 0); };

// ---- the rules (logic.cjs says how they work)
const ph = V('ph'), k = V('k'), ok = V('ok', 2), sd = V('sd'), press = V('press'), presses = V('presses');
const fx = V('fx'), tx = V('tx'), t0 = V('t0'), du = V('du', 1), right = V('right'), wrong = V('wrong'), pz = V('pz'); // pz: 1 while the pause screen is up
const at = (n) => C.eq(ph, n, 'phase ' + n);
const is1 = at(1), is2 = at(2), is25 = at(2.5), is3 = at(3), is35 = at(3.5), is4 = at(4), is6 = at(6), is7 = at(7), is75 = at(7.5), is8 = at(8), is9 = at(9), isHome = at(10);
const isOut = C.gte(ph, 2, 'out of the egg'), isSea = C.gte(ph, 6.5, 'at sea'), typing = C.eq(M.mod(ph, 2), 1, 'a letter is asked for');

/** letter number `i` of the stretch: 0 is A */
const seed = M.add(M.mul(ph, 77), sd), kSeed = M.add(k, seed);
const digit = (word, i) => M.mod(M.floor(M.div(word, M.pow(BASE, i))), BASE);
const hatchWord = byLang(W.map((w) => wordCode(w.hatch)), 'the word that hatches');
const single = (i) => {
	const odd = M.mod(i, 2), r = dice(say_, M.add(i, seed), 0); // odd and even places draw from two halves of the keys, so no letter comes twice running
	const row = (n) => { const en = wordCode(EASY.slice(n, n + 7)); return MULTI ? pick(isRu, wordCode(EASY_RU.slice(n, n + 7)), en) : en; };
	const easy = digit(pick(odd, row(7), row(0)), M.floor(M.mul(r, 7)));
	const all = M.add(M.mul(M.floor(M.mul(r, half)), 2), odd);
	return pick(is1, digit(hatchWord, i), pick(is3, easy, all));
};
const size = pick(is9, 5, 4), nWord = M.floor(M.div(k, size)), inWord = M.mod(k, size);
const wordNo = M.mod(M.add(M.mul(nWord, 3), M.floor(M.mod(sd, 10))), 10); // three on each time: five words of ten, none twice
const wordAt = MULTI ? M.add(M.mul(lg, 10), wordNo) : wordNo;
const listOf = (which) => (MULTI ? W : W.slice(0, 1)).flatMap((w) => w[which]);
const word = pick(is9, table(wordAt, listOf('two').map((w) => count(wordCode(w), w)), 'word, second swim'), table(wordAt, listOf('one').map((w) => count(wordCode(w), w)), 'word, first swim'));
const want = pick(C.gte(ph, 7), digit(word, inWord), single(k));
// the four tap letters: the right one in slot `slot`, three others round it
const slot = M.floor(M.mul(dice(say_, kSeed, 1.7), 4));
const other = [1, 9, 17].map((from, i) => M.mod(sum(want, from, M.floor(M.mul(dice(say_, kSeed, 3.1 + i), 8))), nLetters));
const four = [0, 1, 2, 3].map((i) => pick(C.eq(slot, i), want, i === 0 ? other[0] : i === 3 ? other[2] : pick(C.lt(slot, i), other[i - 1], other[i])));

// a press: which letter, and one more
N('snapshot', 'setvariable', 'Snapshot: every value as it was', 1500, 0, { name: 'ft_snapshot', op: 'set', scope: 'shared', value: 0 });
LETTERS.forEach((l, i) => set(keys[i], { press: MULTI ? pick(isRu, RU_KEYS['Key' + l], i) : i }, 'Key ' + l));
// Russian has more letters than A to Z has keys: the keys beside them count in Russian only
const moreKeys = MULTI ? Object.keys(RU_KEYS).filter((c) => !/^Key/.test(c)).map((c) => { const k1 = when(B.and(isRu, node(N('key' + c, 'keypress', 'Key ' + c, -760, 0, { code: c, edge: 'down', pulse: 20, action: 'Type ' + RU[RU_KEYS[c]] }))), 'Russian key').on; set(k1, { press: RU_KEYS[c] }, 'Key ' + c); return k1; }) : [];
if (MULTI) wire(moreKeys, 'is-tap', 'reset');
const taps = ['A', 'B', 'C', 'D'].map((l) => button('tap' + l));
taps.forEach((t, i) => set(t, { press: four[i] }, 'Tap ' + (i + 1)));
N('count', 'setvariable', 'One more press', 1500, 40, { name: 'ft_presses', op: 'add', scope: 'shared', value: 1 });
wire([...keys, ...moreKeys, ...taps], 'count', 'trigger');
const pressed = when(M.mod(presses, 2), 'A press'), PRESS = [pressed.on, pressed.off];

/** the way from `from` to `to`: fast at first, then slowing down */
const left = M.sub(1, M.clamp(M.div(M.sub(clock, t0), du), 1)), x = M.sub(tx, M.mul(M.sub(tx, fx), M.mul(left, left)));
/** a move, for `set`: from wherever the turtle is now */
const move = (to, seconds) => ({ fx: x, tx: to, t0: clock, du: seconds });

const live = B.and(typing, C.eq(pz, 0)); // a key pressed behind the pause screen counts for nothing
const good = B.and(live, C.eq(press, want)), bad = B.and(live, B.not(good, null));
const done = M.add(k, good), sandy = any(is3, C.eq(ph, 5)), wet = B.and(typing, C.gt(ph, 6));
const goal = pick(is3, NEST + BEACH, NEST + BEACH * 2), sandCp = pick(is3, NEST, NEST + BEACH);
const seaCp = M.add(M.mul(nWord, GLIDE), pick(is9, WORDS * GLIDE, 0));
const sandTo = pick(good, M.min(goal, M.add(tx, STEP)), M.max(sandCp, M.sub(tx, SLIP)));
const lastLetter = C.eq(M.add(inWord, 1), size), seaTo = pick(good, M.add(seaCp, M.mul(GLIDE, M.add(M.mul(M.div(M.add(inWord, 1), size), 0.75), M.mul(lastLetter, 0.25)))), M.max(seaCp, M.sub(tx, SLIP)));
const to = pick(sandy, sandTo, pick(wet, seaTo, tx));
const over = B.and(live, any(B.and(is1, C.gte(done, 5)), B.and(sandy, C.gte(to, M.sub(goal, 0.01))), B.and(wet, C.gte(done, M.mul(size, WORDS)))));
const moving = B.and(live, B.not(is1, null));
set(PRESS, {
	ok: pick(typing, pick(C.eq(pz, 0), good, ok), 3), right: M.add(right, good), wrong: M.add(wrong, bad),
	fx: pick(moving, x, fx), tx: pick(live, to, tx), t0: pick(moving, clock, t0), du: pick(moving, pick(good, pick(B.and(wet, lastLetter), 1.3, 0.7), 0.9), du),
	k: done, ph: pick(over, M.add(ph, pick(B.or(is3, is7), 0.5, 1)), ph)
}, 'Press');

// the moments the other nodes wait for
const each = (n, label) => { const w = when(M.mod(n, 2), label); return [w.on, w.off]; };
const RIGHT = each(right, 'A right letter'), WRONG = each(wrong, 'A wrong letter');
const hatched = when(is2, 'The egg breaks').on, end3 = when(is35, 'The first stretch is done').on, end5 = when(is6, 'The water is near').on, end7 = when(is75, 'The first swim is done').on, end9 = when(isHome, 'Open water').on;
set(start, { ph: 1, k: 0, ok: 2, fx: 0, tx: 0, t0: 0, du: 1, sd: M.floor(M.mod(M.mul(wall, 97), 997)) }, 'Begin');
set(home, { ph: 0, k: 0, ok: 2, fx: 0, tx: 0, t0: 0, du: 1 }, 'Arrive');
set(paused, { pz: 1 }, 'Paused'); set(unpaused, { pz: 0 }, 'Goes on');
const walk = later(hatched, 1.7, 'The turtle leaves the nest', fresh), fact1 = later(hatched, 4.4, 'Fact 1', fresh), fact2 = later(end3, 1.2, 'Fact 2', fresh), fact3 = later(end7, 1.6, 'Fact 3', fresh);
const wade = later(end5, 0.7, 'Into the water', fresh), closes = later(end5, 2.5, 'The surface closes', fresh), dip = later(end5, 2.6, 'Under the surface', fresh), swim = later(end5, 4.4, 'The first word', fresh);
const ends = later(end9, 1.8, 'The end card', fresh);
set(walk, move(NEST, 2.2), 'Out of the nest');
set(fact1, { ph: 2.5 }, 'Fact'); set(fact2, { ph: 4 }, 'Fact'); set(fact3, { ph: 8 }, 'Fact');
const factUp = any(is25, is4, is8);
set(bCont, { ph: pick(factUp, pick(is25, 3, M.add(ph, 1)), ph), k: pick(factUp, 0, k), ok: pick(factUp, 2, ok) }, 'Keep going');
set(wade, move(M.add(tx, 3.4), 2.6), 'Wade in');
set(dip, { ph: 6.5, k: 0, ok: 2, fx: -2.5, tx: 0, t0: clock, du: 2.4 }, 'Under');
set(swim, { ph: 7 }, 'Swim');
set(end9, move(M.add(tx, 3), 5), 'Home');
// snapshot goes first and asks for every variable
const all_ = [...vars.keys()].map((name) => V(name));
wire(sum(sum(...all_.slice(0, 7)), ...all_.slice(7)), 'snapshot', 'value');
wire([...PRESS, ...fresh, walk, fact1, fact2, fact3, bCont, wade, dip, swim, end9], 'snapshot', 'trigger');

N('gOver', 'setgamestate', 'Show the end card', 300, -340, { state: 'over', outcome: 'open sea', reset: false });
wire(ends, 'gOver', 'trigger');
N('look', 'setcamera', 'The beach camera', -300, -400, { camera: 'Game camera' });
// Restart from the sea comes back to the beach view; leaving Play ends in the menu too, and must not take the
// editor's view along, so it waits a moment and looks only if I still play
const left_ = node(N('leftMe', 'onplaystop', 'I leave Play', -560, -500, { who: 'me' }));
const switchOf = (name, setBy, resetBy) => { const id = 'is-' + name; N(id, 'latch', 'Switch: ' + name, -300, 1000, { initial: false, perPlay: false }); wire(setBy, id, 'set'); wire(resetBy, id, 'reset'); return node(id); };
const restarted = when(B.and(switchOf('playing', arriveMe, left_), switchOf('title', later(toMenu, 0.2, 'At the title', start), [arriveMe, ...start])), 'Restarted').on;
wire([arriveMe, restarted, ...start], 'look', 'trigger');
N('lookSea', 'setcamera', 'The sea camera', -300, -240, { camera: 'Sea camera' });
wire(dip, 'lookSea', 'trigger');

// ---- the words on the HUD
const alphabet = (MULTI ? [...LETTERS, ...RU] : LETTERS).map((l) => say(l));
const glyph = (v) => (MULTI ? M.add(v, M.mul(isRu, 26)) : v);
const hud = (element, v) => { N('w-' + element, 'hudtext', 'HUD ' + element, 620, 0, { element, format: '' }); wire(v, 'w-' + element, 'format'); };
hud('letter', table(glyph(want), alphabet, 'The letter'));
[1, 2, 3].forEach((i) => hud('next' + i, table(glyph(single(M.add(k, i))), alphabet, 'Coming ' + i)));
['A', 'B', 'C', 'D'].forEach((l, i) => hud('tap' + l, table(glyph(four[i]), alphabet, 'Tap letter ' + l)));
// a word is one line for each place in it: done letters green, the next one bold, the rest dim
const spaced = (t) => t.split('').join(' ');
const line = (w, i) => say((i ? '{color:#8fd0c8}' + spaced(w.slice(0, i)) + ' {/color}' : '') + '**' + w[i] + '**' + (i < w.length - 1 ? '{color:#9fb3c8} ' + spaced(w.slice(i + 1)) + '{/color}' : ''));
const lines = (MULTI ? W : W.slice(0, 1)).flatMap((w) => [...w.one, ...w.two]).flatMap((w) => [...w].map((_, i) => line(w, i)));
hud('word', table(M.add(MULTI ? M.add(M.mul(lg, 90), pick(is9, 40, 0)) : pick(is9, 40, 0), M.add(M.mul(wordNo, size), inWord)), lines, 'The word, so far'));

if (MULTI) hud('gloss', table(pick(is1, 20, M.add(wordNo, pick(is9, 10, 0))), GLOSS.map((g) => say(g)), 'What the Chinese word means, in characters'));

// ---- what shows
const letters = B.and(typing, C.lt(ph, 6)), oneWord = wet, tapping = B.and(typing, tapOn), noFact = B.not(factUp, null), off = (v) => B.not(v, null);
// the name of the place: 1 nest (to 2.5), 2 (to 4), 3 beach down to the water, 4 wading, 5 (to 8), 6 the open ocean
const place = sum(1, ...[2.5, 4, 5, 6, 8].map((n) => C.gt(ph, n)));
const ahead = M.mul(is1, k); // only HATCH runs out of letters
const intro = C.eq(ok, 2), slid = C.eq(ok, 0), atCp = C.lt(M.sub(tx, pick(sandy, sandCp, seaCp)), 0.01);
const shows = {
	...(MULTI ? { gloss: B.and(isZh, B.or(is1, oneWord)) } : {}),
	letter: letters, 'key-card': letters, word: oneWord, 'word-card': oneWord, 'sw-tap': noFact, 'fact-card': factUp, 'cont-btn': factUp,
	next1: every(letters, C.lt(ahead, 4)), next2: every(letters, C.lt(ahead, 3)), next3: every(letters, C.lt(ahead, 2)),
	'hint-1': B.and(is1, intro), 'hint-2': B.and(is3, intro), 'hint-3': B.and(is7, intro), 'hint-4': B.and(is1, slid),
	'hint-5': every(moving, slid, off(atCp)), 'hint-6': every(moving, slid, atCp),
	'tap-on': B.and(noFact, tapOn), 'tap-off': B.and(noFact, off(tapOn)), 'voice-on': voice, 'voice-off': off(voice), 'music-on': music, 'music-off': off(music)
};
for (let i = 1; i <= 6; i++) shows['place-' + i] = C.eq(place, i);
for (const n of ['voice', 'music']) for (const o of ['on', 'off']) for (const s of ['2', '3']) shows[n + s + '-' + o] = shows[n + '-' + o];
// `opens` on these buttons is for app versions after 2.5.3; there the press never reaches the graph. An older one
// sends the press instead, and gets told where its own menu is
N('is-old', 'latch', 'An older app: say where the menu is', -300, 900, { initial: false, perPlay: true });
wire([button('opt-btn'), button('acc-btn')], 'is-old', 'set');
shows['old-hint'] = node('is-old'); shows['menu-hint'] = off(node('is-old'));
for (const l of 'ABCD') shows['tap' + l] = tapping;
[is25, is4, is8].forEach((v, i) => { for (const part of ['title', 'text', 'source']) shows['fact' + (i + 1) + '-' + part] = v; });
for (const [element, v] of Object.entries(shows)) { N('v-' + element, 'hudvisible', 'Show ' + element, 840, 0, { element, action: 'hide' }); wire(v, 'v-' + element, 'visible'); }

// ---- motion. NO SCRIPT RUNS PER FRAME: the app gives code from someone else 8 ms a frame on a phone and
// stops it past that. The rules only write where a move starts, ends and how long it takes; everything that
// happens in between is the app's own nodes (Math from the standard library, Move To, Rotate To, Oscillate).
const calc = (op, a, b = 0, label = op) => M[op](a, b, label);
const targets = new Map();
const on = (name) => {
	if (!targets.has(name)) { const id = 'o' + targets.size; targets.set(name, id); N(id, 'objectselector', name, 1360, targets.size * 90, { selected: name }); }
	return targets.get(name);
};
let moves = 0;
/** one built-in motion node on an object @param {Record<string, any>} wires input -> [node, output] */
const act = (type, label, name, data, wires = {}) => {
	const id = 'a' + ++moves;
	const direct = ['moveto', 'rotateto', 'scaleto', 'oscillate', 'visibility'].includes(type); // these name their object themselves
	N(id, type, label, 1100, moves * 80, { ...data, ...(direct ? { target: name } : {}) });
	for (const [input, v] of Object.entries(wires)) wire(v, id, input);
	if (!direct) E(id, on(name));
	return id;
};
const go = (label, name, [x, y, z], amount, more = {}) => act('moveto', label, name, { x, y, z, space: 'offset', ...more }, { amount });
const turn = (label, name, axis, angle, amount, more = {}) => act('rotateto', label, name, { axis, angle, pivot: 'origin', ...more }, { amount });
const sway = (label, name, property, axis, amplitude, period, phase = 0, more = {}, wires = {}) => act('oscillate', label, name, { property, axis, amplitude, period, phase, damping: 0, wave: 'sine', pivot: 'origin', ...more }, wires);

const cam = x; // the camera goes with it
const per100 = (v) => calc('div', v, 100);
const down100 = (v) => per100(calc('max', 0, calc('sub', v, 1), 'past the nest'));
const x100 = per100(x), cam100 = per100(cam), y100 = down100(x);

// the crawl: legs swing with the distance covered, so a slide back plays it backwards
const step = calc('mul', x, 6.6);
const g = calc('sin', step), gNo = calc('neg', g), gUp = calc('max', 0, g), gNoUp = calc('max', 0, gNo);
const h = calc('sin', calc('sub', step, 0.9)), hNo = calc('neg', h), hUp = calc('max', 0, h), hNoUp = calc('max', 0, hNo);
go('Along the beach', 'Turtle', [100, 0, 0], x100);
go('Down the slope', 'Turtle', [0, -8.8, 0], y100);
go('A little lift each step', 'Turtle', [0, 0.03, 0], calc('abs', g));
turn('Rolls as it crawls', 'Turtle', 'x', 3.4, g);
turn('Turns as it crawls', 'Turtle', 'y', 5.7, g);
turn('Nose down the slope', 'Turtle', 'z', -5, calc('clamp', calc('mul', calc('sub', x, 1), 2), 1));
sway('Shakes its head: not that key', 'Turtle', 'rotation', 'y', 10, 0.42, 0, { damping: 3.2 }, { trigger: WRONG });
act('visibility', 'Shows once the egg breaks', 'Turtle', {}, { on: isOut });
act('scaleto', 'Out of the egg', 'Turtle', { factor: 2, axis: 'all', pivot: 'origin', duration: 1.9 }, { trigger: hatched, back: fresh });
act('moveto', 'Up out of the nest', 'Turtle', { x: 0, y: 0.06, z: 0, space: 'offset', duration: 1.6 }, { trigger: hatched, back: fresh });
const legs = [['front right', 1, g, gUp, 34, 24], ['front left', -1, gNo, gNoUp, 34, 24], ['back right', 1, gNo, gNoUp, 26, 24], ['back left', -1, g, gUp, 26, 24]];
for (const [n, side, swing, lift, a, b] of legs) {
	turn('Lifts: ' + n, 'Flipper ' + n, 'x', -side * b, lift);
	turn('Sweeps: ' + n, 'Flipper ' + n, 'y', side * a, swing);
}
for (const [n, side, swing, lift] of [['front right', 1, h, hUp], ['front left', -1, hNo, hNoUp]]) {
	turn('Hand presses: ' + n, 'Flipper ' + n + ' hand', 'x', -side * 28, lift);
	turn('Hand trails: ' + n, 'Flipper ' + n + ' hand', 'y', side * 23, swing);
}
sway('Looks about', 'Turtle head', 'rotation', 'y', 13, 9);
sway('Nods', 'Turtle head', 'rotation', 'z', 3, 5.7);

// the swim: the same idea, and it goes on gently by itself
const beat = calc('add', calc('mul', x, 2.6), calc('mul', wall, 1.5));
const w = calc('sin', beat), wNo = calc('neg', w), wLate = calc('sin', calc('sub', beat, 0.8)), wLateNo = calc('neg', wLate), wBack = calc('sin', calc('add', beat, 1.2)), wBackNo = calc('neg', wBack);
go('Through the water', 'Turtle at sea', [100, 0, 0], x100);
sway('Rises and falls', 'Turtle at sea', 'position', 'y', 0.09, 7.9);
sway('Drifts', 'Turtle at sea', 'position', 'z', 0.18, 11);
sway('Rolls', 'Turtle at sea', 'rotation', 'x', 5, 10.5);
turn('Rocks with each stroke', 'Turtle at sea', 'z', 3.4, calc('sin', calc('add', beat, 0.8)));
sway('Not that key', 'Turtle at sea', 'rotation', 'y', 9, 0.42, 0, { damping: 3.2 }, { trigger: WRONG });
for (const [n, side, v, late] of [['front right', 1, w, wLate], ['front left', -1, wNo, wLateNo]]) {
	const f = 'Flipper ' + n + ' at sea', hand = 'Flipper ' + n + ' hand at sea';
	turn('Beats: ' + n, f, 'x', 41, v);
	turn('Reaches: ' + n, f, 'y', -17, v);
	turn('Bends after the arm: ' + n, hand, 'x', 28, late);
}
turn('Steers: back right', 'Flipper back right at sea', 'x', 13, wBack);
turn('Steers: back left', 'Flipper back left at sea', 'x', 13, wBackNo);
sway('Looks about', 'Turtle head at sea', 'rotation', 'y', 6, 9);

// the egg: rocks at every letter, opens a little, then breaks
for (const [name, y, z] of [['Hatching egg top', 8, 6], ['Hatching egg', 4, 3.5]]) {
	sway('Rocks at each letter', name, 'rotation', 'x', y, 0.19, 0, { damping: 4 }, { trigger: [...RIGHT, ...WRONG] });
	sway('Rocks sideways', name, 'rotation', 'z', z, 0.19, 0.25, { damping: 4 }, { trigger: [...RIGHT, ...WRONG] });
}
go('The crack widens', 'Hatching egg top', [0, 0.065, 0], calc('div', M.max(M.mul(isOut, 5), M.mul(is1, k)), 5));
const broken = { trigger: hatched, back: fresh };
act('moveto', 'The top falls away', 'Hatching egg top', { x: -0.3, y: -0.16, z: 0.95, space: 'offset', duration: 1.1 }, broken);
const drop = later(hatched, 0.45, 'Then it comes down', fresh);
act('moveto', 'Up first', 'Hatching egg top', { x: 0, y: 0.5, z: 0, space: 'offset', duration: 0.6 }, { trigger: hatched, back: [drop, ...fresh] });
act('rotateto', 'It tumbles', 'Hatching egg top', { axis: 'x', angle: 86, duration: 1.1 }, broken);
act('rotateto', 'and rolls over', 'Hatching egg top', { axis: 'z', angle: 143, duration: 1.1 }, broken);
act('moveto', 'The shell slips back', 'Hatching egg', { x: -0.3, y: -0.05, z: -0.08, space: 'offset', duration: 1.3 }, broken);
act('rotateto', 'and tips over', 'Hatching egg', { axis: 'z', angle: 43, duration: 1.3 }, broken);

// the beach camera: menu, nest, walk. Leaving one view and going to the next take the same time, so it is one move
go('The dolly goes along', 'Camera dolly', [100, 0, 0], cam100);
go('and down the slope', 'Camera dolly', [0, -8.8, 0], down100(cam));
for (const [label, view, trigger, back] of [['In to the nest', 'Nest view', start, [walk, ...home]], ['Out beside the turtle', 'Walk view', walk, fresh]])
	for (const type of ['moveto', 'rotateto']) {
		N(type + view, 'objectselector', view, 900, moves * 80, { selected: view });
		act(type, label, 'Game camera', { duration: 3.4 }, { trigger, back, to: [type + view, 'object'] });
	}
sway('Breathes', 'Game camera', 'position', 'z', 0.05, 25);
go('The sea camera goes along', 'Sea camera', [100, 0, 0], cam100);
sway('Breathes', 'Sea camera', 'position', 'y', 0.06, 21);
const last = { trigger: ends, back: fresh };
act('rotateto', 'Looks lower at the end: the turtle swims above the card', 'Sea camera', { axis: 'x', angle: -19, duration: 3 }, last);
act('moveto', 'and steps back', 'Sea camera', { x: 0, y: 0, z: 0.6, space: 'offset', duration: 3 }, last);
// the backdrop and the surface go along with the camera, so the sea has no end
for (const name of ['Sea backdrop', 'Sea surface']) go(name + ' goes along', name, [100, 0, 0], cam100);
sway('Bubbles rise and fall', 'Bubbles', 'position', 'y', 0.5, 18);
act('followpath', 'The school goes round', 'Fish', { points: [[SX + 34, 3.6, -3.4], [SX + 20, 3.9, -3.9], [SX + 8, 3.4, -3.1], [SX - 6, 3.8, -4], [SX - 16, 4, -8], [SX + 10, 4.2, -11], [SX + 36, 4, -8]], speed: 0.55, mode: 'loop', closed: true, smooth: true, offset: 0.25, align: true, pitch: true, bank: 0.1, maxBank: 10, forward: '+x' });
for (let i = 1; i <= 5; i++) { sway('Kelp sways', 'Kelp ' + i, 'rotation', 'z', 5, 12.6, i * 0.27); sway('Kelp turns', 'Kelp ' + i, 'rotation', 'x', 3, 17, i * 0.16); }

// the tracks end where the turtle is
act('setuniform', 'Tracks reach the turtle', 'Turtle tracks', { uniform: 'u_reach_value', value: 0 }, { value: x });

// ---- sound: every clip sits on the camera, so distance never changes it
// how loud each loop is: the waves go as the turtle goes under, the music steps back while a fact is read
const sea01 = calc('mul', isSea, 1), under = calc('mul', sea01, calc('clamp', calc('div', calc('add', x, 2.5), 2.5), 1));
const reading = calc('mul', calc('add', factUp, calc('mul', isHome, 1)), voice, 'a fact is read');
const mix = { waves: calc('mul', calc('sub', 1, sea01), calc('sub', 0.42, calc('mul', reading, 0.14))), under: calc('mul', under, 0.34), music: calc('mul', music, calc('sub', 0.3, calc('mul', reading, 0.15))) };
[is25, is4, is8, isHome].forEach((v, i) => { mix['fact' + (i + 1)] = calc('mul', calc('mul', v, 0.95), calc('mul', voice, calc('sub', 1, pz))); });
// the way there: the beach is the first half, the sea the second
N('w-bar', 'hudbar', 'HUD progress', 620, -90, { element: 'progress', min: 0, max: 100 });
wire(calc('add', calc('mul', calc('sub', 1, sea01), calc('mul', calc('clamp', calc('div', x, 12), 1), 50)), calc('mul', sea01, calc('add', 50, calc('mul', calc('clamp', calc('div', x, 23), 1), 50)))), 'w-bar', 'value');
N('ears', 'objectselector', 'Sounds play at the camera', 1360, 2900, { selected: 'Game camera' });
const sound = (id, key, label, data, trigger, vol) => {
	N('s-' + id, 'sound', label, 1100, 2900, { hash: '$sound:' + key, file: key + '.mp3', volume: 0.5, radius: 50, rolloff: 0, loop: false, playing: false, ...data });
	E('s-' + id, 'ears');
	if (trigger) wire(trigger, 's-' + id, 'trigger');
	if (vol) wire(mix[vol], 's-' + id, 'volume');
};
sound('waves', 'waves', 'Waves', { loop: true, playing: true, volume: 0 }, '', 'waves');
sound('under', 'under', 'Under water', { loop: true, playing: true, volume: 0 }, '', 'under');
sound('music', 'music', 'Music', { loop: true, playing: true, volume: 0 }, '', 'music');
// one event for every right letter; the volumes say which clip it is heard as
const plain = B.and(off(is1), off(is2)), wholeWord = B.and(B.or(wet, B.or(is75, isHome)), C.eq(M.mod(k, size), 0));
const single_ = B.and(plain, off(wholeWord)), tone = M.mod(M.mul(right, 3), 5);
for (let i = 0; i < 5; i++) { mix['note' + i] = M.mul(B.and(single_, C.eq(tone, i)), 0.3); sound('note' + i, 'note' + i, 'Right letter, note ' + (i + 1), {}, RIGHT, 'note' + i); }
mix.crack = M.mul(off(plain), 0.55); mix.word = M.mul(wholeWord, 0.32);
sound('slide', 'slide', 'Slide back', { volume: 0.4 }, WRONG);
sound('crack', 'crack', 'The egg cracks', {}, RIGHT, 'crack');
sound('word', 'word', 'Word done', {}, RIGHT, 'word');
sound('splash', 'splash', 'Into the water', { volume: 0.5 }, wade);
const read = [later(hatched, 4.9, 'Read fact 1', fresh), later(end3, 1.7, 'Read fact 2', fresh), later(end7, 2.1, 'Read fact 3', fresh), later(end9, 2.8, 'Read the last fact', fresh)];
if (!MULTI) Object.entries(facts).forEach(([key, f], i) => sound('voice-' + key, 'voice-' + key, 'Read aloud: ' + f.title, { volume: 0, caption: f.title }, read[i], 'fact' + (i + 1)));
else {
	const rd = V('rd'); // which fact is being read, 0 = none
	set(fresh, { rd: 0 }, 'Nothing read yet'); read.forEach((r, i) => set(r, { rd: i + 1 }, 'Read'));
	LANGS.forEach((l, j) => Object.entries(factsIn(j)).forEach(([key, f], i) => sound('voice-' + key + l.tag, 'voice-' + key + l.tag, 'Read aloud, ' + l.name + ': ' + f.title, { volume: 0, caption: f.title }, when(B.and(C.eq(rd, i + 1), C.eq(lg, j)), 'Fact ' + (i + 1) + ', ' + l.name).on, 'fact' + (i + 1))));
}
N('flash', 'screenflash', 'Under the surface', 620, -260, { color: '#0a2c44', strength: 1, seconds: 2.6, who: 'everyone', vibrate: false });
wire(closes, 'flash', 'trigger');

T('n-read', 'First Tide: read me first', 'Type the letters to take a hatchling from the nest to the open sea. There is no script here, so a phone never has to stop one. **What the game remembers** holds a few variables; each key press works out new ones from the old in **The rules**; Motion, Sound and the HUD read them. The graph is written by `scripts/first-tide` in the scenes repo (`logic.cjs` explains it): change it there and build again.', 0, -300, { w: 380, h: 230, color: 'blue' });
T('n-link', 'The charity link', 'The end card keeps a place for a charity link: the HUD elements `donate-place` and `donate-text`, which now say to look up a sea turtle group near you. A HUD button cannot open a web page yet, so put the address there as text, or use Send to Page when the game is embedded.', 420, -300, { w: 340, h: 170, color: 'pink' });

// ---- the HUD: all of it fits a phone held upright (390 px)
const text = (id, anchor, x, y, w, h, label, style = {}, extra = {}) => ({ id, kind: 'text', anchor, x, y, w, h, z: 2, label, style: { color: INK, align: 'center', size: 15, ...style }, ...extra });
const panel = (id, anchor, x, y, w, h, style = {}) => ({ id, kind: 'panel', anchor, x, y, w, h, z: 1, label: '', style: { bg: CARD, radius: 22, border: LINE, ...style } });
const hudButton = (id, anchor, x, y, w, h, label, style = {}) => ({ id, kind: 'button', anchor, x, y, w, h, z: 3, label, enabled: true, style: { size: 17, weight: '600', align: 'center', bg: '#f0b46c', color: '#1b2436', border: '#ffd9a0', radius: 16, ...style } });
const quiet = { size: 13, weight: '500', bg: 'rgba(12, 24, 44, 0.62)', color: SOFT, border: LINE, radius: 14 };
/** a switch: a button with no words of its own, and the words for on and off over it */
const onOff = (id, label, x, y, w, h) => [hudButton('sw-' + id, 'bottom-center', x, y, w, h, '\u00a0', quiet), ...['on', 'off'].map((o) => text(id + '-' + o, 'bottom-center', x, y, w, h, label + ': ' + o, { size: 12, weight: '500', color: SOFT }, { z: 4 }))];
/** the app's own pages: Options is its game menu, Accessibility that page of it */
const appButtons = (options, access, y = 72) => [
	{ ...hudButton(options, 'bottom-center', -62, y, 116, 42, 'Options', { ...quiet, size: 14 }), opens: 'menu' },
	{ ...hudButton(access, 'bottom-center', 62, y, 116, 42, 'Accessibility', { ...quiet, size: 14 }), opens: 'accessibility' }
];
const TAP = { size: 34, weight: '700', bg: 'rgba(246, 239, 226, 0.94)', color: '#1b2436', border: '#ffd9a0', radius: 20 };
const screens = [
	{
		id: 'menu', name: 'Menu', showWhile: 'menu', input: 'menu',
		elements: [
			text('title', 'top-center', 0, 92, 360, 64, 'First Tide', { size: 52, weight: '600', color: '#fff4e0' }),
			text('subtitle', 'top-center', 0, 160, 330, MULTI ? 72 : 50, 'A baby turtle, a quiet beach and a long way to swim. One letter is one step.', { size: 17, color: '#f4e3cc' }, { wrap: true }),
			hudButton('start-btn', 'bottom-center', 0, 122, 240, 56, 'Begin', { size: 20 }),
			...appButtons('opt-btn', 'acc-btn'),
			text('menu-hint', 'bottom-center', 0, 182, 350, 34, 'Type, or tap the letters. There is no timer.', { size: 13, color: '#e8dccb' }, { wrap: true }),
			text('old-hint', 'bottom-center', 0, 182, 350, 34, 'Both are under Menu, at the top right.', { size: 13, color: '#e8dccb' }, { wrap: true }),
			...onOff('voice2', 'Voice', -62, 24, 116, 40), ...onOff('music2', 'Music', 62, 24, 116, 40),
			...(MULTI ? [hudButton('lang-btn', 'top-center', 0, 236, 200, 38, 'English', { ...quiet, size: 15 })] : [])
		]
	},
	{
		// the title again, over the game as it stands. `opens: 'menu'` below is what makes Menu and Esc come here
		id: 'pause', name: 'Title, game under way', showWhile: 'paused', input: 'menu',
		elements: [
			text('pause-title', 'top-center', 0, 92, 360, 64, 'First Tide', { size: 52, weight: '600', color: '#fff4e0' }),
			text('pause-sub', 'top-center', 0, 160, 330, 26, 'The turtle waits for you.', { size: 17, color: '#f4e3cc' }),
			hudButton('back-btn', 'bottom-center', 0, 176, 240, 56, 'Continue', { size: 20 }),
			hudButton('new-btn', 'bottom-center', 0, 122, 240, 46, 'New game', { ...quiet, size: 17, weight: '600', color: INK }),
			...appButtons('opt-btn2', 'acc-btn2'),
			...onOff('voice3', 'Voice', -62, 24, 116, 40), ...onOff('music3', 'Music', 62, 24, 116, 40)
		]
	},
	{
		id: 'play', name: 'Play', showWhile: 'playing', input: 'menu',
		elements: [
			// Enter and Space press the first button that shows: Keep going on a fact, else the harmless switch
			hudButton('cont-btn', 'bottom-center', 0, 80, 190, 48, 'Keep going'),
			...onOff('tap', 'Tap letters', 0, 20, 116, 36),
			...['The nest', 'The beach, away from the dunes', 'The beach, down to the water', 'Into the water', 'The first swim', 'Out to the open ocean'].map((t, i) => text('place-' + (i + 1), 'top-center', 0, 58, 340, 24, t, { size: 14, weight: '500', color: '#fbeedb' })),
			{ id: 'progress', kind: 'bar', anchor: 'top-center', x: 0, y: 86, w: 240, h: 7, z: 2, label: '', min: 0, max: 100, value: 0, style: { color: GLOW, bg: 'rgba(12, 24, 44, 0.5)', radius: 4 } },
			panel('key-card', 'bottom-center', 0, 176, 116, 106, { radius: 26 }),
			text('letter', 'bottom-center', 0, 196, 116, 78, '', { size: 62, weight: '700', color: '#fff4e0' }),
			...[1, 2, 3].map((i) => text('next' + i, 'bottom-center', (i - 2) * 20, 180, 20, 18, '', { size: 13, weight: '500', color: '#9fb3c8' })),
			...(MULTI ? [text('gloss', 'bottom-center', 0, 288, 340, 36, '', { size: 26, weight: '600', color: GLOW })] : []),
			panel('word-card', 'bottom-center', 0, 180, 340, 92, { radius: 26 }),
			{ id: 'word', kind: 'richtext', anchor: 'bottom-center', x: 0, y: 198, w: 340, h: 60, z: 2, label: '', style: { size: 42, weight: '600', color: '#fff4e0', align: 'center' } },
			...['Type the letter, or tap it', 'Each right letter is one step', 'Now whole words', 'Not yet. Try again', 'A small slide back. Try again', 'Resting at the checkpoint. Try again'].map((t, i) => text('hint-' + (i + 1), 'bottom-center', 0, 149, 350, 24, t, { size: 15, color: '#fbeedb' })),
			...['A', 'B', 'C', 'D'].map((l, i) => hudButton('tap' + l, 'bottom-center', -132 + i * 88, 66, 80, 78, '', TAP)),
			...onOff('voice', 'Voice', -112, 20, 100, 36), ...onOff('music', 'Music', 112, 20, 100, 36),
			panel('fact-card', 'bottom-center', 0, 66, 356, 256),
...['sand', 'light', 'ocean'].flatMap((k, i) => [
				text(`fact${i + 1}-title`, 'bottom-center', 0, 276, 320, 34, facts[k].title, { size: 21, weight: '600', color: GLOW }),
				text(`fact${i + 1}-text`, 'bottom-center', 0, 160, 316, 114, facts[k].text, { size: 17 }, { wrap: true }),
				text(`fact${i + 1}-source`, 'bottom-center', 0, 136, 320, 20, 'Source: ' + facts[k].source, { size: 12, color: '#9fb3c8' })
			])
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
			hudButton('again-btn', 'bottom-center', 0, 74, 220, 50, 'Hatch again'),
			text('end-facts', 'bottom-center', 0, 26, 330, 38, 'Facts: fisheries.noaa.gov/species/green-turtle and /loggerhead-turtle', { size: 12, color: '#9fb3c8' }, { wrap: true })
		]
	}
];

// every fixed label of the HUD, in the language chosen
if (MULTI) {
	const missing = [];
	for (const s of screens) for (const el of s.elements) {
		if (!el.label || el.label === '\u00a0' || el.id === 'lang-btn' || el.label === 'First Tide') continue;
		const at = Object.keys(facts).flatMap((k) => ['title', 'text', 'source'].map((p) => [k, p])).find(([k, p]) => el.label === (p === 'source' ? 'Source: ' : '') + facts[k][p]);
		const list = at ? LANGS.map((_, j) => (at[1] === 'source' ? UI['Source: '][j] : '') + (at[1] === 'source' ? facts : factsIn(j))[at[0]][at[1]]) : UI[el.label];
		if (list) hud(el.id, byLang(list, 'In each language')); else missing.push(el.label);
	}
	if (missing.length) throw new Error('langs.cjs has no words for: ' + missing.join(' | '));
	hud('lang-btn', byLang(LANGS.map((l) => l.label), 'The language'));
}

// the graph opens as a few cards; double-click a group to see inside
const main = builder.done();
const pickIds = (re) => main.nodes.filter((n) => re.test(n.id) && n.type !== 'group' && n.type !== 'note').map((n) => n.id);
G('g-keys', 'Letter keys', pickIds(/^key[A-Z]/), 0, -40);
G('g-buttons', 'Buttons and switches', pickIds(/^(b-|is-|lang$|keepLang$)/), 0, 160);
G('g-game', 'Start, end and camera', pickIds(/^(gPlaying|gOver|gResume|arrive|arriveMe|toMenu|paused|unpaused|leftMe|look|lookSea|clock|wall)$/), 0, 360);
G('g-memory', 'What the game remembers', pickIds(/^(v_|set|snapshot)/), 260, -40);
G('g-rules', 'The rules: Math, Compare, tables', pickIds(/^(m|t|w|c|d|say)[0-9]+$/), 260, 160);
G('g-words', 'HUD: words', pickIds(/^w-/), 520, -40);
G('g-shows', 'HUD: what is shown', pickIds(/^v-/), 520, 160);
G('g-motion', 'Motion', pickIds(/^(a[0-9]+|o[0-9]+|(moveto|rotateto)[A-Z].*)$/), 520, 360);
G('g-sound', 'Sound', pickIds(/^(ears|s-.*|flash)$/), 520, 560);

const sounds = ['waves', 'under', 'music', 'note0', 'note1', 'note2', 'note3', 'note4', 'slide', 'crack', 'word', 'splash', ...Object.keys(facts).flatMap((k) => (MULTI ? LANGS : LANGS.slice(0, 1)).map((l) => 'voice-' + k + l.tag))].map((key) => ({ key, name: key + '.mp3', file: path.join(__dirname, 'audio', key + '.mp3') }));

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
