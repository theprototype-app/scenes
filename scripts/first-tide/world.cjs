// FIRST TIDE: every object of the scene, as a def for the core repo's scripts/author-templates.cjs (its header is
// the schema). build.cjs swaps the meshes named in SHAPES for the shapes of geo.cjs and props.cjs, and gives the
// ones in PICTURES their pictures.
const path = require('path');
const core = path.resolve(process.env.CORE_REPO || path.join(__dirname, '../../../core'));
const THREE = require(path.join(core, 'node_modules/three'));
const { sandAt, SEA_Y } = require('./geo.cjs');
const PI = Math.PI;
const SX = -260; // the sea set stands far behind the dunes, never in view from the beach
const SURF = 6.4;
/** the sun stands low over the sea, ahead of the turtle and a little to the left */
const SUN = [0.6, 0.095, -0.795];

const SHAPES = {}, PICTURES = {};
/** a mesh whose geometry build.cjs replaces @param {Record<string, any>} [extra] */
const shape = (name, geo, extra = {}, pictures = null) => { SHAPES[name] = geo; if (pictures) PICTURES[name] = pictures; return { type: 'box', name, size: [0.1, 0.1, 0.1], color: 0xffffff, roughness: 0.9, ...extra }; };
const at = (o, pos, more = {}) => ({ ...o, pos, ...more });
const ground = (x, z) => sandAt(x, z)[1];
/** a view: where a camera (or a place it goes to) stands and looks */
const view = (pos, to) => {
	const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...pos), new THREE.Vector3(...to), new THREE.Vector3(0, 1, 0)));
	const e = new THREE.Euler().setFromQuaternion(q);
	return { pos, rot: [e.x, e.y, e.z] };
};
/** a pack model by reference, with a shape of ours that shows while it loads, where it cannot, and when it is tiny:
 * the levels are the app's LOD group, so the app's quality setting picks them */
const pack = (name, kit, file, lods, own, pos, more = {}, sizes = [0.12, 0.05, 0.02]) => ({
	type: 'group', name, pos, children: [own], ...more,
	lod: { fallback: true, levels: [{ source: 'self', screenSize: 0.9 }, { source: 'pack', ref: kit + '/' + file + '.glb', screenSize: sizes[0] }, ...Array.from({ length: lods }, (_, i) => ({ source: 'pack', ref: kit + '/' + file + '.lod' + (i + 1) + '.glb', screenSize: sizes[i + 1] ?? 0.01 }))] }
});

