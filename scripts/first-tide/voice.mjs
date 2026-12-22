// First Tide: the facts read aloud, made offline with Kokoro-82M (Apache-2.0 model, voice af_heart).
//   npm i kokoro-js in a scratch folder, then: node scripts/first-tide/voice.mjs <that folder>
// The app has no node that speaks text, so the speech ships as sound files.
import { readFileSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(path.resolve(process.argv[2]), 'x.js'));
const { KokoroTTS } = await import(pathToFileURL(req.resolve('kokoro-js')).href).then((m) => m.default ?? m);
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
mkdirSync(path.join(here, 'audio'), { recursive: true });
for (const [key, f] of Object.entries(JSON.parse(readFileSync(path.join(here, 'facts.json'), 'utf8')))) {
	const wav = path.join(here, 'audio', 'voice-' + key + '.wav');
	await (await tts.generate(f.title + '. ' + f.text, { voice: 'af_heart', speed: 0.88 })).save(wav);
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-18', '-ar', '44100', '-ac', '1', '-map_metadata', '-1', '-b:a', '56k', wav.replace('.wav', '.mp3')]);
	rmSync(wav);
	console.log('voice-' + key);
}
