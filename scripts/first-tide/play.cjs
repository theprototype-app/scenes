// Play First Tide in a scripted browser and check the rules, with real key presses and taps.
//   CORE_REPO=<core> APP_URL=https://localhost:5391/ SHOTS=<dir> node scripts/first-tide/play.cjs [desktop] [phone]
//   SCENE=<file.tpscene>  another build of the scene   THROTTLE=6  a CPU six times slower (a mid-range phone)
// The scene is opened from a file, so its code is code from someone else (the app's own budget for it: 8 ms a
// frame, three frames over in ten seconds pauses it). `budget` watches that for the whole playthrough.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const core = path.resolve(process.env.CORE_REPO || path.join(root, '../core'));
const { chromium } = require(path.join(core, 'node_modules/playwright'));
const URL_ = process.env.APP_URL || 'https://localhost:5391/';
const SHOTS = process.env.SHOTS || path.join(require('os').tmpdir(), 'first-tide-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const SCENE = process.env.SCENE || path.join(root, 'games/first-tide/scene.tpscene');
const THROTTLE = Number(process.env.THROTTLE || 1);
const which = process.argv.slice(2).length ? process.argv.slice(2) : ['desktop', 'phone'];
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what); };

async function open(browser, context) {
	const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...context });
	await ctx.addInitScript(() => {
		for (const [k, v] of Object.entries({ debugStores: 'true', 'tp.testRun': 'true', hasSeenDisclaimer: 'true', hasSeenWelcome: 'true', 'errorReports:send': 'false' })) localStorage.setItem(k, v);
	});
	const page = await ctx.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push('page: ' + e.message.split('\n')[0]));
	// a local dev server has no signalling server beside it: that refusal is this machine's, not the scene's
	const local = (m) => /peerjs|\[net\] peer error/.test(m.text());
	page.on('console', (m) => m.type() === 'error' && !local(m) && errors.push('console: ' + m.text().slice(0, 300) + ' ' + (m.location().url || '').slice(0, 90)));
	await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
	await page.waitForFunction(() => !!window.__tp?.test.v1?.sessions && !!window.__tp.test.v1.hudDocs, null, { timeout: 180000 });
	await page.waitForTimeout(1500);
	// what the scene's own code costs, read every frame from the engine that runs it
	await page.evaluate(async () => {
		const { foreignSlots } = await import('/src/lib/sandbox/engine.js');
		const b = (window.__budget = { from: performance.now(), frames: 0, busy: 0, total: 0, max: 0, over: 0, overruns: 0, paused: 0, notices: 0, when: [], costs: [] });
		let last = 0;
		const read = () => {
			b.frames++;
			let used = 0;
			for (const s of foreignSlots()) {
				used += s.used;
				if (s.overruns > last) b.when.push(Math.round(performance.now() / 1000));
				last = s.overruns;
				b.overruns = Math.max(b.overruns, s.overruns); if (s.paused) b.paused++;
			}
			if (used > 0) { b.busy++; b.costs.push(+used.toFixed(1)); }
			if (used > 8) b.over++;
			b.total += used;
			b.max = Math.max(b.max, used);
			if (/was paused: it used too much time/.test(document.body.innerText)) b.notices++;
			requestAnimationFrame(read);
		};
		read();
	});
	if (THROTTLE > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
	await page.evaluate(async (b64) => {
		const s = window.__tp.test.v1;
		const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
		await s.sessions.applySession(await s.sessions.readSessionZip(bytes.buffer), { backup: false });
	}, fs.readFileSync(SCENE).toString('base64'));
	await page.evaluate(() => (window.__budget.opened = Math.round(performance.now() / 1000)));
	await page.waitForTimeout(3500);
	return { ctx, page, errors };
}
const tools = (page) => {
	const t = {
		/** what is on the HUD and where the turtle is, read from the page as a player sees it */
		look: () => page.evaluate(() => {
			const s = window.__tp.test.v1;
			const get = (st) => { let v; st.subscribe((x) => (v = x))(); return v; };
			const sea = get(s.objectsGroup).getObjectByName('Turtle at sea');
			const eye = String(get(s.cameraPreview?.cameraPreview ?? { subscribe: (f) => (f(null), () => {}) })?.uuid ?? '');
			const turtle = sea && eye && eye === get(s.objectsGroup).getObjectByName('Sea camera')?.uuid ? sea : get(s.objectsGroup).getObjectByName('Turtle');
			const shown = [...document.querySelectorAll('#hud-layer .hud-el')].filter((e) => e.offsetParent !== null || e.getClientRects().length).map((e) => ({ t: e.textContent.trim(), b: e.tagName === 'BUTTON', w: getComputedStyle(e).fontSize }));
			return { x: turtle.position.x, y: turtle.position.y, state: get(s.gameState.gameState)?.state, texts: shown.filter((e) => e.t).map((e) => e.t), buttons: shown.filter((e) => e.b).map((e) => e.t), letter: shown.find((e) => !e.b && /^[A-Z]$/.test(e.t) && parseFloat(e.w) > 50)?.t ?? '', word: shown.find((e) => !e.b && /^([A-Z] )+[A-Z]$/.test(e.t) && parseFloat(e.w) > 30)?.t.replace(/ /g, '') ?? '' };
		}),
		until: async (fn, what, ms = 15000) => {
			const end = Date.now() + ms;
			let v;
			while (Date.now() < end) { v = await t.look(); if (fn(v)) return v; await page.waitForTimeout(60); }
			check(false, what + ' (timed out: ' + JSON.stringify(v) + ')');
			return v;
		},
		shot: (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') }),
		play: async () => { await page.evaluate(() => window.__tp.test.v1.isLocked.set(true)); await page.waitForTimeout(2500); },
		button: (label) => page.locator('#hud-layer button:visible', { hasText: label }).first()
	};
	return t;
};
/** the word being typed: the HUD's bold letter is the next one */
const nextInWord = (page) => page.evaluate(() => { const el = [...document.querySelectorAll('#hud-layer .hud-el')].find((e) => e.getClientRects().length && /^([A-Z] )+[A-Z]$/.test(e.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) > 30); if (!el) return ''; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim() && Number(getComputedStyle(n.parentElement).fontWeight) >= 700) return n.textContent.trim(); return ''; });