// ---- shader documents: one GLSL expression a tap, on the shared clock (`a` = seconds, `b` = a number the graph writes)
const WP = '(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz)';
const surface = (taps, knob = '') => {
	const nodes = [{ id: 't', type: 'time', position: { x: 0, y: 0 }, data: { speed: 1 } }, { id: 's', type: 'surface', position: { x: 640, y: 80 }, data: {} }], edges = [];
	const link = (from, to, socket) => edges.push({ id: 'e-' + from + '-' + to + '-' + socket, source: from, sourceHandle: 'out', target: to, targetHandle: socket });
	Object.entries(taps).forEach(([tap, [type, expression]], i) => { nodes.push({ id: tap, type: 'glsl', position: { x: 260, y: i * 170 }, data: { type, expression: expression.replace(/WP/g, WP) } }); link('t', tap, 'a'); link(tap, 's', tap); });
	if (knob) { nodes.push({ id: knob, type: 'float', position: { x: 0, y: 200 }, data: { value: 0 } }); for (const tap of Object.keys(taps)) link(knob, tap, 'b'); }
	return { nodes, edges, domain: 'surface', backend: 'inject', changedAt: 0 };
};
const BLACK = ['vec3', 'vec3(0.0)'];
const caustic = (s) => `pow(0.5 + 0.5 * sin(WP.x * ${s} + sin(WP.z * ${s} * 1.31 + a * 0.6) * 1.7 + a * 0.5) * cos(WP.z * ${s} * 0.9 - sin(WP.x * ${s} * 1.17 - a * 0.45) * 1.6), 4.0)`;
/** metres behind the edge of the wave that is running up the sand now; two waves follow each other */
const edgeOf = (speed, phase) => `(WP.x - (10.7 - 1.15 * sin(a * ${speed} + ${phase}) + 0.24 * sin(WP.z * 0.7 + ${phase}) + 0.12 * sin(WP.z * 2.3 + a * 0.4) + 0.05 * sin(WP.z * 7.0 + a)))`;
const TIDE = edgeOf('0.55', '0.0'), TIDE2 = `(${edgeOf('0.55', '2.4')} - 0.9)`;
const lace = '(0.55 + 0.45 * sin(WP.x * 17.0 + sin(WP.z * 13.0 + a * 0.3) * 2.0) * sin(WP.z * 15.0 + sin(WP.x * 11.0 - a * 0.2) * 2.0))';
const WET = 'smoothstep(8.0, 10.8, WP.x + 0.35 * sin(WP.z * 0.7) + 0.15 * sin(WP.z * 2.1))';
const mark = (off, phase) => `exp(-95.0 * (${off}) * (${off})) * (0.5 + 0.5 * sin(WP.x * 13.2 + ${phase})) * (0.5 + 0.5 * sin(WP.x * 13.2 + ${phase}))`;
const shaders = {
	Sand: surface({
		roughness: ['float', `mix(0.96, 0.24, ${WET})`],
		emissive: ['vec3', `vec3(0.75, 0.33, 0.2) * ${WET} * pow(1.0 - clamp(normalize(cameraPosition - WP).y, 0.0, 1.0), 2.5) * 0.6`]
	}),
	'Turtle tracks': surface({
		albedo: ['vec3', 'vec3(0.2, 0.09, 0.07)'],
		opacity: ['float', `0.8 * smoothstep(b - 0.15, b - 0.6, WP.x) * smoothstep(0.7, 1.1, WP.x) * (${mark('WP.z - 0.42 - 0.1 * sin(WP.x * 6.6)', '0.0')} + ${mark('WP.z + 0.42 + 0.1 * sin(WP.x * 6.6 + 3.14)', '3.14')} + 0.4 * exp(-30.0 * WP.z * WP.z))`]
	}, 'reach'),
	// two waves one behind the other, each with a bright lip and lace trailing off it. The app takes 2000 letters an
	// expression, so the edges and the lace are nodes of their own: a and b the metres behind each edge, c the lace
	Swash: { domain: 'surface', backend: 'inject', changedAt: 0, nodes: [
		{ id: 't', type: 'time', position: { x: 0, y: 0 }, data: { speed: 1 } }, { id: 's', type: 'surface', position: { x: 900, y: 80 }, data: {} },
		...[['one', TIDE], ['two', TIDE2], ['lace', lace]].map(([id, e], i) => ({ id, type: 'glsl', position: { x: 260, y: i * 170 }, data: { type: 'float', expression: e.replace(/WP/g, WP) } })),
		{ id: 'foam', type: 'glsl', position: { x: 560, y: 80 }, data: { type: 'float', expression: 'min(0.95, smoothstep(0.0, 0.05, a) * (exp(-9.0 * max(0.0, a)) + 0.6 * exp(-1.8 * max(0.0, a)) * c + 0.1) + 0.75 * smoothstep(0.0, 0.05, b) * (exp(-9.0 * max(0.0, b)) + 0.5 * exp(-1.6 * max(0.0, b)) * c))' } },
		{ id: 'white', type: 'glsl', position: { x: 560, y: 260 }, data: { type: 'vec3', expression: 'vec3(1.0, 0.95, 0.9)' } }, { id: 'shine', type: 'glsl', position: { x: 560, y: 360 }, data: { type: 'vec3', expression: 'vec3(0.2, 0.12, 0.09)' } }
	], edges: [['t', 'one', 'a'], ['t', 'two', 'a'], ['t', 'lace', 'a'], ['one', 'foam', 'a'], ['two', 'foam', 'b'], ['lace', 'foam', 'c'], ['foam', 's', 'opacity'], ['white', 's', 'albedo'], ['shine', 's', 'emissive']].map(([from, to, socket]) => ({ id: 'e-' + from + '-' + to + '-' + socket, source: from, sourceHandle: 'out', target: to, targetHandle: socket })) },
	'Gull shadow': surface({ albedo: ['vec3', 'vec3(0.05, 0.02, 0.06)'], opacity: ['float', 'smoothstep(0.0, 0.75, vColor.r) * (0.15 + 0.6 * b)'] }, 'dark'),
	'Horizon glow': surface({ albedo: BLACK, emissive: ['vec3', 'vec3(1.0, 0.72, 0.36) * 1.6'], opacity: ['float', 'pow(vColor.r, 2.2) * 0.85 * b'] }, 'glow'),
	...Object.fromEntries([0, 1].map((i) => ['Beach lamp glow ' + i, surface({ albedo: BLACK, emissive: ['vec3', 'vec3(1.0, 0.6, 0.22) * 1.3'], opacity: ['float', 'pow(vColor.r, 2.4) * 0.8'] })])),
	'Light beam': surface({ albedo: BLACK, emissive: ['vec3', 'vec3(1.0, 0.86, 0.55)'], opacity: ['float', '0.2 * vColor.r * vColor.r'] }),
	'Letter trail': surface({ albedo: BLACK, emissive: ['vec3', 'mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.92, 0.6), vColor.r) * 1.5'], opacity: ['float', 'smoothstep(0.0, 0.35, vColor.r) * smoothstep(1.0, 0.86, vColor.r) * smoothstep(0.5, 0.1, abs(vColor.g - 0.5)) * (0.25 + 0.75 * smoothstep(0.35, 1.0, sin((vColor.r * 5.0 - a * 1.6 + abs(vColor.g - 0.5) * 1.6) * 6.283)))'] }),
	'Letter trail at sea': surface({ albedo: BLACK, emissive: ['vec3', 'mix(vec3(0.1, 0.6, 1.0), vec3(0.8, 1.0, 1.0), vColor.r) * 1.4'], opacity: ['float', 'smoothstep(0.0, 0.35, vColor.r) * smoothstep(1.0, 0.86, vColor.r) * smoothstep(0.5, 0.1, abs(vColor.g - 0.5)) * (0.25 + 0.75 * smoothstep(0.35, 1.0, sin((vColor.r * 5.0 - a * 1.6 + abs(vColor.g - 0.5) * 1.6) * 6.283)))'] }),
	'Sea backdrop': surface({ albedo: BLACK, emissive: ['vec3', 'mix(mix(vec3(0.002, 0.04, 0.16), vec3(0.004, 0.15, 0.42), smoothstep(-4.0, 3.0, WP.y)), vec3(0.04, 0.5, 0.78), smoothstep(2.0, 9.5, WP.y)) + vec3(0.05, 0.16, 0.17) * smoothstep(0.35, 1.0, sin(WP.x * 0.55 + WP.y * 0.16 + a * 0.05) * sin(WP.x * 0.23 - a * 0.07)) * smoothstep(-1.0, 7.0, WP.y)'] }),
	'Sea surface': surface({ albedo: BLACK, emissive: ['vec3', `mix(vec3(0.04, 0.46, 0.72), vec3(0.75, 1.0, 1.0), ${caustic('1.1')} * 0.8)`] }),
	Seabed: surface({ emissive: ['vec3', `vec3(0.16, 0.42, 0.44) * ${caustic('2.1')} + vec3(0.0, 0.05, 0.1)`] }),
	'Sun shafts': surface({ albedo: BLACK, emissive: ['vec3', 'vec3(0.6, 1.0, 1.0)'], opacity: ['float', '0.3 * vColor.r * smoothstep(-0.5, 6.0, WP.y) * (0.6 + 0.4 * sin(a * 0.4 + floor(WP.x * 0.42) * 2.1))'] })
};

