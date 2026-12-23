// Play First Tide in a scripted browser and check the rules, with real key presses and taps.
//   CORE_REPO=<core> APP_URL=https://localhost:5391/ SHOTS=<dir> node scripts/first-tide/play.cjs [run ...]
//   runs: calm-desktop calm-phone calm-fold survive-desktop survive-phone survive-fold (all of them without a name)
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
const which = process.argv.slice(2);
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
			const seaView = turtle === sea, turns = get(s.objectsGroup).getObjectByName(seaView ? 'Sea dolly turns' : 'Dolly turns');
			return { x: turtle.position.x, y: turtle.position.y, seen: turtle.visible, inland: turtle.rotation.y, yaw: Math.round((2 * Math.atan2(turns.quaternion.y, turns.quaternion.w) * 180) / Math.PI), seaView, state: get(s.gameState.gameState)?.state, texts: shown.filter((e) => e.t).map((e) => e.t), buttons: shown.filter((e) => e.b).map((e) => e.t), letter: shown.find((e) => !e.b && /^[A-Z]$/.test(e.t) && parseFloat(e.w) > 50)?.t ?? '', word: shown.find((e) => !e.b && /^([A-Z] )+[A-Z]$/.test(e.t) && parseFloat(e.w) > 30)?.t.replace(/ /g, '') ?? '' };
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
const SIZES = {
	desktop: [{ viewport: { width: 1280, height: 720 } }, false],
	phone: [{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: PHONE_UA() }, true],
	fold: [{ viewport: { width: 820, height: 900 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, userAgent: PHONE_UA() }, true]
};
function PHONE_UA() { return 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'; }

async function run(name) {
	const [mode, size] = name.split('-'), [context, tap] = SIZES[size], brave = mode === 'survive';
	let page;
	const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
	try {
		const opened = await open(browser, context);
		page = opened.page;
		const t = tools(page), wait = (ms) => page.waitForTimeout(ms), shot = (n) => t.shot(name + '-' + n), W = context.viewport.width, H = context.viewport.height;
		const cdp = await page.context().newCDPSession(page);
		// a finger lands where the button is drawn (Playwright's own tap waits for two still pictures, long on a slow CPU)
		const finger = async (label) => { const spot = await page.evaluate((label) => { const e = [...document.querySelectorAll('#hud-layer button')].find((b) => b.getClientRects().length && b.textContent.trim() === label); const r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, label); if (!spot) throw new Error('no button ' + label); await page.touchscreen.tap(...spot); };
		const press = async (l) => { if (tap) await finger(l); else await page.keyboard.press('Key' + l, { delay: 30 }); };
		const click = async (label) => { if (tap) await finger(label); else await t.button(label).click(); };
		const drag = async (dx) => {
			const y = H * 0.36, x0 = W / 2 - dx / 2, step = (i) => x0 + (dx * i) / 16;
			if (tap) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] }); for (let i = 1; i <= 16; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: step(i), y }] }); await wait(35); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
			else { await page.mouse.move(x0, y); await page.mouse.down(); for (let i = 1; i <= 16; i++) { await page.mouse.move(step(i), y); await wait(35); } await page.mouse.up(); }
		};
		const wrongLetter = async () => { const s = await t.look(), want = s.letter || (await nextInWord(page)); return tap ? s.buttons.find((b) => /^[A-Z]$/.test(b) && b !== want) : want === 'Q' ? 'P' : 'Q'; };
		const want = async () => { const s = await t.look(); return s.letter || (s.word ? await nextInWord(page) : ''); };
		const pace = tap ? 260 : 170;

		await t.play();
		let v = await t.look();
		check(v.state === 'menu' && v.buttons.includes('Calm') && v.buttons.includes('Survive'), `${name}: the menu offers Calm and Survive`);
		await shot('0-menu');
		await click(brave ? 'Survive' : 'Calm');
		await t.until((s) => s.letter === 'H', 'the hatch asks for H');
		await wait(3200);
		if (tap) check((await t.look()).buttons.filter((b) => /^[A-Z]$/.test(b)).length === 4, `${name}: four letters to tap`);
		for (const l of 'HATCH') { await t.until((s) => s.letter === l, 'hatch letter ' + l); await press(l); await wait(500); if (l === 'C') await shot('1-hatch'); }
		await wait(900); await shot('1b-head'); await wait(1000); await shot('1c-flipper'); await wait(1300); await shot('1d-over');
		v = await t.until((s) => s.buttons.includes('Keep going'), 'the first fact');
		check(v.texts.some((x) => /two months/.test(x)), `${name}: fact 1 shows`);
		await shot('2-fact');
		await (tap ? click('Keep going') : page.keyboard.press('Enter'));
		await t.until((s) => /^[A-Z]$/.test(s.letter), 'the first beach letter');
		const start = (await t.look()).x;

		// looking round: a drag turns the camera and moves nothing else, a tap does not, typing brings it back
		await drag(tap ? 180 : 260); await wait(300);
		v = await t.look();
		check(Math.abs(v.yaw) > 25 && Math.abs(v.x - start) < 0.02, `${name}: a drag turns the camera (${v.yaw} degrees) and nothing else`);
		await shot('3-look');
		if (tap) await page.touchscreen.tap(W / 2 - 60, H * 0.36); else await page.mouse.click(W / 2 - 300, H * 0.36);
		await wait(900);
		check(Math.abs((await t.look()).yaw - v.yaw) <= 2, `${name}: a tap on the picture does not turn it`);
		const right = async () => { const l = await want(); if (l) await press(l); return l; };
		await right(); await wait(1700);
		v = await t.look();
		check(Math.abs(v.yaw) < 3 && v.x > start + 0.3, `${name}: the next letter is heard and the camera eases back (${v.yaw} degrees, ${start.toFixed(2)} to ${v.x.toFixed(2)})`);

		if (brave) {
			// too slow: the shadow, the gull, the card, and another go
			await wait(tap ? 7000 : 4500); await shot('4-shadow');
			v = await t.until((s) => s.buttons.includes('Try again'), 'the gull is faster', 25000);
			check(v.texts.some((x) => /sea birds, foxes, raccoons/.test(x)) && !v.seen, `${name}: too slow on the beach: the turtle is taken, and the note says by whom`);
			await shot('4b-taken');
			await (tap ? click('Try again') : page.keyboard.press('Enter'));
			v = await t.until((s) => /^[A-Z]$/.test(s.letter), 'another go'); await wait(1100); v = await t.look();
			check(v.seen && Math.abs(v.x - 1) < 0.05, `${name}: Try again starts from the last checkpoint (${v.x.toFixed(2)})`);
		}
		await wait(300);
		// a right letter moves on, a wrong one slides back, never past the checkpoint
		for (let i = 0; i < 3; i++) { await right(); await wait(pace); }
		await wait(900); const a = (await t.look()).x; await shot('5-beach');
		await press(await wrongLetter()); await wait(1200); const b = (await t.look()).x;
		check(b < a - 0.15, `${name}: a wrong letter slides it back (${a.toFixed(2)} to ${b.toFixed(2)})`);
		for (let i = 0; i < (brave ? 4 : 9); i++) { await press(await wrongLetter()); await wait(110); } // each one also lets the danger nearer
		await wait(1100);
		v = await t.look();
		check(brave ? v.x > 0.95 && v.x < b : Math.abs(v.x - 1) < 0.05, `${name}: and no further than the checkpoint (${v.x.toFixed(2)})`);
		const typeUntil = async (stop, what, each) => { for (let i = 0; i < 130; i++) { const s = await t.look(); if (stop(s)) return s; if (s.buttons.includes('Try again')) { console.log('     ' + name + ': taken while typing at x ' + s.x.toFixed(1)); await click('Try again'); await wait(300); continue; } const l = await want(); if (!l) { await wait(80); continue; } if (each && (await each(i, s)) === 'again') continue; await press(l); await wait(pace); } check(false, name + ': ' + what); return t.look(); };
		v = await typeUntil((s) => s.buttons.includes('Keep going'), 'the end of the first stretch');
		check(v.texts.some((x) => /often crawl inland/.test(x)), `${name}: fact 2 shows, about lights`);
		await wait(400); await shot('6-fact');
		await (tap ? click('Keep going') : page.keyboard.press('Enter'));
		await t.until((s) => /^[A-Z]$/.test(s.letter), 'stretch two');
		let letters = 0, lured = false;
		await typeUntil((s) => !s.letter && s.x > 11.4, 'the end of the second stretch', async () => {
			letters++;
			if (letters === 6) await shot('7-lamps');
			if (letters !== 6 || !brave || lured) return;
			lured = true;
			await wait(tap ? 6500 : 4800); const s = await t.look(); await shot('7b-inland');
			check(s.inland > 0.3 && s.seen, `${name}: in the light it turns inland (${((s.inland * 180) / Math.PI).toFixed(0)} degrees)`);
			const e = await t.until((q) => q.texts.some((x) => /drew it inland/.test(x)), 'the light draws it inland', 20000); await wait(1800);
			const after = await t.look();
			check(after.x < s.x + 0.05 && after.seen && !after.buttons.includes('Try again'), `${name}: and that only sets it back (${s.x.toFixed(2)} to ${after.x.toFixed(2)})`);
			return e ? 'again' : 'again';
		});
		await shot('8-shore');
		v = await t.until((s) => s.seaView && !!s.word, 'the sea');
		check(v.seaView, `${name}: the sea is reached by typing`);
		await wait(500);
		if (!brave) { await drag(tap ? 200 : 900); await wait(400); v = await t.look(); check(Math.abs(v.yaw) > 1 && Math.abs(v.yaw) <= 13, `${name}: under water a drag turns only a little (${v.yaw} degrees)`); await shot('9-look'); }
		if (brave) {
			await wait(tap ? 8500 : 6000); await shot('9-hunter');
			v = await t.until((s) => s.buttons.includes('Try again'), 'the fish is faster', 25000);
			check(v.texts.some((x) => /eaten by seabirds and fish/.test(x)) && !v.seen, `${name}: too slow in the sea: a fish takes it, and the note says so`);
			await shot('9b-taken');
			await (tap ? click('Try again') : page.keyboard.press('Enter'));
			await t.until((s) => !!s.word, 'another go in the sea'); await wait(900);
		}
		let n = 0;
		await typeUntil((s) => s.buttons.includes('Keep going'), 'the end of the first swim', async () => { if (++n === 8) await shot('10-swim'); });
		v = await t.look(); check(v.texts.some((x) => /several years/.test(x)), `${name}: fact 3 shows`);
		await (tap ? click('Keep going') : page.keyboard.press('Enter')); await wait(500); n = 0;
		await typeUntil((s) => s.state === 'over', 'the end', async () => { if (++n === 14) await shot('11-ocean'); });
		await wait(3200); v = await t.look();
		check(v.texts.some((x) => /look up a sea turtle group near you/.test(x)), `${name}: the end card shows`);
		await shot('12-end');
		const score = await page.evaluate(async () => (await import('/src/lib/gameState.js')).gameVar('ft_score'));
		check(brave ? score > 500 : score === 0, `${name}: ${brave ? 'the score counts' : 'no score'} (${score})`);
		const snd = await page.evaluate(async () => (await import('/src/lib/soundRuntime.js')).soundEntries().map((e) => [e.id, e.buffered, e.playing]));
		check(snd.length === 20 && snd.every((e) => e[1]), `${name}: all ${snd.length} sounds loaded`);
		await click('Menu'); v = await t.until((s) => s.state === 'menu' && s.buttons.includes('Calm'), 'back to the menu');
		await click('Calm'); v = await t.until((s) => s.letter === 'H' && !s.seaView, 'and hatch again');
		check(v.letter === 'H' && !v.seaView, `${name}: the menu starts it over`);
		check(opened.errors.length === 0, `${name}: no console errors ${JSON.stringify([...new Set(opened.errors)].slice(0, 6))}`);
	} catch (e) {
		check(false, name + ': the playthrough stopped: ' + String(e.message).split('\n')[0]);
	} finally {
		if (page) await budget(page, name).catch((e) => check(false, name + ': budget ' + e.message));
		await browser.close();
	}
}
(async () => {
	for (const name of which.length ? which : ['calm', 'survive'].flatMap((m) => Object.keys(SIZES).map((s) => m + '-' + s))) await run(name);
	console.log(bad ? bad + ' FAILED' : 'ALL PASSED');
	process.exit(bad ? 1 : 0);
})();