const budget = async (page, name) => {
	const b = await page.evaluate(() => ({ ...window.__budget, seconds: (performance.now() - window.__budget.from) / 1000 }));
	console.log(`     ${name}: scene code ${(b.total / b.frames).toFixed(3)} ms a frame on average, ${b.max.toFixed(2)} ms at most, in ${b.busy} of ${b.frames} frames (CPU x${THROTTLE} slower)`);
	console.log(`     ${name}: ${(b.frames / b.seconds).toFixed(0)} pictures a second over the whole playthrough`);
	b.costs.sort((p, q) => q - p);
	if (b.busy) console.log('     dearest frames, ms: ' + b.costs.slice(0, 12).join(' ') + '; median ' + b.costs[b.costs.length >> 1] + (b.when.length ? '; over budget at second ' + b.when.join(', ') + ' (opened at ' + b.opened + ')' : ''));
	check(b.busy === 0, `${name}: the scene runs no code of its own (${b.busy} frames with any)`);
	check(b.paused === 0 && b.notices === 0, `${name}: the scene's code is never paused (${b.paused} frames, ${b.notices} with the notice)`);
	check(b.overruns === 0 && b.over === 0, `${name}: no frame goes over the app's budget for it (${b.over} frames, ${b.overruns} counted)`);
};
async function run(name, context, tap) {
	let page;
	const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
	try {
		const opened = await open(browser, context);
		page = opened.page;
		const errors = opened.errors;
		const t = tools(page);
		const other = (l) => (l === 'Q' ? 'P' : 'Q');
		const press = async (letter) => { if (tap) await t.button(new RegExp('^' + letter + '$')).tap(); else await page.keyboard.press('Key' + letter, { delay: 30 }); };
		await t.play();
		let v = await t.look();
		check(v.state === 'menu' && v.buttons.includes('Begin'), name + ': the menu shows Begin');
		await t.shot(name + '-0-menu');
		if (tap) await t.button('Begin').tap(); else await t.button('Begin').click();
		v = await t.until((s) => s.letter === 'H', 'the hatch asks for H');
		if (tap) check(v.buttons.filter((b) => /^[A-Z]$/.test(b)).length === 4, name + ': four big letters to tap');
		for (const l of 'HATCH') {
			await t.until((s) => s.letter === l, 'hatch letter ' + l);
			if (l === 'C') await t.shot(name + '-1-hatch');
			await press(l);
			await page.waitForTimeout(l === 'H' ? 500 : 350);
		}
		await page.waitForTimeout(1500);
		await t.shot(name + '-1b-out');
		v = await t.until((s) => s.buttons.includes('Keep going'), 'the first fact');
		check(v.texts.some((x) => /two months/.test(x)), name + ': fact 1 shows');
		await page.waitForTimeout(700);
		await t.shot(name + '-2-fact');
		await (tap ? t.button('Keep going').tap() : page.keyboard.press('Enter'));
		await t.until((s) => /^[A-Z]$/.test(s.letter), 'the first beach letter');
		// a wrong key at the checkpoint: no way back past it
		const letterNow = async () => (await t.look()).letter;
		const wrongPress = async () => { const l = await letterNow(); if (tap) { const b = (await t.look()).buttons.find((q) => /^[A-Z]$/.test(q) && q !== l); await press(b); } else await press(other(l)); };
		const start = (await t.look()).x;
		await wrongPress(); await page.waitForTimeout(1100);
		check(Math.abs((await t.look()).x - start) < 0.02, name + ': a wrong key at the checkpoint does not move the turtle back');
		const beach = async (end, half) => {
			for (let i = 0; i < 60; i++) {
				const s = await t.look();
				if (s.buttons.includes('Keep going') || (!s.letter && s.x >= end - 0.6)) break;
				if (!s.letter) { await page.waitForTimeout(100); continue; }
				const from = s.x;
				await press(s.letter);
				await page.waitForTimeout(tap ? 260 : 160);
				if (half && i === 4) await t.shot(name + '-3b-moving');
				if (i === 1) { await page.waitForTimeout(700); const a = (await t.look()).x; check(a > from + 0.3, name + ': a right key moves it on (' + from.toFixed(2) + ' to ' + a.toFixed(2) + ')'); }
				if (half && i === 5) {
					await page.waitForTimeout(700);
					await t.shot(name + '-3-beach');
					if (process.env.THUMB && !tap) {
						// the card: this moment without the HUD
						const hide = await page.addStyleTag({ content: '#hud-layer, .shell-chip, button, #play-notice { visibility: hidden !important }' });
						await page.waitForTimeout(200); await page.screenshot({ path: process.env.THUMB }); await hide.evaluate((e) => e.remove());
					}
					const a = (await t.look()).x;
					await wrongPress(); await page.waitForTimeout(260); await t.shot(name + '-4-wrong'); await page.waitForTimeout(900);
					const b = (await t.look()).x;
					check(b < a - 0.15, name + ': a wrong key slides it back (' + a.toFixed(2) + ' to ' + b.toFixed(2) + ')');
					for (let k = 0; k < (half === 2 ? 3 : 16); k++) { await wrongPress(); await page.waitForTimeout(120); }
					await page.waitForTimeout(1000);
					const c = (await t.look()).x;
					if (half === 1) check(Math.abs(c - start) < 0.05, name + ': many wrong keys stop at the checkpoint (' + c.toFixed(2) + ')');
				}
				await page.waitForTimeout(60);
			}
		};
		await beach(6.5, 1);
		await t.until((s) => s.buttons.includes('Keep going'), 'the second fact');
		await page.waitForTimeout(500); await t.shot(name + '-5-fact');
		await (tap ? t.button('Keep going').tap() : page.keyboard.press('Enter'));
		await t.until((s) => /^[A-Z]$/.test(s.letter), 'stretch two');
		const cp = (await t.look()).x;
		for (let k = 0; k < 4; k++) { await wrongPress(); await page.waitForTimeout(120); }
		await page.waitForTimeout(900);
		check(Math.abs((await t.look()).x - cp) < 0.05, name + ': the second checkpoint holds (' + cp.toFixed(2) + ')');
		await beach(12, 0);
		await page.waitForTimeout(1300); await t.shot(name + '-6-shore');
		v = await t.until((s) => s.x < -150 && !!s.word, 'the sea level');
		check(v.x < -150, name + ': the sea level is reached by typing');
		await page.waitForTimeout(700);
		const sea = async (shotName) => {
			for (let i = 0; i < 80; i++) {
				const s = await t.look();
				if (s.buttons.includes('Keep going') || s.state === 'over') break;
				const l = await nextInWord(page);
				if (!l) { await page.waitForTimeout(120); continue; }
				await press(l);
				await page.waitForTimeout(tap ? 260 : 170);
				if (i === 9) {
					await page.waitForTimeout(1500); await t.shot(shotName);
					const a = (await t.look()).x; const n = await nextInWord(page);
					if (tap) await press((await t.look()).buttons.find((q) => /^[A-Z]$/.test(q) && q !== n)); else await press(other(n));
					await page.waitForTimeout(1100);
					const b = (await t.look()).x;
					check(b <= a + 0.02, name + ': a wrong key in the sea never moves it on (' + a.toFixed(2) + ' to ' + b.toFixed(2) + ')');
				}
			}
		};
		await sea(name + '-7-swim');
		v = await t.until((s) => s.buttons.includes('Keep going'), 'the third fact');
		check(v.texts.some((x) => /several years/.test(x)), name + ': fact 3 shows in the sea');
		await page.waitForTimeout(500); await t.shot(name + '-8-fact');
		await (tap ? t.button('Keep going').tap() : page.keyboard.press('Enter'));
		await page.waitForTimeout(600);
		await sea(name + '-9-swim2');
		v = await t.until((s) => s.state === 'over', 'the end card');
		await page.waitForTimeout(1200);
		v = await t.look();
		check(v.texts.some((x) => /look up a sea turtle group near you/.test(x)), name + ': the end card shows, with no charity named');
		await t.shot(name + '-10-end');
		const snd = await page.evaluate(async () => { try { const m = await import('/src/lib/soundRuntime.js'); return m.soundEntries().map((e) => [e.id, e.buffered, e.playing, e.fired]); } catch (e) { return String(e); } });
		if (Array.isArray(snd)) {
			check(snd.length === 16 && snd.every((e) => e[1]), name + ': all ' + snd.length + ' sounds loaded');
			check(snd.filter((e) => e[2]).length === 3 && snd.filter((e) => /voice/.test(e[0])).every((e) => e[3] >= 1), name + ': three loops play, each fact was read');
		} else console.log('sound: ' + snd);
		await (tap ? t.button('Hatch again').tap() : t.button('Hatch again').click());
		await t.until((s) => s.letter === 'H' && s.x < 1, 'Hatch again starts over');
		check((await t.look()).letter === 'H', name + ': Hatch again starts from the nest');
		check(errors.length === 0, name + ': no console errors ' + JSON.stringify([...new Set(errors)].slice(0, 8)));
	} catch (e) {
		check(false, name + ': the playthrough stopped: ' + String(e.message).split('\n')[0]);
	} finally {
		if (page) await budget(page, name).catch((e) => check(false, name + ': budget ' + e.message));
		await browser.close();
	}
}
(async () => {
	if (which.includes('desktop')) await run('desktop', { viewport: { width: 1280, height: 720 } }, false);
	if (which.includes('phone')) await run('phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }, true);
	console.log(bad ? bad + ' FAILED' : 'ALL PASSED');
	process.exit(bad ? 1 : 0);
})();