// ---- the turtle
const SKIN = { roughness: 0.55 }, LIMB = { map: 'limb', normalMap: 'limb-n' };
const blade = (name, geo, pos, side, rot) => ({ type: 'group', name, pos, rot, children: [shape(name + ' blade', geo, { ...SKIN, side: 'double', ...(side < 0 ? { scale: [1, 1, -1] } : {}) }, LIMB)] });
const mirror = (rot, side) => (side < 0 ? [-rot[0], -rot[1], rot[2]] : rot);
const arm = (name, side, rot, hand) => ({
	type: 'group', name, pos: [0.21, 0.005, side * 0.21], rot: mirror(rot, side),
	children: [shape(name + ' arm', 'arm', { ...SKIN, ...(side < 0 ? { rot: [0, PI, 0] } : {}) }, LIMB), blade(name + ' hand', 'flipperFront', [0, 0, side * 0.16], side, mirror(hand, side))]
});
const eye = (side) => {
	return [{
		type: 'group', name: 'Eye ' + (side > 0 ? 'right' : 'left'), pos: [0.062, 0.046, side * 0.119], rot: side > 0 ? [-0.12, 0.5, 0] : [0.12, PI - 0.5, 0], scale: 1.18, children: [
			shape('Eyeball ' + side, 'eye', { roughness: 0.06, physical: true, clearcoat: 1, clearcoatRoughness: 0.04 }, { map: 'eye' }),
			{ type: 'sphere', name: 'Eye light ' + side, r: 0.0105, pos: [0.016, 0.02, 0.0385], color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6, shadow: false },
			{ type: 'sphere', name: 'Eye light low ' + side, r: 0.005, pos: [-0.016, -0.015, 0.041], color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.1, shadow: false },
			shape('Lid ' + side, 'lid', { ...SKIN, side: 'double' }, LIMB)
		]
	}];
};
/** the whole animal; there are two, one on the sand and one in the sea, so neither has to change its act */
const turtle = (tag, extra, head, front, hand, back) => {
	const named = (o) => {
		const name = o.name + tag;
		if (SHAPES[o.name]) { SHAPES[name] = SHAPES[o.name]; PICTURES[name] = PICTURES[o.name]; }
		return { ...o, name, ...(o.children ? { children: o.children.map(named) } : {}) };
	};
	return { ...named({
		type: 'group', name: 'Turtle', children: [
			shape('Shell', 'shell', { roughness: 0.36, physical: true, clearcoat: 0.35, clearcoatRoughness: 0.35 }, { map: 'shell', normalMap: 'shell-n' }),
			{ type: 'group', name: 'Turtle head', ...head, children: [
				shape('Head', 'head', SKIN, { map: 'head', normalMap: 'head-n' }), shape('Neck', 'neck', SKIN, { map: 'head', normalMap: 'head-n' }),
				...eye(1), ...eye(-1), { type: 'group', name: 'Lids shut', children: [1, -1].map((side) => ({ type: 'group', name: 'Lid place ' + side, pos: [0.062, 0.046, side * 0.119], rot: side > 0 ? [-0.12, 0.5, 0] : [0.12, PI - 0.5, 0], scale: 1.18, children: [shape('Lid shut ' + side, 'lidShut', SKIN, LIMB)] })) }
			] },
			arm('Flipper front left', -1, front, hand), arm('Flipper front right', 1, front, hand),
			blade('Flipper back left', 'flipperBack', [-0.27, -0.015, -0.15], -1, mirror(back, -1)), blade('Flipper back right', 'flipperBack', [-0.27, -0.015, 0.15], 1, back),
			{ ...shape('Tail', 'tail', SKIN, LIMB), pos: [-0.36, -0.02, 0] }
		]
	}), ...extra };
};

