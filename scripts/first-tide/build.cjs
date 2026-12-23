// Build games/first-tide/scene.tpscene.
//   1. a dev server of the core repo:  npx vite dev --port 5391
//   2. CORE_REPO=<core checkout> APP_URL=https://localhost:5391/ node scripts/first-tide/build.cjs
// It runs the core repo's author-templates.cjs on def.cjs, then swaps in the shapes of geo.cjs.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { def, SHAPES, PICTURES, NO_FOG, ADD } = require('./def.cjs');
const { G } = require('./props.cjs');
const root = path.resolve(__dirname, '../..');
const core = path.resolve(process.env.CORE_REPO || path.join(root, '../core'));
const { unzipSync, zipSync, strToU8, strFromU8 } = require(path.join(core, 'node_modules/fflate'));
{
	const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'first-tide-'));
	const file = path.join(tmp, 'def.json');
	fs.writeFileSync(file, JSON.stringify(def));
	execFileSync('node', ['scripts/author-templates.cjs', '--def', file, '--only', 'first-tide', '--out', tmp], { cwd: core, stdio: 'inherit' });
	const zip = unzipSync(new Uint8Array(fs.readFileSync(path.join(tmp, 'games/first-tide/scene.tpscene'))));
	const session = JSON.parse(strFromU8(zip['session.json']));
	let swapped = 0;
	for (const entry of session.objects) {
		const made = {}; // a shape used twice in one object is stored once
		const walk = (node) => {
			const geo = SHAPES[node.name], mat = geo && entry.materials.find((m) => m.uuid === node.material);
			if (geo) {
				if (!made[geo]) { made[geo] = crypto.randomUUID(); (entry.geometries ??= []).push(G[geo]().json(made[geo])); }
				node.geometry = made[geo];
				mat.vertexColors = true;
				if (ADD.includes(node.name)) { mat.blending = 2; mat.depthWrite = false; mat.transparent = true; }
				const { repeat, normalScale, ...maps } = PICTURES[node.name] ?? {};
				for (const [slot, file] of Object.entries(maps)) {
					const image = 'image-' + file + '-' + entry.object.uuid, texture = 'texture-' + file + '-' + entry.object.uuid;
					if (!(entry.images ??= []).some((i) => i.uuid === image)) {
						entry.images.push({ uuid: image, url: 'data:image/webp;base64,' + fs.readFileSync(path.join(__dirname, 'textures', file + '.webp')).toString('base64') });
						(entry.textures ??= []).push({ uuid: texture, name: file, mapping: 300, channel: 0, repeat: [1, 1], offset: [0, 0], center: [0, 0], rotation: 0, wrap: repeat ? [1000, 1000] : [1001, 1001], format: 1023, internalFormat: null, type: 1009, colorSpace: slot === 'normalMap' ? '' : 'srgb', minFilter: 1008, magFilter: 1006, anisotropy: 8, flipY: true, generateMipmaps: true, premultiplyAlpha: false, unpackAlignment: 4, image });
					}
					mat[slot] = texture;
				}
				if (maps.normalMap) { mat.normalMapType = 0; mat.normalScale = [normalScale ?? 1, normalScale ?? 1]; }
				swapped++;
			}
			if (NO_FOG.includes(node.name)) entry.materials.find((m) => m.uuid === node.material).fog = false;
			(node.children ?? []).forEach(walk);
		};
		walk(entry.object);
		const used = new Set();
		const note = (n) => { if (n.geometry) used.add(n.geometry); (n.children ?? []).forEach(note); };
		note(entry.object);
		if (entry.geometries) entry.geometries = entry.geometries.filter((g) => used.has(g.uuid));
	}
	if (swapped !== Object.keys(SHAPES).length) throw new Error('swapped ' + swapped + ' of ' + Object.keys(SHAPES).length + ' shapes');
	delete session.sharedGeometries;
	const index = JSON.parse(strFromU8(zip['assets/index.json']));
	// a picture on the HUD is named by what is in it
	for (const screen of session.hud.scene.screens) for (const el of screen.elements) {
		if (!/^\$picture:/.test(el.src ?? '')) continue;
		const bytes = fs.readFileSync(path.join(__dirname, 'textures', el.src.slice(9) + '.webp'));
		el.src = crypto.createHash('sha256').update(bytes).digest('hex');
		zip['assets/' + el.src + '.webp'] = new Uint8Array(bytes);
		index.push({ hash: el.src, name: 'progress bar.webp', kind: 'image', file: 'assets/' + el.src + '.webp' });
	}
	zip['assets/index.json'] = strToU8(JSON.stringify(index));
	zip['session.json'] = strToU8(JSON.stringify(session));
	const out = path.join(root, 'games/first-tide');
	fs.mkdirSync(out, { recursive: true });
	fs.writeFileSync(path.join(out, 'scene.tpscene'), zipSync(zip, { level: 9 }));
	if (!fs.existsSync(path.join(out, 'thumb.webp'))) fs.copyFileSync(path.join(tmp, 'games/first-tide/thumb.webp'), path.join(out, 'thumb.webp'));
	console.log('games/first-tide/scene.tpscene', fs.statSync(path.join(out, 'scene.tpscene')).size, 'bytes,', swapped, 'shapes');
}
