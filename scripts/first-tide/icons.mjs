// First Tide: the little turtle and the flag on the progress bar, painted by distance functions (no image editor)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'textures');
const cover = (d) => Math.max(0, Math.min(1, 0.5 - d));
const ell = (x, y, cx, cy, a, b, t = 0) => { const c = Math.cos(t), s = Math.sin(t), X = ((x - cx) * c + (y - cy) * s) / a, Y = (-(x - cx) * s + (y - cy) * c) / b; return (Math.hypot(X, Y) - 1) * Math.min(a, b); };
const draw = (name, w, h, layers) => {
	const px = Buffer.alloc(w * h * 4);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		let r = 0, g = 0, b = 0, a = 0;
		for (const [f, c] of layers) { const k = cover(f(x + 0.5, y + 0.5)); r += (c[0] - r) * k; g += (c[1] - g) * k; b += (c[2] - b) * k; a += (255 - a) * k; }
		px.set([r, g, b, a], (y * w + x) * 4);
	}
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', w + 'x' + h, '-i', '-', '-c:v', 'libwebp', '-quality', '90', path.join(OUT, name + '.webp')], { input: px });
};
const line = [40, 60, 40], skin = [140, 205, 90], shell = [60, 130, 70], pale = [236, 226, 170];
const turtle = (g) => [[(x, y) => ell(x, y, 38, 84, 26, 11, 0.5) - g, 0], [(x, y) => ell(x, y, 84, 86, 28, 11, -0.55) - g, 0], [(x, y) => ell(x, y, 58, 58, 46, 32) - g, 1], [(x, y) => ell(x, y, 116, 40, 24, 22) - g, 0]];
draw('icon', 150, 112, [
	...turtle(5).map(([f]) => [f, line]), [(x, y) => ell(x, y, 38, 84, 26, 11, 0.5), skin], [(x, y) => ell(x, y, 84, 86, 28, 11, -0.55), skin], [(x, y) => ell(x, y, 98, 56, 18, 13, -0.5), skin],
	[(x, y) => ell(x, y, 58, 60, 46, 30), pale], [(x, y) => ell(x, y, 58, 54, 43, 28), shell], ...[[36, 50], [58, 42], [80, 52], [47, 64], [70, 66]].map(([cx, cy]) => [(x, y) => ell(x, y, cx, cy, 10, 8), [96, 172, 92]]),
	[(x, y) => ell(x, y, 116, 40, 24, 22), skin], [(x, y) => ell(x, y, 121, 36, 9, 10), [255, 255, 255]], [(x, y) => ell(x, y, 123, 37, 5.5, 7), [20, 20, 20]], [(x, y) => ell(x, y, 125, 34, 2, 2), [255, 255, 255]]
]);
const flag = (x, y, g) => { const top = 14 + Math.sin(x / 13) * 4, b = Math.max(top - y, y - top - 42, 24 - x, x - 86); return b - g; };
draw('flag', 100, 104, [[(x, y) => Math.max(Math.abs(x - 20) - 6, 6 - y, y - 100), line], [(x, y) => flag(x, y, 4), line], [(x, y) => flag(x, y, 0), [255, 255, 255]], [(x, y) => { const top = 14 + Math.sin(x / 13) * 4, c = (Math.floor((x - 24) / 10.4) + Math.floor((y - top) / 10.5)) % 2; return c ? 1 : flag(x, y, 0); }, [30, 30, 34]], [(x, y) => Math.max(Math.abs(x - 20) - 3, 8 - y, y - 98), [214, 178, 120]]]);