// ---- the coast, the plants, the animals
const own = (name, geo, extra = {}) => shape(name, geo, { side: 'double', roughness: 0.75, ...extra });
const NO_SHADOW = { shadow: false };
const palm = (i, x, z, turn, s) => pack('Palm ' + i, 'nature-kit/Palm/glTF-Binary', 'Palm', 0, own('Palm shape ' + i, 'palm'), [x, ground(x, z) - 0.15, z], { rot: [0, turn, 0], scale: s });
const fern = (i, x, z, s) => pack('Fern ' + i, 'nature-kit/Fern/glTF-Binary', 'Fern', 0, own('Fern shape ' + i, 'fern', NO_SHADOW), [x, ground(x, z) - 0.03, z], { rot: [0, i * 1.7, 0], scale: s });
const boulder = (i, x, z, turn, s, y = 0) => pack('Boulder ' + i, 'nature-kit/RockLarge/glTF-Binary', 'RockLarge', 1, { ...own('Boulder shape ' + i, 'rock', { roughness: 0.95 }), pos: [0, 0.8, 0], scale: [1.35, 1.25, 1.3] }, [x, ground(x, z) - 0.35 * s + y, z], { rot: [0, turn, 0], scale: s });
const corner = (name, pos, turn, s) => ({ ...own(name, 'hibiscus', NO_SHADOW), pos, rot: [0.25, turn, 0], scale: s });
const small = (name, geo, x, z, turn, s, extra = {}) => ({ ...own(name, geo, extra), pos: [x, ground(x, z) + 0.004, z], rot: [0, turn, 0], scale: s });
const gull = (name, extra = {}, s = 1) => ({ type: 'group', name, scale: s, ...extra, children: [own(name + ' body', 'gull', { roughness: 0.6 }), { type: 'group', name: name + ' wing right', pos: [0, 0.07, 0.09], children: [own(name + ' wr', 'wing', { roughness: 0.6 })] }, { type: 'group', name: name + ' wing left', pos: [0, 0.07, -0.09], children: [{ ...own(name + ' wl', 'wing', { roughness: 0.6 }), scale: [1, 1, -1] }] }] });
const SIBLINGS = [[-0.4, -2.0, 0.03], [0.1, -1.45, 0.21], [-0.2, -4.4, 0.46], [0.3, -2.7, 0.58], [0, -3.5, 0.8], [-0.3, -5.2, 0.9]];
const HOUSES = [-5.5, -21.5];
const coral = (i, geo, x, z, s, y = 0) => ({ ...own('Coral ' + i, geo, NO_SHADOW), pos: [SX + x, y, z], rot: [0, i * 1.3, 0], scale: s });
const reefFish = (name, file, lods, s) => pack(name, 'aquarium-kit/' + { 'fish-clown': 'FishClown', 'fish-tang': 'FishTang', 'fish-angel': 'FishAngel' }[file] + '/glTF-Binary', file, lods, own(name + ' shape', 'smallFish'), [SX, 3, -2], { scale: s }, [0.03, 0.015, 0.008]);
const FISH = [['Clownfish 1', 'fish-clown', 2, 1.5], ['Clownfish 2', 'fish-clown', 2, 1.3], ['Blue tang 1', 'fish-tang', 1, 1.4], ['Blue tang 2', 'fish-tang', 1, 1.2], ['Angelfish 1', 'fish-angel', 1, 1.6]];
const bed = (x) => -Math.max(0, x - 10) * 0.12;

