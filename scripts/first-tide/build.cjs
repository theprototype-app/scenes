// Build games/first-tide/scene.tpscene.
//   1. a dev server of the core repo:  npx vite dev --port 5391
//   2. CORE_REPO=<core checkout> APP_URL=https://localhost:5391/ node scripts/first-tide/build.cjs
// It runs the core repo's author-templates.cjs on def.cjs, then swaps in the shapes of geo.cjs.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { def, SHAPES, NO_FOG } = require('./def.cjs');
const { G } = require('./geo.cjs');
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
		const walk = (node) => {
			const geo = SHAPES[node.name];
			if (geo) {
				const uuid = crypto.randomUUID();
				(entry.geometries ??= []).push(G[geo]().json(uuid));
				node.geometry = uuid;
				const mat = entry.materials.find((m) => m.uuid === node.material);
				mat.vertexColors = true;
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
	zip['session.json'] = strToU8(JSON.stringify(session));
	const out = path.join(root, 'games/first-tide');
	fs.mkdirSync(out, { recursive: true });
	fs.writeFileSync(path.join(out, 'scene.tpscene'), zipSync(zip, { level: 9 }));
	if (!fs.existsSync(path.join(out, 'thumb.webp'))) fs.copyFileSync(path.join(tmp, 'games/first-tide/thumb.webp'), path.join(out, 'thumb.webp'));
	console.log('games/first-tide/scene.tpscene', fs.statSync(path.join(out, 'scene.tpscene')).size, 'bytes,', swapped, 'shapes');
}
