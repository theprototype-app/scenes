// First Tide: every sound except the voice, synthesised here from a seed (no samples, CC0).
//   node scripts/first-tide/audio.mjs        writes audio/*.mp3 (needs ffmpeg)
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'audio');
mkdirSync(OUT, { recursive: true });
const SR = 44100;
let seed = 20261222;
const rnd = () => {
	seed = (seed + 0x6d2b79f5) >>> 0;
	let t = seed;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

/** write a mono mp3 at a peak level */
function save(name, buf, peak = 0.8, kbps = 64) {
	let m = 0;
	for (const v of buf) m = Math.max(m, Math.abs(v));
	const pcm = Buffer.alloc(buf.length * 2);
	for (let i = 0; i < buf.length; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (buf[i] / (m || 1)) * peak)) * 32767), i * 2);
	const h = Buffer.alloc(44);
	h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
	h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28);
	h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
	const wav = path.join(OUT, name + '.wav');
	writeFileSync(wav, Buffer.concat([h, pcm]));
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-map_metadata', '-1', '-b:a', kbps + 'k', path.join(OUT, name + '.mp3')]);
	rmSync(wav);
}

/** noise that loops: generated long, its tail crossfaded into its head */
function loopNoise(len, filter) {
	const x = SR * 2;
	const raw = new Float64Array(len + x);
	for (let i = 0; i < raw.length; i++) raw[i] = filter(rnd() * 2 - 1);
	const out = raw.slice(0, len);
	for (let i = 0; i < x; i++) { const k = i / x; out[i] = raw[i] * Math.sqrt(k) + raw[len + i] * Math.sqrt(1 - k); }
	return out;
}
const lowpass = (hz) => { let y = 0; const a = 1 - Math.exp((-2 * Math.PI * hz) / SR); return (v) => (y += a * (v - y)); };
const chain = (...f) => (v) => f.reduce((a, g) => g(a), v);
const highpass = (hz) => { const lp = lowpass(hz); return (v) => v - lp(v); };

// ---- waves on the sand: a 45 s loop, five swells that each rush in and hiss away
{
	const len = SR * 45;
	const body = loopNoise(len, chain(lowpass(420), lowpass(420)));
	const hiss = loopNoise(len, chain(highpass(900), lowpass(5200)));
	const far = loopNoise(len, chain(lowpass(160), lowpass(160)));
	const out = new Float64Array(len);
	const starts = [1, 10.5, 18.5, 28.5, 37];
	const size = [1, 0.7, 0.95, 0.75, 0.85];
	for (let i = 0; i < len; i++) {
		const t = i / SR;
		let b = 0, h = 0;
		for (let k = 0; k < 5; k++) {
			let d = t - starts[k];
			if (d < -4) d += 45; // the last wave drains over the loop point
			const rise = d < 0 ? 0 : d < 2.6 ? Math.sin((d / 2.6) * Math.PI * 0.5) ** 2 : Math.exp(-(d - 2.6) / 1.9);
			b += rise * size[k];
			const e = d - 1.4;
			h += (e < 0 ? 0 : e < 1.5 ? (e / 1.5) ** 2 : Math.exp(-(e - 1.5) / 2.4)) * size[k];
		}
		out[i] = body[i] * (0.5 + b * 3.4) + hiss[i] * (0.012 + h * 0.2) + far[i] * 1.6;
	}
	save('waves', out, 0.8, 72);
}

// ---- under the surface: a slow low rumble and a few bubbles, 30 s
{
	const len = SR * 30;
	const low = loopNoise(len, chain(lowpass(190), lowpass(190), lowpass(260)));
	const out = new Float64Array(len);
	for (let i = 0; i < len; i++) { const t = i / SR; out[i] = low[i] * (1.1 + 0.45 * Math.sin((2 * Math.PI * t) / 10) + 0.25 * Math.sin((2 * Math.PI * t) / 6)); }
	let m = 0; for (const v of out) m = Math.max(m, Math.abs(v));
	for (let k = 0; k < 26; k++) {
		const at = Math.floor(rnd() * len), f0 = 320 + rnd() * 520, d = 0.05 + rnd() * 0.07, a = m * (0.05 + rnd() * 0.12);
		let ph = 0;
		for (let i = 0; i < d * SR * 3; i++) { const t = i / SR; ph += (2 * Math.PI * f0 * (1 + t * 5)) / SR; out[(at + i) % len] += Math.sin(ph) * a * Math.exp(-t / d) * Math.min(1, i / 120); }
	}
	save('under', out, 0.7, 48);
}