const objects = [
	// ---- the beach at sunset
	shape('Sand', 'sand', { roughness: 0.96 }, { map: 'sand', normalMap: 'sand-n', repeat: true, normalScale: 0.8 }),
	at(shape('Swash', 'swash', { roughness: 0.4, opacity: 0.95, shadow: false }), [0, 0.02, 0]),
	at(shape('Turtle tracks', 'tracks', { roughness: 1, opacity: 0.9, shadow: false }), [0, 0.008, 0]),
	shape('Beach grass', 'grass', { side: 'double', shadow: false }),
	shape('Pebbles', 'pebbles', { roughness: 0.7 }),
	shape('Sky at sunset', 'sky', { color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1, side: 'double', shadow: false }, { emissiveMap: 'sky' }),
	{ ...shape('Horizon glow', 'disc', { opacity: 0.5, side: 'double', shadow: false }), pos: SUN.map((v) => v * 150), rot: [PI / 2, 0, 0.647], scale: [46, 1, 26] },
	{ type: 'box', name: 'Sea', size: [150, 6, 230], pos: [83.5, -4, -10], color: 0x1c5a83, shadow: false, water: { preset: 'ocean', shape: 'plane', waves: { amplitude: 0.13, wavelength: 8, speed: 0.75, choppiness: 0.8 }, look: { shallowColor: '#59c9bf', deepColor: '#173f86', clarity: 2.6, foam: 0.9, foamWidth: 1.1, reflectivity: 0.75, roughness: 0.12 } } },
	{ type: 'light', name: 'Sky fill', kind: 'directional', color: 0xffc9a0, intensity: 2.7, castShadow: false, pos: [-6, 5, 9], target: [4, 0, 0], fit: false },
	{ type: 'cylinder', name: 'Driftwood', r: 0.09, r2: 0.13, h: 2.6, pos: [5.6, -0.28, -4.6], rot: [0.12, 0.5, PI / 2 - 0.08], color: 0xb39a82, roughness: 0.95 },
	palm(1, -1.2, -7.4, 0.4, 0.95), palm(2, 1.6, -10.5, 2.6, 1.1), palm(3, -4.6, -10, 4.2, 1.15), palm(4, 2.4, -14.8, 1.3, 1), palm(5, 8.4, -17, 5.2, 0.95),
	fern(1, -2.2, -5.4, 1.5), fern(2, 0.9, -6.6, 1.2), fern(3, 2.4, -8.8, 1.6), fern(4, 1.7, -7.6, 1.1), fern(5, -0.2, -8.4, 1.4),
	boulder(1, 0.6, -7.6, 0.6, 0.62), boulder(2, 3.2, -9.6, 2.2, 0.8), boulder(3, 10.6, -7.6, 1.2, 0.62), boulder(4, 11.6, -6.3, 4, 0.36), boulder(5, 9.2, 6.4, 3, 0.5),
	// low plants between the camera and the path: they pass close by as the turtle walks
	...[[-1.6, 2.35, 0.42], [1.5, 2.1, 0.36], [4.3, 2.3, 0.42], [7.0, 2.15, 0.34]].map(([x, z, s], i) => corner('Flowers in front ' + (i + 1), [x, ground(x, z) - 0.02, z], i * 1.9, s)),
	corner('Flowers near 1', [-1.4, ground(-1.4, -4.4), -4.4], 0.4, 1.1), corner('Flowers near 2', [2.2, ground(2.2, -5.6), -5.6], 2, 1),
	small('Starfish 1', 'starfish', 2.3, 0.98, 0.4, 1.2), small('Starfish 2', 'starfish', 6.1, 1.25, 2, 1), small('Starfish 3', 'starfish', 9.4, -1.5, 1, 1.1, { }), small('Shell 1', 'scallop', 3.6, 1.12, 2.1, 1.3), small('Shell 2', 'scallop', 5.1, -1.2, 0.3, 1.2), small('Shell 3', 'scallop', 8.2, 1.05, 4, 1.4), small('Shell 4', 'scallop', 1.6, -1.3, 1.2, 1.1),
	small('Crab 1', 'crab', 4.4, -1.45, 1.8, 1.1), small('Crab 2', 'crab', 7.1, 1.5, -1.2, 0.9), small('Crab 3', 'crab', 9.7, -2.2, 0.9, 1.2),
	// the headland, the lighthouse and its beam
	at(own('Headland', 'headland', { roughness: 1, shadow: false }), [58, -1.2, -47], { rot: [0, 0.5, 0] }),
	at(own('Lighthouse', 'lighthouse', { shadow: false, roughness: 0.6 }), [56, 2.6, -47], { scale: 1.25 }),
	{ type: 'sphere', name: 'Lighthouse lamp', r: 0.55, pos: [56, 13, -47], color: 0xfff0c0, emissive: 0xffe2a0, emissiveIntensity: 2.4, shadow: false },
	{ type: 'group', name: 'Light turning', pos: [56, 13, -47], children: [shape('Light beam', 'beam', { opacity: 0.3, side: 'double', shadow: false })] },
	// the lit street behind the dunes
	at(own('Houses', 'houses', { shadow: false }), [HOUSES[0], ground(...HOUSES) - 0.15, HOUSES[1]], { rot: [0, 0.35, 0] }),
	{ type: 'group', name: 'Street lights', pos: [HOUSES[0], ground(...HOUSES) - 0.15, HOUSES[1]], rot: [0, 0.35, 0], children: [
		shape('Windows', 'windows', { color: 0x3a2a20, emissive: 0xffb347, emissiveIntensity: 2.6, shadow: false }),
		...[[3.6, 2.6], [-3.4, 2.9]].flatMap(([x, z], i) => [at(own('Lamp post ' + i, 'lamp', { shadow: false }), [x, 0, z]), { type: 'sphere', name: 'Lamp globe ' + i, r: 0.17, pos: [x + 0.42, 3.16, z], color: 0x40301c, emissive: 0xffc061, emissiveIntensity: 4, shadow: false }])
	] },
	// a lit house right on the beachfront: it comes into view as the turtle is drawn to it
	{ type: 'group', name: 'Beach house', pos: [5.4, ground(5.4, -15.5) - 0.1, -15.5], rot: [0, 0.12, 0], scale: 0.95, children: [
		own('Beach house walls', 'barHouse', { shadow: false }), shape('Beach house windows', 'barWindows', { color: 0x3a2a20, emissive: 0xffb347, emissiveIntensity: 3.4, shadow: false }),
		...[[3.1, 2.4], [-2.9, 2.7]].flatMap(([x, z], i) => [at(own('Beach lamp ' + i, 'lamp', { shadow: false }), [x, 0, z]), { type: 'sphere', name: 'Beach lamp globe ' + i, r: 0.22, pos: [x + 0.42, 3.16, z], color: 0x40301c, emissive: 0xffc061, emissiveIntensity: 5, shadow: false }, { ...shape('Beach lamp glow ' + i, 'disc', { color: 0x000000, emissive: 0xffa040, emissiveIntensity: 0.8, opacity: 0.35, side: 'double', shadow: false }), pos: [x + 0.42, 3.16, z + 0.05], rot: [PI / 2, 0, 0], scale: 0.9 }])
	] },
	{ type: 'group', name: 'Lamp on the turtle', pos: [-1.6, 0.9, -1.5], children: [{ type: 'light', name: 'Warm lamp light', kind: 'point', color: 0xff9a3c, intensity: 7, distance: 5.5, decay: 1.4, pos: [0, 0, 0] }] },
	// birds, and the other hatchlings
	gull('Gull 1', { pos: [12, 5, -14] }, 0.9), gull('Gull 2', { pos: [16, 6, -18] }, 0.9), gull('Gull 3', { pos: [20, 7, -16] }, 0.8),
	...SIBLINGS.map(([x, z], i) => at(own('Hatchling ' + (i + 1), 'sibling', { roughness: 0.5 }), [0.9 + x, 0.06 + ground(1, 0), z], { scale: 0.62 })),
	...[1, 2].map((i) => gull('Hunting gull ' + i, { pos: [0.9 + SIBLINGS[i * 2 - 1][0], 0.45, SIBLINGS[i * 2 - 1][1]] }, 0.85)),
	...[1, 2].map((i) => at(own('Feather ' + i, 'feather', { shadow: false }), [0.9 + SIBLINGS[i * 2 - 1][0], 0.02, SIBLINGS[i * 2 - 1][1]], { scale: 1.3 })),
	// the danger on the sand: a shadow and its gull, carried along with the turtle
	{ type: 'group', name: 'Danger on the sand', pos: [0, 0, 0], children: [
		at(shape('Gull shadow', 'disc', { opacity: 0.6, side: 'double', shadow: false }), [0, 0.035, 0], { scale: [0.95, 1, 0.42] }),
		gull('The gull', { pos: [0, 1.08, -0.1], rot: [0.62, 0.3, 0] }, 1.25), at(own('Falling feather', 'feather', { shadow: false }), [0.1, 0.04, 0.3], { scale: 1.7 })
	] },
	// the nest
	...[[-0.52, -0.5, 0.3], [-0.72, 0.16, -0.4], [-0.26, 0.66, 0.6], [0.36, -0.66, -0.2], [0.58, 0.5, 0.9]].map(([x, z, r], i) => ({ type: 'sphere', name: 'Egg ' + (i + 1), r: 0.27, scale: [1, 1.1, 1], pos: [x, -0.2, z], rot: [r, 0, r * 0.7], color: 0xf4e8d4, roughness: 0.55 })),
	{ type: 'group', name: 'Hatching egg', pos: [0, 0.13, 0], children: [
		shape('Egg bowl', 'eggBowl', { side: 'double', roughness: 0.55 }),
		{ ...shape('Egg crown', 'eggCrown', { side: 'double', roughness: 0.55 }), origin: [0, 0.57, 0] },
		...[0, 1, 2, 3, 4, 5].map((i) => { const a = ((i + 0.5) / 6) * PI * 2; return { ...shape('Egg piece ' + i, 'eggBit' + i, { side: 'double', roughness: 0.55 }), origin: [Math.cos(a) * 0.32, 0.36, Math.sin(a) * 0.32] }; }),
		...[0, 1, 2, 3].map((i) => shape('Crack ' + i, 'crack' + i, { side: 'double', shadow: false }))
	] },
	turtle('', { pos: [0, 0.09, 0] }, { pos: [0.5, 0.095, 0], rot: [0, -0.5, 0.1] }, [0.02, 0.5, 0.3], [0.2, -0.35, 0.18], [0.1, -0.45, 0.4]),
	// ---- under the surface
	turtle(' at sea', { pos: [SX, 2.75, 0], rot: [0.14, 0, 0.05] }, { pos: [0.49, 0.05, 0], rot: [0, -0.12, 0.04] }, [0.12, 0.28, 0], [0.2, -0.35, 0.18], [0.12, -0.7, 0]),
	at(shape('Seabed', 'seabed', { shadow: false }), [SX, 0, 0]),
	at(shape('Sea backdrop', 'dome', { side: 'double', shadow: false }), [SX, 0, 0]),
	{ type: 'plane', name: 'Sea surface', size: [80, 80], pos: [SX, SURF, 0], rot: [PI / 2, 0, 0], color: 0x3f9aa0, side: 'double', shadow: false },
	at(shape('Sun shafts', 'shafts', { opacity: 0.2, side: 'double', shadow: false }), [SX, 0, 0]),
	at(shape('Bubbles', 'bubbles', { emissive: 0x9fe6f2, emissiveIntensity: 0.55, opacity: 0.6, roughness: 0.05, shadow: false }), [SX + 6, 0, 0], { scale: [1.9, 1, 1] }),
	...[[-2.6, -3.4, 1.15], [3.4, -5, 1.4], [7.4, -3.1, 0.9], [12.2, -5.4, 1.5], [17.6, -4.8, 1.2]].map(([x, z, s], i) => at(shape('Kelp ' + (i + 1), 'kelp', { side: 'double', roughness: 0.7 }), [SX + x, bed(x) - 0.3, z], { scale: s })),
	coral(1, 'reef', 0.2, -2.1, 1.5), coral(2, 'fan', 1.7, -2.7, 1.5), coral(3, 'brain', -1.2, -1.9, 1.3), coral(4, 'tubes', 2.7, -1.8, 1.3), coral(5, 'anemone', 0.9, 0.5, 1), coral(6, 'reef', 4.8, -2.4, 1.7, -0.05), coral(7, 'brain', 5.9, -1.7, 1.1), coral(8, 'fan', 7.9, -2.6, 1.8), coral(9, 'anemone', 6.7, 0.5, 1.2), coral(10, 'tubes', 9.3, -2.2, 1.6), coral(11, 'reef', 11.4, -2.6, 1.7, bed(11.4)), coral(12, 'fan', 14.6, -3, 1.9, bed(14.6)), coral(13, 'brain', 13.2, -2.1, 1.5, bed(13.2)), coral(14, 'reef', 17.2, -3, 1.6, bed(17.2) - 0.1), coral(15, 'tubes', 20.4, -3.2, 1.8, bed(20.4) - 0.1),
	pack('Coral arch', 'aquarium-kit/CoralArch/glTF-Binary', 'coral-arch', 1, own('Coral arch shape', 'reef'), [SX + 3.6, -0.05, -3.4], { scale: 2.6, rot: [0, 0.4, 0] }, [0.05, 0.02]),
	pack('Coral branch 1', 'aquarium-kit/CoralBranch/glTF-Binary', 'coral-branch', 0, own('Coral branch shape 1', 'reef'), [SX - 0.4, -0.05, -3], { scale: 2.2 }, [0.05]),
	pack('Coral branch 2', 'aquarium-kit/CoralBranch/glTF-Binary', 'coral-branch', 0, own('Coral branch shape 2', 'reef'), [SX + 10.2, -0.1, -3.4], { scale: 2.6, rot: [0, 2, 0] }, [0.05]),
	...[[1.2, -4.4, 1.3], [6.6, -5, 1.7], [9, -4.2, 1.1], [15.4, -5.4, 1.6]].map(([x, z, s], i) => ({ ...own('Sea rock ' + (i + 1), 'rock', { roughness: 1, color: 0xffffff, emissive: 0x1c4a5c, emissiveIntensity: 0.55, shadow: false }), pos: [SX + x, bed(x), z], scale: [s * 1.4, s, s], rot: [0, i * 2, 0] })),
	at(own('Ruins', 'ruins', { shadow: false, roughness: 1 }), [SX + 11, -1.6, -13.5], { rot: [0, -0.25, 0], scale: 1.05 }),
	at(own('Fish school', 'fish', { roughness: 0.35, shadow: false }), [SX, 3, -3]),
	...FISH.map(([name, file, lods, s]) => reefFish(name, file, lods, s)),
	{ type: 'group', name: 'Danger at sea', pos: [SX, 2.6, 0], children: [{ type: 'group', name: 'The hunter', rot: [0, PI / 2, 0], pos: [0, 0, -0.35], children: [shape('Hunter body', 'hunter', { roughness: 0.4, side: 'double' })] }] },
	at(shape('Drifting seaweed', 'weed', { side: 'double', roughness: 0.6, shadow: false }), [SX + 17.5, SURF - 0.7, -4.6], { scale: 1.9 }),
	at(shape('Drifting seaweed two', 'weed', { side: 'double', roughness: 0.6, shadow: false }), [SX + 25.8, SURF - 0.7, -4.2], { scale: 2.1, rot: [0, 2, 0] }),
	// ---- cameras. The beach camera starts at the menu's view, goes in to the nest, then walks beside the turtle;
	// the places it goes to are empties. The dolly goes along with the turtle; the turning part of it is what a drag turns
	{ type: 'camera', name: 'Game camera', ...view([-3.1, 1.0, 3.1], [0.6, 0.62, -0.5]), fov: 46 },
	{ type: 'empty', name: 'Nest view', ...view([-2.0, 1.1, 3.0], [0.1, 0.12, 0]) },
	{ type: 'group', name: 'Camera dolly', pos: [0.15, 0.15, 0], children: [{ type: 'group', name: 'Dolly turns', children: [
		{ type: 'empty', name: 'Walk view', ...view([-2.05, 0.66, 2.7], [0.06, -0.08, 0]) },
		{ type: 'group', name: 'Letter place', ...view([-2.05, 0.66, 2.7], [0.06, -0.08, 0]), pos: [0.42, 0.6, 0.05], children: [at(shape('Letter trail', 'trail', { opacity: 0.8, side: 'double', shadow: false }), [-0.42, -0.36, 0], { rot: [PI / 2, 0, 0], scale: [0.5, 0.5, 0.36] })] }
	] }] },
	{ type: 'group', name: 'Sea dolly', pos: [SX, 2.75, 0], children: [{ type: 'group', name: 'Sea dolly turns', children: [
		{ type: 'camera', name: 'Sea camera', ...view([0.4, 0.26, 3.7], [0.05, -0.16, 0]), fov: 46 },
		{ type: 'group', name: 'Letter place at sea', pos: [0.44, 0.44, 0.2], children: [at(shape('Letter trail at sea', 'trail', { opacity: 0.8, side: 'double', shadow: false }), [0.1, -0.3, 0], { rot: [PI / 2, 0, -0.5], scale: [0.8, 0.3, 0.4] })] }
	] }] }
];
// the app finds a moving object by walking this list from the top every frame, so what moves stands first
const MOVES = /^(Turtle|Hatching egg|Camera dolly|Sea dolly|Danger|Game camera|Hatchling|Hunting gull|Crab|Feather|Gull|Fish|Clownfish|Blue tang|Angelfish|Kelp|Palm|Street lights|Beach house|Lamp on|Light turning|Horizon|Sea backdrop|Sea surface|Bubbles|Nest view|Flowers|Coral 5|Coral 9)/;
objects.sort((p, q) => MOVES.test(q.name) - MOVES.test(p.name) || 0);
module.exports = { core, SX, SURF, SUN, SHAPES, PICTURES, objects, shaders, SIBLINGS, FISH, NO_FOG: ['Sky at sunset', 'Horizon glow', 'Sea backdrop', 'Sea surface', 'Sun shafts', 'Light beam', 'Lighthouse lamp', 'Ruins'], ADD: ['Beach lamp glow 0', 'Beach lamp glow 1', 'Horizon glow', 'Light beam', 'Letter trail', 'Letter trail at sea', 'Sun shafts'] };