// ---- the music: 64 s, D major, four slow chords twice, a pad and a few harp notes with a long echo
{
	const len = SR * 64;
	const dry = new Float64Array(len);
	const wet = new Float64Array(len);
	const add = (at, n, dur, fn, send) => {
		const s = Math.floor(at * SR), c = Math.floor(dur * SR), w = 2 * Math.PI * midi(n);
		for (let i = 0; i < c; i++) { const v = fn(i / SR, w); dry[(s + i) % len] += v; wet[(s + i) % len] += v * send; }
	};
	const chords = [[38, 57, 61, 64, 66], [35, 54, 57, 62, 66], [43, 55, 59, 62, 66], [45, 57, 59, 64, 69], [38, 57, 62, 64, 69], [42, 57, 61, 64, 69], [43, 55, 59, 62, 69], [45, 57, 61, 62, 64]];
	chords.forEach((ch, c) => ch.forEach((n, j) => {
		const dur = 11.5, a = j === 0 ? 0.13 : 0.055, det = 1 + (rnd() - 0.5) * 0.004;
		add(c * 8, n, dur, (t, w) => {
			const env = Math.min(1, t / 3) ** 1.4 * Math.min(1, (dur - t) / 3.6) ** 1.4;
			const vib = 1 + 0.0012 * Math.sin(t * 4.1 + j);
			return a * env * (Math.sin(w * t * vib) + 0.55 * Math.sin(w * det * t) + 0.16 * Math.sin(2 * w * t) * (0.6 + 0.4 * Math.sin(t * 0.7 + j)) + 0.05 * Math.sin(3 * w * t));
		}, 0.5);
	}));
	// harp: a wandering line on the D pentatonic, about one note every two seconds, never on a grid too strictly
	const scale = [62, 64, 66, 69, 71, 74, 76, 78, 81];
	let at = 2, i = 4;
	while (at < 62) {
		i = Math.max(0, Math.min(scale.length - 1, i + Math.round((rnd() - 0.5) * 5)));
		const vel = 0.09 + rnd() * 0.08;
		const pluck = (n, v) => add(at + (rnd() - 0.5) * 0.04, n, 3.4, (t, w) => v * Math.min(1, t / 0.006) * (Math.exp(-t / 1.1) * Math.sin(w * t) + 0.35 * Math.exp(-t / 0.45) * Math.sin(2 * w * t) + 0.12 * Math.exp(-t / 0.16) * Math.sin(3.01 * w * t)), 1.1);
		pluck(scale[i], vel);
		if (rnd() < 0.24) pluck(scale[Math.max(0, i - 3)], vel * 0.7);
		at += [1, 1.5, 2, 2, 3, 4][Math.floor(rnd() * 6)];
	}
	// a small reverb: eight combs run twice round the loop so its tail wraps
	const rev = new Float64Array(len);
	for (const [d, g] of [[1557, 0.86], [1617, 0.86], [1491, 0.87], [1422, 0.87], [2277, 0.85], [2356, 0.84], [3188, 0.83], [3556, 0.82]]) {
		const line = new Float64Array(d); let p = 0; const lp = lowpass(2600);
		for (let r = 0; r < 2; r++) for (let k = 0; k < len; k++) { const y = line[p]; line[p] = wet[k] + lp(y) * g; p = (p + 1) % d; if (r) rev[k] += y; }
	}
	const out = new Float64Array(len);
	for (let k = 0; k < len; k++) out[k] = dry[k] + rev[k] * 0.09;
	save('music', out, 0.8, 80);
}

// ---- one-shots
const shot = (name, dur, fn, peak, kbps = 64) => { const b = new Float64Array(Math.floor(dur * SR)); for (let i = 0; i < b.length; i++) b[i] = fn(i / SR, i) * Math.min(1, (b.length - i) / 400); save(name, b, peak, kbps); };
const kalimba = (n) => (t) => { const w = 2 * Math.PI * midi(n); return Math.min(1, t / 0.004) * (Math.exp(-t / 0.5) * Math.sin(w * t) + 0.3 * Math.exp(-t / 0.12) * Math.sin(2.76 * w * t) + 0.1 * Math.exp(-t / 0.25) * Math.sin(2 * w * t)); };
[69, 71, 74, 76, 78].forEach((n, i) => shot('note' + i, 1.3, kalimba(n), 0.5));
shot('word', 2.2, (t) => [[74, 0], [78, 0.11], [81, 0.22]].reduce((a, [n, d]) => a + (t > d ? kalimba(n)(t - d) : 0), 0), 0.5);
{ const lp = chain(highpass(350), lowpass(1500)); shot('slide', 0.55, (t) => lp(rnd() * 2 - 1) * Math.sin(Math.min(1, t / 0.5) * Math.PI) * 1.6 + 0.5 * Math.sin(2 * Math.PI * (175 - 60 * t) * t) * Math.exp(-t / 0.12), 0.35); }
{ const lp = chain(highpass(1200), lowpass(6000)); shot('crack', 0.3, (t) => lp(rnd() * 2 - 1) * (Math.exp(-t / 0.012) + 0.7 * (t > 0.06 ? Math.exp(-(t - 0.06) / 0.01) : 0) + 0.4 * (t > 0.13 ? Math.exp(-(t - 0.13) / 0.02) : 0)) + 0.25 * Math.sin(2 * Math.PI * 620 * t) * Math.exp(-t / 0.02), 0.5); }
{ const lp = lowpass(2400); const lp2 = lowpass(700); shot('splash', 2.6, (t) => { const v = rnd() * 2 - 1; return lp(v) * Math.min(1, t / 0.12) * Math.exp(-t / 0.5) + lp2(v) * 2.2 * Math.min(1, t / 0.4) * Math.exp(-t / 0.8); }, 0.6); }
// a gull: three falling calls, each a buzzy glide
shot('cry', 1.9, (t) => { let v = 0; for (const [s, d, f] of [[0, 0.5, 1500], [0.55, 0.42, 1420], [1.02, 0.6, 1320]]) { const u = (t - s) / d; if (u < 0 || u > 1) continue; const ph = 2 * Math.PI * f * d * (u + 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.4)) - 0.2 * u * u); v += Math.sin(Math.PI * u) ** 0.6 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph + 0.4) + 0.28 * Math.sin(3 * ph)) * (0.8 + 0.2 * Math.sin(t * 260)); } return v; }, 0.4);
// a heart, for when something is near: a loop of 0.9 s beats
shot('heart', 1.8, (t) => { let v = 0; for (const s of [0, 0.26, 0.9, 1.16]) { const u = t - s; if (u >= 0) v += Math.sin(2 * Math.PI * (62 - 60 * Math.min(0.3, u)) * u) * Math.exp(-u / 0.07) * Math.min(1, u / 0.008); } return v; }, 0.8);
console.log('audio written to', OUT);
