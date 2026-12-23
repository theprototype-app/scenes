// FIRST TIDE, put together: the rules as nodes (logic.cjs explains them), the motion, the sounds and the HUD over the
// objects of world.cjs. build.cjs turns this into games/first-tide/scene.tpscene.
const path = require('path');
const { core, SX, SHAPES, PICTURES, objects, shaders, SIBLINGS, NO_FOG, ADD } = require('./world.cjs');
const { graphBuilder } = require(path.join(core, 'scripts/templates/_builders.cjs'));
const { LETTERS, EASY, SEA_ONE, SEA_TWO, STEP, SLIP, NEST, BEACH, WORDS, GLIDE, language, dice, code } = require('./logic.cjs');
const facts = require('./facts.json');

const builder = graphBuilder();
const { N, E, T, G } = builder;
const say_ = language(builder);
const { wire, M, C, B, any, every, sum, pick, V, set, when, table, say, count, later, vars } = say_;

// what comes in
const node = (id, output) => [id, output];
const button = (element, label = element) => node(N('b-' + element, 'hudbutton', 'Button ' + label, -1000, 0, { element }));
const bCalm = button('calm-btn'), bBrave = button('brave-btn'), bAgain = button('again-btn'), bCont = button('cont-btn'), bTry = button('try-btn'), bMenu = button('menu-btn');
const arrive = node(N('arrive', 'onplaystart', 'On Play start', -560, -300, { who: 'session' }));
const arriveMe = node(N('arriveMe', 'onplaystart', 'I press Play', -560, -400, { who: 'me' }));
// several events as one (a Delay of nothing), so what listens to them needs one wire: the app walks every wire each frame
const one = (list, label) => later(list, 0, label);
const start = one([bCalm, bBrave, bAgain], 'A start'), fresh = one([bCalm, bBrave, bAgain, arrive, bMenu], 'Back to the nest');
N('gPlaying', 'setgamestate', 'Start', 300, -420, { state: 'playing', outcome: '', reset: false });
wire(start, 'gPlaying', 'trigger');
N('gMenu', 'setgamestate', 'Back to the menu', 300, -420, { state: 'menu', outcome: '', reset: true });
wire(bMenu, 'gMenu', 'trigger');
const clock = node(N('clock', 'time', 'Clock', 100, 0, { mode: 't', rate: 1 }));

// the switches; a real key puts the big tap buttons away
const keys = LETTERS.map((l) => node(N('key' + l, 'keypress', 'Key ' + l, -760, 0, { code: 'Key' + l, edge: 'down', pulse: 20, action: 'Type ' + l }))); // a pulse longer than anyone holds a key: a held key is one press
const latch = (name, buttons, more = {}) => { const id = N('is-' + name, 'latch', 'Switch: ' + name, -300, 700, { initial: true, perPlay: true, ...more }); wire(buttons, id, 'toggle'); return node(id); };
const tapOn = latch('tap', [button('sw-tap')]), voice = latch('voice', [button('sw-voice'), button('sw-voice2')]), music = latch('music', [button('sw-music'), button('sw-music2')]);
wire(keys, 'is-tap', 'reset');

// ---- the rules (logic.cjs says how they work)
const ph = V('ph'), k = V('k'), ok = V('ok', 2), sd = V('sd'), press = V('press'), presses = V('presses');
const fx = V('fx'), tx = V('tx'), t0 = V('t0'), du = V('du', 1), right = V('right'), wrong = V('wrong');
// Survive only: brave 0 or 1, dl since when the danger has been coming (dv, tl: where it stood and when it was last pushed
// back), ct when it caught the turtle, falls how often, score and run (right letters in a row)
const brave = V('brave'), dl = V('dl'), dv = V('dv'), tl = V('tl'), ct = V('ct'), falls = V('falls'), score = V('score'), run = V('run');
// the camera drag: turned from, to, since, for how long; what the sliders read last, and when they last moved
const rf = V('rf'), rt = V('rt'), rs = V('rs'), rd = V('rd', 1), pv = V('pv'), pm = V('pm');
const at = (n) => C.eq(ph, n, 'phase ' + n);
const is1 = at(1), is2 = at(2), is25 = at(2.5), is3 = at(3), is35 = at(3.5), is4 = at(4), is6 = at(6), is7 = at(7), is75 = at(7.5), is8 = at(8), is9 = at(9), isHome = at(10);
const isOut = C.gte(ph, 2, 'out of the egg'), isSea = C.gte(ph, 6.5, 'at sea'), typing = C.eq(M.mod(ph, 2), 1, 'a letter is asked for');

/** letter number `i` of the stretch: 0 is A */
const seed = M.add(M.mul(ph, 77), sd), kSeed = M.add(k, seed);
const digit = (word, i) => M.mod(M.floor(M.div(word, M.pow(26, i))), 26);
const single = (i) => {
	const odd = M.mod(i, 2), r = dice(say_, M.add(i, seed), 0); // odd and even places draw from two halves of the keys, so no letter comes twice running
	const easy = digit(pick(odd, code(EASY.slice(7)), code(EASY.slice(0, 7))), M.floor(M.mul(r, 7)));
	const all = M.add(M.mul(M.floor(M.mul(r, 13)), 2), odd);
	return pick(is1, digit(code('HATCH'), i), pick(is3, easy, all));
};
const size = pick(is9, 5, 4), nWord = M.floor(M.div(k, size)), inWord = M.mod(k, size);
const wordNo = M.mod(M.add(M.mul(nWord, 3), M.floor(M.mod(sd, 10))), 10); // three on each time: five words of ten, none twice
const word = pick(is9, table(wordNo, SEA_TWO.map((w) => count(code(w), w)), 'word, second swim'), table(wordNo, SEA_ONE.map((w) => count(code(w), w)), 'word, first swim'));
const want = pick(C.gte(ph, 7), digit(word, inWord), single(k));
// the four tap letters: the right one in slot `slot`, three others round it
const slot = M.floor(M.mul(dice(say_, kSeed, 1.7), 4));
const other = [1, 9, 17].map((from, i) => M.mod(sum(want, from, M.floor(M.mul(dice(say_, kSeed, 3.1 + i), 8))), 26));
const four = [0, 1, 2, 3].map((i) => pick(C.eq(slot, i), want, i === 0 ? other[0] : i === 3 ? other[2] : pick(C.lt(slot, i), other[i - 1], other[i])));

const combo = M.min(5, M.add(1, M.floor(M.div(run, 6))));
// a press: which letter, and one more
N('snapshot', 'setvariable', 'Snapshot: every value as it was', 1500, 0, { name: 'ft_snapshot', op: 'set', scope: 'shared', value: 0 });
LETTERS.forEach((l, i) => set(keys[i], { press: i }, 'Key ' + l));
const taps = ['A', 'B', 'C', 'D'].map((l) => button('tap' + l));
taps.forEach((t, i) => set(t, { press: four[i] }, 'Tap ' + (i + 1)));
N('count', 'setvariable', 'One more press', 1500, 40, { name: 'ft_presses', op: 'add', scope: 'shared', value: 1 });
wire([...keys, ...taps], 'count', 'trigger');
const pressed = when(M.mod(presses, 2), 'A press'), PRESS = one([pressed.on, pressed.off], 'PRESS');

/** the way from `from` to `to`: fast at first, then slowing down */
const left = M.sub(1, M.clamp(M.div(M.sub(clock, t0), du), 1)), x = M.sub(tx, M.mul(M.sub(tx, fx), M.mul(left, left)));
/** a move, for `set`: from wherever the turtle is now */
const move = (to, seconds) => ({ fx: x, tx: to, t0: clock, du: seconds });
/** 0 to 1 over `seconds` from `since`, slowing down */
const eased = (since, seconds) => { const q = M.sub(1, M.clamp(M.div(M.sub(clock, since), seconds), 1)); return M.sub(1, M.mul(q, q)); };
const turned = M.add(rf, M.mul(M.sub(rt, rf), eased(rs, rd)));

// ---- the danger. It comes nearer by itself; each right letter pushes it back by `relief` seconds, a wrong one lets it
// come a little. Tapping is slower than typing, so tapping gets more of both, and every fall makes it kinder.
const relief = M.mul(pick(tapOn, 3.6, 2.4), M.add(1, M.mul(falls, 0.2))), patience = M.mul(pick(tapOn, 12, 8), M.add(1, M.mul(falls, 0.15)));
const since = M.add(dv, M.mul(M.sub(dl, dv), eased(tl, 0.7))); // a push back is a move too, not a jump
const near = M.mul(M.mul(brave, typing), M.clamp(M.div(M.sub(clock, since), patience), 1));
// on the way down to the water a lit street pulls the other way, for five letters; then someone shields the lamps
const lampsOn = C.lt(M.add(M.mul(C.eq(ph, 5), k), M.mul(C.gt(ph, 5.5), 99)), 8), glare = every(C.eq(ph, 5), C.gte(k, 3), lampsOn), lure = M.mul(near, glare);
const caught = every(C.gte(near, 1), typing, brave), taken = C.eq(M.mod(ph, 1), 0.25);

const good = B.and(typing, C.eq(press, want)), bad = B.and(typing, B.not(good, null));
const done = M.add(k, good), sandy = any(is3, C.eq(ph, 5)), wet = B.and(typing, C.gt(ph, 6));
const goal = pick(is3, NEST + BEACH, NEST + BEACH * 2), sandCp = pick(is3, NEST, NEST + BEACH);
const seaCp = M.add(M.mul(nWord, GLIDE), pick(is9, WORDS * GLIDE, 0));
const sandTo = pick(good, M.min(goal, M.add(tx, STEP)), M.max(sandCp, M.sub(tx, SLIP)));
const lastLetter = C.eq(M.add(inWord, 1), size), seaTo = pick(good, M.add(seaCp, M.mul(GLIDE, M.add(M.mul(M.div(M.add(inWord, 1), size), 0.75), M.mul(lastLetter, 0.25)))), M.max(seaCp, M.sub(tx, SLIP)));
const to = pick(sandy, sandTo, pick(wet, seaTo, tx));
const over = any(B.and(is1, C.gte(done, 5)), B.and(sandy, C.gte(to, M.sub(goal, 0.01))), B.and(wet, C.gte(done, M.mul(size, WORDS))));
const moving = B.and(typing, B.not(is1, null));
set(PRESS, {
	ok: pick(typing, good, 3), right: M.add(right, good), wrong: M.add(wrong, bad),
	fx: pick(moving, x, fx), tx: to, t0: pick(moving, clock, t0), du: pick(moving, pick(good, pick(B.and(wet, lastLetter), 1.3, 0.7), 0.9), du),
	dv: pick(typing, since, dv), tl: pick(typing, clock, tl), dl: pick(typing, pick(good, M.min(clock, M.add(dl, relief)), M.sub(dl, 0.5)), dl),
	score: M.add(score, M.mul(M.mul(brave, good), M.mul(combo, 10))), run: pick(typing, M.mul(good, M.add(run, 1)), run),
	rf: turned, rt: 0, rs: clock, rd: 1.1,
	k: done, ph: pick(over, M.add(ph, pick(B.or(is3, is7), 0.5, 1)), ph)
}, 'Press');

// the moments the other nodes wait for
const each = (n, label) => { const w = when(M.mod(n, 2), label); return one([w.on, w.off], label); };
const RIGHT = each(right, 'A right letter'), WRONG = each(wrong, 'A wrong letter');
const hatched = when(is2, 'The egg breaks').on, end3 = when(is35, 'The first stretch is done').on, end5 = when(is6, 'The water is near').on, end7 = when(is75, 'The first swim is done').on, end9 = when(isHome, 'Open water').on;
set(bCalm, { brave: 0 }, 'Calm'); set(bBrave, { brave: 1 }, 'Survive');
const ROWS = 16, sliders = Array.from({ length: ROWS }, (_, i) => node(N('drag' + i, 'hudinput', 'Drag row ' + (i + 1), -1000, 0, { element: 'drag-' + i })));
const dragged = sum(...[0, 1].map((i) => sum(...sliders.slice(i * 8, i * 8 + 8))));
const CLEAR = { dl: clock, dv: clock, tl: clock, run: 0, rf: 0, rt: 0, rs: clock, pv: dragged };
set(start, { ...CLEAR, falls: 0, score: 0, ct: 0, ph: 1, k: 0, ok: 2, fx: 0, tx: 0, t0: 0, du: 1, sd: M.floor(M.mod(M.mul(clock, 97), 997)) }, 'Begin');
set([arrive, bMenu], { ...CLEAR, brave: 0, ph: 0, k: 0, ok: 2, fx: 0, tx: 0, t0: 0, du: 1 }, 'Arrive');
const walk = later(hatched, 3.3, 'The turtle climbs out', fresh), fact1 = later(hatched, 6.4, 'Fact 1', fresh), fact2 = later(end3, 1.2, 'Fact 2', fresh), fact3 = later(end7, 1.6, 'Fact 3', fresh);
const wade = later(end5, 0.7, 'Into the water', fresh), closes = later(end5, 2.5, 'The surface closes', fresh), dip = later(end5, 2.6, 'Under the surface', fresh), swim = later(end5, 4.4, 'The first word', fresh);
const ends = later(end9, 1.8, 'The end card', fresh);
set(walk, move(NEST, 1.5), 'Out of the nest');
set(fact1, { ph: 2.5 }, 'Fact'); set(fact2, { ph: 4 }, 'Fact'); set(fact3, { ph: 8 }, 'Fact');
const factUp = any(is25, is4, is8);
set(bCont, { ...CLEAR, ph: pick(factUp, pick(is25, 3, M.add(ph, 1)), ph), k: pick(factUp, 0, k), ok: pick(factUp, 2, ok) }, 'Keep going');
set(wade, move(M.add(tx, 3.4), 2.6), 'Wade in');
set(dip, { ph: 6.5, k: 0, ok: 2, fx: -2.5, tx: 0, t0: clock, du: 2.4 }, 'Under');
set(swim, { ...CLEAR, ph: 7 }, 'Swim');
// too slow: in the light the turtle only strays inland; else it is taken, and tries again from the last checkpoint
const fell = when(caught, 'Too slow').on;
set(fell, { ct: clock, ph: pick(glare, ph, M.add(ph, 0.25)), fx: x, tx: pick(glare, M.max(sandCp, M.sub(tx, 1.2)), tx), t0: clock, du: pick(glare, 1.6, 0.9), dl: pick(glare, clock, dl), dv: pick(glare, clock, dv), tl: clock, run: 0, ok: pick(glare, 4, ok) }, 'Too slow');
const back = M.floor(ph);
set(bTry, { ...CLEAR, falls: M.add(falls, 1), ph: back, k: 0, ok: 2, fx: x, tx: pick(C.eq(back, 3), NEST, pick(C.eq(back, 5), NEST + BEACH, pick(C.eq(back, 9), WORDS * GLIDE, 0))), t0: clock, du: 0.9 }, 'Try again');
// a drag anywhere on the picture: sliders nobody sees, one above the other. A tap makes one jump, a drag a run of small
// ones, so only a change that follows another at once turns the camera
// fifteen looks a second while the sum is not what was read last
const looks = when(B.and(B.not(C.eq(dragged, pv), null), M.mod(M.floor(M.mul(clock, 15), null), 2)), 'A drag'), moved_ = { on: one([looks.on, looks.off], 'Drag') }, follows = C.lt(M.sub(clock, pm), 0.3), turnBy = M.mul(M.mul(M.sub(dragged, pv), follows), 0.6);
set(moved_.on, { rf: turned, rt: pick(isSea, M.max(-13, M.min(13, M.add(rt, M.mul(turnBy, 0.35)))), M.add(rt, turnBy)), rs: clock, rd: 0.16, pv: dragged, pm: clock }, 'Drag');
set(end9, move(M.add(tx, 3), 5), 'Home');
// snapshot goes first and asks for every variable
const all_ = [...vars.keys()].map((name) => V(name));
const eights = Array.from({ length: Math.ceil(all_.length / 8) }, (_, i) => all_.slice(i * 8, i * 8 + 8));
wire(sum(...eights.map((g) => (g.length > 1 ? sum(...g) : g[0]))), 'snapshot', 'value');
wire([PRESS, fresh, walk, fact1, fact2, fact3, bCont, wade, dip, swim, end9, fell, bTry, moved_.on], 'snapshot', 'trigger');

N('gOver', 'setgamestate', 'Show the end card', 300, -340, { state: 'over', outcome: 'open sea', reset: false });
wire(ends, 'gOver', 'trigger');
N('look', 'setcamera', 'The beach camera', -300, -400, { camera: 'Game camera' });
wire([arriveMe, bMenu, start], 'look', 'trigger');
N('lookSea', 'setcamera', 'The sea camera', -300, -240, { camera: 'Sea camera' });
wire(dip, 'lookSea', 'trigger');

// a slider that was dragged keeps the keyboard to itself. So for someone who types, the HUD blinks once half a second
// after a drag, and the keys are heard again
const rested = when(B.and(C.gt(M.sub(clock, pm), 0.5), B.not(tapOn, null)), 'The drag is over').on;
N('lookOff', 'hudscreen', 'Let go of the keyboard', 620, 0, { screen: 'blank', action: 'show' }); wire(rested, 'lookOff', 'trigger');
N('lookOn', 'hudscreen', 'and be ready again', 620, 0, { screen: 'blank', action: 'hide' }); wire(later(rested, 0.12, 'A moment later'), 'lookOn', 'trigger');

// ---- the words on the HUD
const alphabet = LETTERS.map((l) => say(l));
const hud = (element, v) => { N('w-' + element, 'hudtext', 'HUD ' + element, 620, 0, { element, format: '' }); wire(v, 'w-' + element, 'format'); };
hud('letter', table(want, alphabet, 'The letter'));
hud('next1', table(single(M.add(k, 1)), alphabet, 'The one after'));
['A', 'B', 'C', 'D'].forEach((l, i) => hud('tap' + l, table(four[i], alphabet, 'Tap letter ' + l)));
// a word is one line for each place in it: done letters green, the next one bold, the rest dim
const spaced = (t) => t.split('').join(' ');
const line = (w, i) => say((i ? '{color:#8fd0c8}' + spaced(w.slice(0, i)) + ' {/color}' : '') + '**' + w[i] + '**' + (i < w.length - 1 ? '{color:#9fb3c8} ' + spaced(w.slice(i + 1)) + '{/color}' : ''));
const lines = [...SEA_ONE, ...SEA_TWO].flatMap((w) => [...w].map((_, i) => line(w, i)));
N('w-score', 'hudtext', 'HUD score', 620, 0, { element: 'score', format: '{v}', decimals: 0 }); wire(score, 'w-score', 'value'); N('w-combo', 'hudtext', 'HUD combo', 620, 0, { element: 'combo', format: 'x{v}', decimals: 0 }); wire(combo, 'w-combo', 'value');
hud('word', table(M.add(pick(is9, 40, 0), M.add(M.mul(wordNo, size), inWord)), lines, 'The word, so far'));

// ---- what shows
const letters = B.and(typing, C.lt(ph, 6)), oneWord = wet, tapping = B.and(typing, tapOn), noFact = B.not(factUp, null), off = (v) => B.not(v, null);
// the name of the place: 1 nest (to 2.5), 2 (to 4), 3 beach down to the water, 4 wading, 5 (to 8), 6 the open ocean
const place = sum(1, ...[2.5, 4, 5, 6, 8].map((n) => C.gt(ph, n)));
const ahead = M.mul(is1, k); // only HATCH runs out of letters
const isBrave = C.eq(brave, 1), down = B.and(taken, C.gt(M.sub(clock, ct), 1.5));
const intro = C.eq(ok, 2), slid = C.eq(ok, 0), atCp = C.lt(M.sub(tx, pick(sandy, sandCp, seaCp)), 0.01);
const shows = {
	letter: letters, 'key-card': letters, 'key-halo': letters, 'word-halo': oneWord, word: oneWord, 'word-card': oneWord, 'sw-tap': noFact, 'fact-card': factUp, 'cont-btn': factUp,
	next1: every(letters, C.lt(ahead, 4)),
	'hint-1': B.and(is1, intro), 'hint-2': B.and(is3, intro), 'hint-3': B.and(is7, intro), 'hint-4': B.and(is1, slid),
	'hint-5': every(moving, slid, off(atCp)), 'hint-6': every(moving, slid, atCp),
	'hint-7': C.eq(ok, 4), 'hint-8': every(C.eq(ph, 5), C.gte(k, 8), C.lt(k, 11), off(slid)),
	'fall-card': down, 'try-btn': down, star: isBrave, 'score-card': isBrave, score: isBrave, combo: B.and(isBrave, C.gt(combo, 1)), 'bird-title': B.and(down, off(isSea)), 'bird-text': B.and(down, off(isSea)), 'bird-source': B.and(down, off(isSea)), 'fish-title': B.and(down, isSea), 'fish-text': B.and(down, isSea), 'fish-source': B.and(down, isSea),
	'tap-on': B.and(noFact, tapOn), 'tap-off': B.and(noFact, off(tapOn)), 'voice-on': voice, 'voice-off': off(voice), 'music-on': music, 'music-off': off(music)
};
for (let i = 1; i <= 6; i++) shows['place-' + i] = C.eq(place, i);
for (const n of ['voice', 'music']) for (const o of ['on', 'off']) shows[n + '2-' + o] = shows[n + '-' + o];
for (const l of 'ABCD') shows['tap' + l] = tapping;
[is25, is4, is8].forEach((v, i) => { for (const part of ['title', 'text', 'source']) shows['fact' + (i + 1) + '-' + part] = v; });
for (const [element, v] of Object.entries(shows)) { N('v-' + element, 'hudvisible', 'Show ' + element, 840, 0, { element, action: 'hide' }); wire(v, 'v-' + element, 'visible'); }

// ---- motion. NO SCRIPT RUNS PER FRAME: the app gives code from someone else 8 ms a frame on a phone and
// stops it past that. The rules only write where a move starts, ends and how long it takes; everything that
// happens in between is the app's own nodes (Math from the standard library, Move To, Rotate To, Oscillate).
const targets = new Map();
const on = (name) => { if (!targets.has(name)) { const id = 'o' + targets.size; targets.set(name, id); N(id, 'objectselector', name, 1360, targets.size * 90, { selected: name }); } return targets.get(name); };
let moves = 0;
/** one built-in motion node on an object @param {Record<string, any>} wires input -> [node, output] */
const act = (type, label, name, data, wires = {}) => {
	const id = 'a' + ++moves, direct = ['moveto', 'rotateto', 'scaleto', 'oscillate', 'visibility'].includes(type); // these name their object themselves
	N(id, type, label, 1100, moves * 80, { ...data, ...(direct ? { target: name } : {}) });
	for (const [input, v] of Object.entries(wires)) wire(v, id, input);
	if (!direct) E(id, on(name));
	return id;
};
const go = (label, name, [dx, dy, dz], amount) => act('moveto', label, name, { x: dx, y: dy, z: dz, space: 'offset' }, { amount });
const turn = (label, name, axis, angle, amount) => act('rotateto', label, name, { axis, angle, pivot: 'origin' }, { amount });
const sway = (label, name, property, axis, amplitude, period, phase = 0, more = {}, wires = {}) => act('oscillate', label, name, { property, axis, amplitude, period, phase, damping: 0, wave: 'sine', pivot: 'origin', ...more }, wires);
const show = (label, name, v) => act('visibility', label, name, {}, { on: v });
const goOn = (label, name, [dx, dy, dz], trigger, duration, back = fresh, easing = 'smooth') => act('moveto', label, name, { x: dx, y: dy, z: dz, space: 'offset', duration, easing }, { trigger, back });
const turnOn = (label, name, axis, angle, trigger, duration, back = fresh, easing = 'smooth') => act('rotateto', label, name, { axis, angle, pivot: 'origin', duration, easing }, { trigger, back });

const per100 = (v) => M.div(v, 100), down100 = (v) => per100(M.max(0, M.sub(v, 1)));
const x100 = per100(x), y100 = down100(x), gone = M.mul(taken, C.gt(M.sub(clock, ct), 0.4));

// the crawl: legs swing with the distance covered, so a slide back plays it backwards
const step = M.mul(x, 6.6);
const g = M.sin(step, null), gNo = M.neg(g, null), gUp = M.max(0, g), gNoUp = M.max(0, gNo);
const h = M.sin(M.sub(step, 0.9), null), hNo = M.neg(h, null), hUp = M.max(0, h), hNoUp = M.max(0, hNo);
go('Along the beach', 'Turtle', [100, 0, 0], x100);
go('Down the slope', 'Turtle', [0, -8.8, 0], y100);
go('A little lift each step', 'Turtle', [0, 0.035, 0], M.abs(g, null));
turn('Pulled round by the light', 'Turtle', 'y', 62, lure);
go('and drawn inland', 'Turtle', [-0.25, 0, -0.85], lure);
turn('Rolls as it crawls', 'Turtle', 'x', 4, g);
turn('Turns as it crawls', 'Turtle', 'y', 6, g);
turn('Nose down the slope', 'Turtle', 'z', -5, M.clamp(M.mul(M.sub(x, 1), 2), 1));
sway('Shakes its head: not that key', 'Turtle', 'rotation', 'y', 10, 0.42, 0, { damping: 3.2 }, { trigger: WRONG });
show('In the egg, on the sand, not once it is taken', 'Turtle', B.and(C.gte(M.add(k, M.mul(isOut, 9)), 1), B.not(B.and(gone, B.not(isSea, null)), null)));
for (const [n, side, swing, lift, a, b] of [['front right', 1, g, gUp, 34, 26], ['front left', -1, gNo, gNoUp, 34, 26], ['back right', 1, gNo, gNoUp, 26, 24], ['back left', -1, g, gUp, 26, 24]]) {
	turn('Lifts: ' + n, 'Flipper ' + n, 'x', -side * b, lift);
	turn('Sweeps: ' + n, 'Flipper ' + n, 'y', side * a, swing);
}
for (const [n, side, swing, lift] of [['front right', 1, h, hUp], ['front left', -1, hNo, hNoUp]]) {
	turn('Hand presses: ' + n, 'Flipper ' + n + ' hand', 'x', -side * 30, lift);
	turn('Hand trails: ' + n, 'Flipper ' + n + ' hand', 'y', side * 24, swing);
}
turn('Looks at the light', 'Turtle head', 'y', 34, M.mul(glare, M.add(0.35, M.mul(lure, 0.65))));
sway('Looks about', 'Turtle head', 'rotation', 'y', 12, 9);
sway('Nods', 'Turtle head', 'rotation', 'z', 3, 5.7);
// a blink now and then
const blink = C.gt(M.mod(M.div(clock, 4.3), 1), 0.968);
for (const tag of ['', ' at sea']) show('Blinks', 'Lids shut' + tag, blink);

// the swim: the same idea, and it goes on gently by itself
const beat = M.add(M.mul(x, 2.6), M.mul(clock, 1.5));
const w = M.sin(beat, null), wNo = M.neg(w, null), wLate = M.sin(M.sub(beat, 0.8), null), wLateNo = M.neg(wLate, null), wBack = M.sin(M.add(beat, 1.2), null), wBackNo = M.neg(wBack, null);
go('Through the water', 'Turtle at sea', [100, 0, 0], x100);
sway('Rises and falls', 'Turtle at sea', 'position', 'y', 0.09, 7.9);
sway('Rolls', 'Turtle at sea', 'rotation', 'x', 5, 10.5);
turn('Rocks with each stroke', 'Turtle at sea', 'z', 3.4, wLate);
sway('Not that key', 'Turtle at sea', 'rotation', 'y', 9, 0.42, 0, { damping: 3.2 }, { trigger: WRONG });
show('Taken', 'Turtle at sea', B.not(B.and(gone, isSea), null));
for (const [n, side, v, late] of [['front right', 1, w, wLate], ['front left', -1, wNo, wLateNo]]) {
	turn('Beats: ' + n, 'Flipper ' + n + ' at sea', 'x', 41, v);
	turn('Reaches: ' + n, 'Flipper ' + n + ' at sea', 'y', -17, v);
	turn('Bends after the arm: ' + n, 'Flipper ' + n + ' hand at sea', 'x', 28, late);
}
turn('Steers: back right', 'Flipper back right at sea', 'x', 13, wBack);
turn('Steers: back left', 'Flipper back left at sea', 'x', 13, wBackNo);
sway('Looks about', 'Turtle head at sea', 'rotation', 'y', 6, 9);

// ---- the hatch. The turtle waits upright in the egg at its true size, flippers folded; nothing is scaled.
// Rocking at every letter; cracks at 1 and 2, the crown at 3, two pieces at 4, the rest at the last one.
sway('Rocks at each letter', 'Hatching egg', 'rotation', 'x', 6, 0.23, 0, { damping: 3.4 }, { trigger: [RIGHT, WRONG] });
sway('Rocks sideways', 'Hatching egg', 'rotation', 'z', 4.5, 0.23, 0.25, { damping: 3.4 }, { trigger: [RIGHT, WRONG] });
const letter = (n) => B.or(B.and(is1, C.gte(k, n)), isOut), nth = (n) => when(letter(n), 'Letter ' + n + ' of HATCH').on;
[[1, 4], [2, 5], [2, 4], [3, 5]].forEach(([n, goes], i) => show('Crack ' + (i + 1), 'Crack ' + i, B.and(letter(n), B.not(goes === 5 ? isOut : letter(4), null))));
/** a piece comes off: out and up, down on the sand, tumbling */
const comesOff = (name, trigger, angle, far, i) => {
	const c = Math.cos(angle), s = Math.sin(angle), down = later(trigger, 0.28, name + ' falls', fresh);
	goOn(name + ' goes out', name, [c * far, -0.5 - (i % 3) * 0.03, s * far], trigger, 0.85, fresh, 'linear');
	act('moveto', name + ' jumps', name, { x: 0, y: 0.62, z: 0, space: 'offset', duration: 0.3, easing: 'ease out' }, { trigger, back: down });
	turnOn(name + ' tumbles', name, i % 2 ? 'x' : 'z', (i % 2 ? 1 : -1) * (150 + i * 25), trigger, 0.95);
	turnOn(name + ' turns over', name, 'y', 60 + i * 40, trigger, 0.95);
};
comesOff('Egg crown', nth(3), 2.5, 1.02, 0);
const two = nth(4);
// the two in front go to the sides: the turtle walks between them
const aside = { 0: 1.45, 5: -1.3 };
[[0, two, 1.15], [3, two, 0.78], [1, hatched, 0.86], [2, later(hatched, 0.12, 'one more piece'), 0.9], [4, later(hatched, 0.2, 'one more piece'), 0.84], [5, later(hatched, 0.3, 'the last piece'), 0.98]].forEach(([i, trigger, far], n) => comesOff('Egg piece ' + i, trigger, aside[i] ?? ((i + 0.5) / 6) * Math.PI * 2, far, n + 1));
// upright: the pose at rest is the one on the sand, so inside the egg these are all "on", and hatching takes them back
const inEgg = { trigger: fresh };
const fold = (label, name, axis, angle, back, duration) => act('rotateto', label, name, { axis, angle, pivot: 'origin', duration, easing: 'smooth' }, { ...inEgg, back });
const tips = later(hatched, 3.2, 'It tips over the rim', fresh), firstArm = later(hatched, 1.5, 'One flipper out', fresh), otherArm = later(hatched, 2.0, 'and the other', fresh);
fold('Upright in the egg', 'Turtle', 'z', 90, tips, 1.15);
act('moveto', 'Down in the egg', 'Turtle', { x: 0, y: -0.13, z: 0, space: 'offset', duration: 0.05 }, { trigger: fresh, back: later(hatched, 0.35, 'Pushes its head out', fresh) });
const headOut = later(hatched, 0.35, 'Head out', fresh), climbs = later(hatched, 2.5, 'Climbs', fresh), lands = later(hatched, 3.95, 'Down on the sand', fresh);
act('moveto', 'The head comes out', 'Turtle', { x: 0, y: 0.26, z: 0, space: 'offset', duration: 1 }, { trigger: headOut, back: lands });
act('moveto', 'It climbs', 'Turtle', { x: 0, y: 0.31, z: 0, space: 'offset', duration: 0.8 }, { trigger: climbs, back: lands });
for (const [n, side, free] of [['front right', 1, firstArm], ['front left', -1, otherArm]]) {
	fold('Folded: ' + n, 'Flipper ' + n, 'y', -side * 108, free, 0.7);
	fold('Hand folded: ' + n, 'Flipper ' + n + ' hand', 'y', side * 14, free, 0.7);
}
for (const [n, side] of [['back right', 1], ['back left', -1]]) fold('Folded: ' + n, 'Flipper ' + n, 'y', -side * 40, climbs, 0.8);

// ---- the danger on the sand: a shadow that closes in, then the gull itself
const far = M.sub(1, near), dive = M.mul(taken, eased(ct, 0.45)), leaves = M.mul(taken, M.clamp(M.div(M.sub(M.sub(clock, ct), 0.4), 1.5), 1));
const coming = every(isBrave, B.not(isSea, null), B.not(glare, null), C.gt(M.add(near, taken), 0.04));
go('Along with the turtle', 'Danger on the sand', [100, 0, 0], x100); go('and down the slope', 'Danger on the sand', [0, -8.8, 0], y100);
show('A shadow on the sand', 'Danger on the sand', coming);
const away = M.mul(far, B.not(taken, null));
go('The shadow comes nearer', 'Gull shadow', [-1.7, 0, 0.9], away); act('scaleto', 'and smaller, as the bird comes down', 'Gull shadow', { factor: 1.9, axis: 'all', pivot: 'origin' }, { amount: away });
act('setuniform', 'and darker', 'Gull shadow', { uniform: 'u_dark_value', value: 0 }, { value: M.max(near, taken) });
go('High up', 'The gull', [-1.5, 1.7, -2.4], away);
go('It dives', 'The gull', [0.1, -0.78, 0.1], dive); go('and is gone', 'The gull', [5.5, 5.2, -5], leaves);
sway('It wheels', 'The gull', 'position', 'z', 0.25, 3.1); turn('It banks', 'The gull', 'x', 22, M.sin(M.mul(clock, 2), null)); turn('Nose down', 'The gull', 'z', -26, M.mul(near, B.not(taken, null)));
show('One feather', 'Falling feather', every(taken, C.gt(leaves, 0.1), B.not(isSea, null))); go('It floats down', 'Falling feather', [0, 1, 0], M.sub(1, leaves)); turn('and turns', 'Falling feather', 'y', 300, leaves);

// the danger at sea: a big fish out of the blue
go('Along with the turtle', 'Danger at sea', [100, 0, 0], x100);
show('Something behind', 'Danger at sea', every(isBrave, isSea, C.gt(M.add(near, taken), 0.02)));
go('It comes nearer', 'The hunter', [-6.4, -0.9, -2.6], away); go('It lunges', 'The hunter', [1.7, 0.15, 0.2], dive); go('and swims on', 'The hunter', [9, -1.2, -4], leaves);
act('bodywave', 'It swims', 'Hunter body', { amplitude: 0.1, wavelength: 1.1, frequency: 1.1, stiffness: 0.35, falloff: 2, speedGain: 0.6, ampGain: 0.3, turnBend: 0.2 });
turn('It feels it coming', 'Turtle head at sea', 'y', -30, M.mul(near, isSea));

// ---- the lit street, the beam, and the moment someone shields the lamps
for (const lit of ['Street lights', 'Beach house']) act('lightintensity', 'Lit, then shielded', lit, { level: 1, fade: 1.2, glow: true }, { level: M.mul(lampsOn, 1) });
go('The lamp light goes along', 'Lamp on the turtle', [100, 0, 0], x100); go('and down', 'Lamp on the turtle', [0, -8.8, 0], y100);
act('lightintensity', 'It falls on the turtle', 'Lamp on the turtle', { level: 0, fade: 0.8, glow: false }, { level: M.mul(glare, M.add(0.55, M.mul(M.sin(M.mul(clock, 2.2), null), 0.45))) });
act('spin', 'The beam goes round', 'Light turning', { axis: 'y', speed: 0.5 });
act('setuniform', 'The sea is the brightest again', 'Horizon glow', { uniform: 'u_glow_value', value: 0 }, { value: M.add(0.4, M.mul(C.gte(ph, 5), M.mul(M.clamp(M.div(M.sub(M.add(k, M.mul(C.gt(ph, 5.5), 20)), 7), 3), 1), 0.6))) });

// ---- life on the beach. Six other hatchlings run too; in Survive the gulls take two of them
const wings = M.sin(M.mul(clock, 9), null), lap = SIBLINGS.map(([, , phase]) => M.mod(M.add(M.div(clock, 27), phase), 1));
SIBLINGS.forEach((_, i) => {
	const name = 'Hatchling ' + (i + 1), hunted = i === 1 || i === 3, n = i === 1 ? 1 : 2, s = lap[i];
	go(name + ' runs', name, [12.6, -1.12, 0], s);
	sway(name + ' waddles', name, 'rotation', 'y', 11, 0.62, i * 0.17);
	if (!hunted) return;
	const got = B.and(isBrave, C.gt(s, 0.5)), bird = 'Hunting gull ' + n;
	show(name + ' is gone', name, B.not(got, null));
	go(bird + ' follows', bird, [12.6, -1.12, 0], s); go(bird + ' comes down and goes', bird, [0, 6.5, -2], M.clamp(M.mul(M.abs(M.sub(s, 0.5), null), 7), 1));
	show(bird + ' hunts', bird, isBrave);
	show('A feather', 'Feather ' + n, every(isBrave, C.gt(s, 0.5), C.lt(s, 0.72))); go('where it was', 'Feather ' + n, [6.3, -0.45, 0], 1); go('floating down', 'Feather ' + n, [0, 0.9, 0], M.clamp(M.mul(M.sub(0.62, s), 8), 1));
});
[['Gull 1', 0.6, 0], ['Gull 2', 0.5, 0.4], ['Gull 3', 0.55, 0.7]].forEach(([name, speed, offset], i) => act('followpath', name + ' circles', name, { points: [[4 + i * 3, 4.2 + i, -9 - i * 2], [16 + i * 2, 5.4 + i, -13], [27, 6.5 + i, -23], [14, 7 + i, -28], [2, 5.5 + i, -19]], speed: speed * 3.2, mode: 'loop', closed: true, smooth: true, offset, align: true, pitch: true, bank: 0.6, maxBank: 35, forward: '+x' }));
for (const name of ['Gull 1', 'Hunting gull 1', 'Hunting gull 2', 'The gull']) { turn('Wing beat', name + ' wing right', 'x', name === 'The gull' ? -16 : -26, wings); turn('Wing beat', name + ' wing left', 'x', name === 'The gull' ? 16 : 26, wings); }
// crabs step aside for the turtle
[[4.4, -0.7], [7.6, 0.55], [9.7, -0.6]].forEach(([cx, dz], i) => { const near_ = M.max(0, M.sub(1, M.div(M.abs(M.sub(x, cx - 0.3), null), 1.9))); go('Scuttles off', 'Crab ' + (i + 1), [0.2, 0, dz], near_); sway('Potters about', 'Crab ' + (i + 1), 'position', 'x', 0.22, 5.3 + i, i * 0.3); });
for (const i of ['near 1', 'near 2', 'in front 1', 'in front 2', 'in front 3', 'in front 4']) act('windsway', 'In the wind', 'Flowers ' + i, { mode: 'plant', anchor: 'bottom', strength: 0.05, frequency: 0.5, gust: 0.5, direction: 20, wavelength: 1, flutter: 0.4 });
for (const i of [1, 2, 3, 4, 5]) sway('In the wind', 'Palm ' + i, 'rotation', 'z', 1.3, 5 + i * 0.7, i * 0.2);

// ---- cameras: menu, nest, walk. Leaving one view and going to the next take the same time, so it is one move
go('The dolly goes along', 'Camera dolly', [100, 0, 0], x100); go('and down the slope', 'Camera dolly', [0, -8.8, 0], y100);
turn('A drag turns it', 'Dolly turns', 'y', 100, per100(turned)); turn('It looks where the turtle is drawn', 'Dolly turns', 'y', 40, lure);
for (const [label, view, trigger, back] of [['In to the nest', 'Nest view', start, [walk, arrive]], ['Out beside the turtle', 'Walk view', walk, fresh]])
	for (const type of ['moveto', 'rotateto']) { N(type + view, 'objectselector', view, 900, moves * 80, { selected: view }); act(type, label, 'Game camera', { duration: 3 }, { trigger, back, to: [type + view, 'object'] }); }
go('The sea camera goes along', 'Sea dolly', [100, 0, 0], x100); turn('A drag turns it a little', 'Sea dolly turns', 'y', 100, per100(turned));
sway('Breathes', 'Sea dolly', 'position', 'y', 0.05, 21);
const last = { trigger: ends, back: fresh };
act('rotateto', 'Looks lower at the end: the turtle swims above the card', 'Sea camera', { axis: 'x', angle: -14, duration: 3 }, last);
act('moveto', 'and steps back', 'Sea camera', { x: 0, y: 0, z: 0.5, space: 'offset', duration: 3 }, last);
for (const name of ['Sea backdrop', 'Sea surface']) go(name + ' goes along', name, [100, 0, 0], x100);
// the light that leads to the letter
show('The way to the letter', 'Letter place', B.and(any(is3, C.eq(ph, 5)), C.lt(M.abs(turned, null), 8))); show('The way to the letter', 'Letter place at sea', wet);

// ---- life in the sea
sway('Bubbles rise and fall', 'Bubbles', 'position', 'y', 0.6, 18);
const loop = (cx, y, z, rx, rz, dy) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [SX + cx + Math.cos(a) * rx, y + Math.sin(a * 2) * dy, z + Math.sin(a) * rz]; });
const swims = (name, points, speed, offset, forward = '+z') => act('followpath', name + ' swims', name, { points, speed, mode: 'loop', closed: true, smooth: true, offset, align: true, pitch: true, bank: 0.5, maxBank: 25, forward });
swims('Fish school', [[SX + 34, 3.6, -5], [SX + 20, 3.9, -5.6], [SX + 8, 3.6, -5], [SX - 6, 3.9, -6], [SX - 14, 4, -10], [SX + 10, 4.2, -12], [SX + 36, 4, -9]], 0.55, 0.25, '+x');
swims('Clownfish 1', loop(1.4, 1.35, -1.3, 1.5, 0.5, 0.15), 0.42, 0); swims('Clownfish 2', loop(6.8, 1.5, -1.2, 1.3, 0.5, 0.2), 0.36, 0.5);
swims('Blue tang 1', loop(4, 3.5, -2.4, 5.5, 1.1, 0.3), 0.8, 0.1); swims('Blue tang 2', loop(4, 3.4, -2.6, 5.5, 1.1, 0.3), 0.8, 0.16); swims('Angelfish 1', loop(12, 2.7, -2.2, 6, 0.9, 0.4), 0.62, 0.4);
for (let i = 1; i <= 5; i++) { sway('Kelp sways', 'Kelp ' + i, 'rotation', 'z', 5, 12.6, i * 0.27); }
for (const i of [5, 9]) act('windsway', 'In the current', 'Coral ' + i, { mode: 'plant', anchor: 'bottom', strength: 0.06, frequency: 0.35, gust: 0.4, direction: 0, wavelength: 1, flutter: 0.3 });

// ---- sparkle on every right letter, sand from under the flippers
const sparkle = { mode: 'burst', count: 16, lifetime: 0.8, speed: 0.8, gravity: -0.3, turbulence: 0.3, sizeStart: 0.07, opacity: 0.95, sprite: 'star', blending: 'additive', space: 'local' };
act('particle', 'Sparkle', 'Letter place', { ...sparkle, color: '#ffd76a' }, { trigger: RIGHT }); act('particle', 'Sparkle', 'Letter place at sea', { ...sparkle, color: '#9ff0ff', gravity: 0.4 }, { trigger: RIGHT });

// the tracks end where the turtle is
act('setuniform', 'Tracks reach the turtle', 'Turtle tracks', { uniform: 'u_reach_value', value: 0 }, { value: x });

// ---- sound: every clip sits on the camera, so distance never changes it
// how loud each loop is: the waves go as the turtle goes under, the music steps back while a fact is read
const sea01 = M.mul(isSea, 1), under = M.mul(sea01, M.clamp(M.div(M.add(x, 2.5), 2.5), 1));
const reading = M.mul(any(factUp, isHome, down), voice);
const mix = { waves: M.mul( M.sub( 1, sea01), M.sub( 0.42, M.mul( reading, 0.14))), under: M.mul( under, 0.34), music: M.mul( music, M.sub( 0.3, M.mul( reading, 0.15))) };
[is25, is4, is8, isHome, B.and(taken, B.not(isSea, null)), B.and(taken, isSea)].forEach((v, i) => { mix['fact' + (i + 1)] = M.mul( M.mul( v, 0.95), voice); });
// the way there: the beach is the first half, the sea the second
N('w-bar', 'hudbar', 'HUD progress', 620, -90, { element: 'progress', min: 0, max: 100 });
wire(M.add( M.mul( M.sub( 1, sea01), M.mul( M.clamp( M.div( x, 12), 1), 50)), M.mul( sea01, M.add( 50, M.mul( M.clamp( M.div( x, 23), 1), 50)))), 'w-bar', 'value');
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
const read = [later(hatched, 4.9, 'Read fact 1', fresh), later(end3, 1.7, 'Read fact 2', fresh), later(end7, 2.1, 'Read fact 3', fresh), later(end9, 2.8, 'Read the last fact', fresh), later(fell, 1.8, 'Read about the birds', [fresh, bTry]), later(fell, 1.8, 'Read about the fish', [fresh, bTry])];
const closing = M.mul(near, B.not(glare, null));
mix.cry = M.mul(B.not(isSea, null), M.mul(B.not(glare, null), 0.5)); mix.heart = M.mul(M.max(0, M.sub(closing, 0.35)), 0.9);
sound('cry', 'cry', 'A gull', {}, [when(C.gt(closing, 0.3), 'It comes nearer').on, fell], 'cry');
sound('heart', 'heart', 'A heart beats as it comes near', { loop: true, playing: true }, '', 'heart');
Object.entries(facts).forEach(([key, f], i) => sound('voice-' + key, 'voice-' + key, 'Read aloud: ' + f.title, { volume: 0, caption: f.title }, read[i], 'fact' + (i + 1)));
N('flash', 'screenflash', 'Under the surface', 620, -260, { color: '#0a2c44', strength: 1, seconds: 2.6, who: 'everyone', vibrate: false });
wire(closes, 'flash', 'trigger');

T('n-read', 'First Tide: read me first', 'Type the letters to take a hatchling from the nest to the open sea. There is no script here, so a phone never has to stop one. **What the game remembers** holds a few variables; each key press works out new ones from the old in **The rules**; Motion, Sound and the HUD read them. The graph is written by `scripts/first-tide` in the scenes repo (`logic.cjs` explains it): change it there and build again.', 0, -300, { w: 380, h: 230, color: 'blue' });
T('n-link', 'The charity link', 'The end card keeps a place for a charity link: the HUD elements `donate-place` and `donate-text`, which now say to look up a sea turtle group near you. A HUD button cannot open a web page yet, so put the address there as text, or use Send to Page when the game is embedded.', 420, -300, { w: 340, h: 170, color: 'pink' });

// the graph opens as a few cards; double-click a group to see inside
const main = builder.done();
const pickIds = (re) => main.nodes.filter((n) => re.test(n.id) && n.type !== 'group' && n.type !== 'note').map((n) => n.id);
G('g-keys', 'Letter keys', pickIds(/^key[A-Z]$/), 0, -40);
G('g-buttons', 'Buttons and switches', pickIds(/^(b-|is-|drag)/), 0, 160);
G('g-game', 'Start, end and camera', pickIds(/^(gPlaying|gOver|gMenu|arrive|arriveMe|look|lookSea|clock)$/), 0, 360);
G('g-memory', 'What the game remembers', pickIds(/^(v_|set|snapshot)/), 260, -40);
G('g-rules', 'The rules: Math, Compare, tables', pickIds(/^(m|t|w|c|d|say)[0-9]+$/), 260, 160);
G('g-words', 'HUD: words', pickIds(/^w-/), 520, -40);
G('g-shows', 'HUD: what is shown', pickIds(/^v-/), 520, 160);
G('g-motion', 'Motion', pickIds(/^(a[0-9]+|o[0-9]+|(moveto|rotateto)[A-Z].*)$/), 520, 360);
G('g-sound', 'Sound', pickIds(/^(ears|s-.*|flash)$/), 520, 560);


// ---- the HUD: all of it fits a phone held upright (390 px)
const INK = '#fff6e6', SOFT = '#d6dfe8', GLOW = '#ffd98a', CARD = 'rgba(16, 24, 52, 0.9)', LINE = 'rgba(255, 217, 160, 0.35)';
const text = (id, anchor, x, y, w, h, label, style = {}, extra = {}) => ({ id, kind: 'text', anchor, x, y, w, h, z: 2, label, style: { color: INK, align: 'center', size: 15, ...style }, ...extra });
const panel = (id, anchor, x, y, w, h, style = {}) => ({ id, kind: 'panel', anchor, x, y, w, h, z: 1, label: '', style: { bg: CARD, radius: 22, border: LINE, ...style } });
const hudButton = (id, anchor, x, y, w, h, label, style = {}) => ({ id, kind: 'button', anchor, x, y, w, h, z: 3, label, enabled: true, style: { size: 17, weight: '700', align: 'center', bg: 'linear-gradient(#ffc978, #f0903c)', color: '#2a1a12', border: '#ffe2ae', radius: 18, ...style } });
const quiet = { size: 13, weight: '500', bg: 'rgba(16, 24, 52, 0.62)', color: SOFT, border: LINE, radius: 15 };
/** a switch: a button with no words of its own, and the words for on and off over it */
const onOff = (id, label, x, y, w, h) => [hudButton('sw-' + id, 'bottom-center', x, y, w, h, ' ', quiet), ...['on', 'off'].map((o) => text(id + '-' + o, 'bottom-center', x, y, w, h, label + ': ' + o, { size: 12, weight: '500', color: SOFT }, { z: 4 }))];
const TAP = { size: 33, weight: '700', bg: 'linear-gradient(rgba(74, 54, 60, 0.94), rgba(38, 28, 46, 0.94))', color: '#fff6e6', border: 'rgba(255, 217, 160, 0.75)', radius: 18 };
/** the letter to type floats ahead of the turtle, up and to the right of the middle, in a glow */
const AHEAD = [136, -152];
const factCard = (id, f) => [
	text(id + '-title', 'bottom-center', 0, 276, 320, 34, f.title, { size: 21, weight: '700', color: GLOW }),
	text(id + '-text', 'bottom-center', 0, 160, 320, 116, f.text, { size: 16 }, { wrap: true }),
	text(id + '-source', 'bottom-center', 0, 136, 320, 20, 'Source: ' + f.source, { size: 12, color: '#a9b8cc' })
];
const screens = [
	{ id: 'menu', name: 'Menu', showWhile: 'menu', input: 'menu', elements: [
		text('title', 'top-center', 0, 78, 370, 70, 'First Tide', { size: 56, weight: '700', color: '#fff4dc' }),
		panel('title-card', 'top-center', 0, 74, 366, 128, { bg: 'rgba(40, 20, 60, 0.3)', border: 'rgba(255, 255, 255, 0.12)', radius: 26 }),
		text('subtitle', 'top-center', 0, 148, 330, 50, 'A baby turtle, a wide beach and a long way to swim. One letter is one step.', { size: 17, color: '#ffeccf' }, { wrap: true }),
		hudButton('calm-btn', 'bottom-center', -91, 132, 172, 62, 'Calm', { size: 21 }), hudButton('brave-btn', 'bottom-center', 91, 132, 172, 62, 'Survive', { size: 21, bg: 'linear-gradient(#ff8f72, #c93f4c)', color: '#fff4ea', border: '#ffc2ae' }),
		text('calm-says', 'bottom-center', -91, 88, 172, 40, 'No danger, no hurry, no score', { size: 12.5, color: '#ffeccf' }, { wrap: true }), text('brave-says', 'bottom-center', 91, 88, 172, 40, 'Keep typing: hunters are about', { size: 12.5, color: '#ffeccf' }, { wrap: true }),
		...onOff('voice2', 'Voice', -66, 28, 124, 40), ...onOff('music2', 'Music', 66, 28, 124, 40),
		// the app draws a HUD picture from the second time it is on screen; here is the first
		...['icon', 'flag'].map((k, i) => ({ id: 'warm-' + k, kind: 'image', anchor: 'top-left', x: i * 10, y: 200, w: 8, h: 8, z: 0, label: '', src: '$picture:' + k, fit: 'contain', style: { opacity: 0 } }))
	] },
	{ id: 'play', name: 'Play', showWhile: 'playing', input: 'menu', elements: [
		// Enter and Space press the first button that shows: Keep going or Try again on a card, else the harmless switch
		hudButton('cont-btn', 'bottom-center', 0, 80, 190, 48, 'Keep going'), hudButton('try-btn', 'bottom-center', 0, 80, 190, 48, 'Try again'),
		...onOff('tap', 'Tap letters', 0, 20, 116, 36),
		panel('place-card', 'top-center', 0, 54, 312, 52, { bg: 'rgba(30, 20, 48, 0.42)', radius: 18, border: 'rgba(255, 255, 255, 0.14)' }),
		...['The nest', 'The beach, away from the dunes', 'The beach, down to the water', 'Into the water', 'The first swim', 'Out to the open ocean'].map((t, i) => text('place-' + (i + 1), 'top-center', 0, 58, 300, 22, t, { size: 14, weight: '600', color: '#fff1d8' })),
		{ id: 'turtle-icon', kind: 'image', anchor: 'top-center', x: -122, y: 72, w: 44, h: 36, z: 3, label: '', src: '$picture:icon', fit: 'contain', style: {} }, { id: 'flag-icon', kind: 'image', anchor: 'top-center', x: 118, y: 74, w: 28, h: 30, z: 3, label: '', src: '$picture:flag', fit: 'contain', style: {} },
		{ id: 'progress', kind: 'bar', anchor: 'top-center', x: 0, y: 84, w: 204, h: 12, z: 2, label: '', min: 0, max: 100, value: 0, style: { color: 'linear-gradient(#b8f26a, #4fae35)', bg: 'rgba(16, 24, 52, 0.62)', radius: 7, border: 'rgba(255, 255, 255, 0.28)' } },
		panel('score-card', 'top-left', 8, 108, 122, 60, { bg: 'rgba(30, 20, 48, 0.5)', radius: 16, border: 'rgba(255, 255, 255, 0.14)' }),
		{ id: 'star', kind: 'richtext', anchor: 'top-left', x: 14, y: 112, w: 30, h: 28, z: 2, label: '{color:#ffce3a}{icon:star}{/color}', style: { size: 22 } },
		text('score', 'top-left', 42, 112, 96, 28, '', { size: 22, weight: '700', align: 'left' }), text('combo', 'top-left', 16, 138, 90, 28, '', { size: 20, weight: '700', align: 'left', color: '#ffb43a' }),
		panel('key-halo', 'center', AHEAD[0], AHEAD[1], 190, 190, { bg: 'radial-gradient(circle, rgba(255, 226, 130, 1) 0%, rgba(255, 186, 66, 0.6) 48%, rgba(255, 160, 40, 0) 70%)', border: 'rgba(0, 0, 0, 0)', radius: 95 }),
		panel('key-card', 'center', AHEAD[0], AHEAD[1], 92, 92, { bg: 'linear-gradient(rgba(214, 120, 52, 0.96), rgba(140, 62, 44, 0.96))', border: '#fff0b8', radius: 22 }),
		text('letter', 'center', AHEAD[0], AHEAD[1] - 5, 92, 80, '', { size: 56, weight: '700', color: '#fffaf0' }, { z: 3 }),
		text('next1', 'center', AHEAD[0] + 33, AHEAD[1] + 31, 20, 20, '', { size: 15, weight: '700', color: '#ffdfae' }, { z: 3 }),
		panel('word-halo', 'center', 0, -206, 384, 140, { bg: 'radial-gradient(ellipse, rgba(140, 240, 255, 0.9) 0%, rgba(80, 200, 255, 0.45) 50%, rgba(60, 160, 255, 0) 70%)', border: 'rgba(0, 0, 0, 0)', radius: 70 }),
		panel('word-card', 'center', 0, -206, 300, 74, { bg: 'linear-gradient(rgba(24, 104, 190, 0.93), rgba(10, 48, 122, 0.93))', border: '#b8f2ff', radius: 24 }),
		{ id: 'word', kind: 'richtext', anchor: 'center', x: 0, y: -204, w: 300, h: 60, z: 2, label: '', style: { size: 40, weight: '600', color: '#ffffff', align: 'center' } },
		...['Type the letter, or tap it', 'Each right letter is one step', 'Now whole words', 'Not yet. Try again', 'A small slide back. Try again', 'Resting at the checkpoint. Try again', 'The lights drew it inland. Type it back', 'The lamps are shielded. Follow the bright sea'].map((t, i) => text('hint-' + (i + 1), 'bottom-center', 0, 150, 370, 24, t, { size: 15, weight: '600', color: '#fff1d8' })),
		...['A', 'B', 'C', 'D'].map((l, i) => hudButton('tap' + l, 'bottom-center', -132 + i * 88, 66, 80, 78, '', TAP)),
		...onOff('voice', 'Voice', -112, 20, 100, 36), ...onOff('music', 'Music', 112, 20, 100, 36),
		panel('fact-card', 'bottom-center', 0, 66, 356, 256), ...factCard('fact1', facts.sand), ...factCard('fact2', facts.light), ...factCard('fact3', facts.ocean),
		panel('fall-card', 'bottom-center', 0, 66, 356, 256, { border: 'rgba(255, 143, 114, 0.6)' }), ...factCard('bird', facts.birds), ...factCard('fish', facts.fish),
		// what a drag moves: sliders without a picture, under everything else (a HUD has no drag of its own)
		...Array.from({ length: ROWS }, (_, i) => ({ id: 'drag-' + i, kind: 'slider', anchor: 'top-center', x: 0, y: 150 + i * 16, w: 1600, h: 16, z: 0, label: '', min: 0, max: 1333, step: 1, value: 666, shared: false, enabled: true, style: { opacity: 0, size: 12, pad: 0 } }))
	] },
	{ id: 'blank', name: 'Nothing, for a blink', input: 'menu', elements: [text('blank-text', 'center', 0, 0, 8, 8, '\u00a0')] },
	{ id: 'end', name: 'End card', showWhile: 'over', input: 'menu', elements: [
		hudButton('again-btn', 'bottom-center', -62, 74, 190, 50, 'Hatch again'), hudButton('menu-btn', 'bottom-center', 102, 74, 108, 50, 'Menu', quiet),
		panel('end-card', 'bottom-center', 0, 16, 360, 440),
		text('end-title', 'bottom-center', 0, 408, 330, 34, facts.home.title, { size: 22, weight: '700', color: GLOW }), text('end-text', 'bottom-center', 0, 338, 316, 66, facts.home.text, { size: 16 }, { wrap: true }),
		text('end-source', 'bottom-center', 0, 316, 320, 18, 'Source: ' + facts.home.source, { size: 12, color: '#a9b8cc' }), text('help-title', 'bottom-center', 0, 270, 320, 28, 'Help save real turtles', { size: 19, weight: '700' }),
		text('help-text', 'bottom-center', 0, 206, 316, 60, 'On a nesting beach: turn off or shield lights, fill in holes, flatten sandcastles and keep your distance.', { size: 14, color: SOFT }, { wrap: true }),
		// THE PLACE FOR A LINK: these two elements. Once a charity is chosen, put its name and address in
		// donate-text (or a button here when the app can open a web page). The game itself takes no money.
		panel('donate-place', 'bottom-center', 0, 138, 316, 58, { bg: 'rgba(255, 201, 120, 0.12)', border: '#f0b46c', radius: 14 }), text('donate-text', 'bottom-center', 0, 140, 296, 54, 'To do more, look up a sea turtle group near you. This game takes no money.', { size: 14, color: GLOW }, { wrap: true }),
		text('end-facts', 'bottom-center', 0, 26, 330, 38, 'Facts: fisheries.noaa.gov/species/green-turtle and /loggerhead-turtle', { size: 12, color: '#a9b8cc' }, { wrap: true })
	] }
];

const sounds = ['waves', 'under', 'music', 'note0', 'note1', 'note2', 'note3', 'note4', 'slide', 'crack', 'word', 'splash', 'cry', 'heart', ...Object.keys(facts).map((k) => 'voice-' + k)].map((key) => ({ key, name: key + '.mp3', file: path.join(__dirname, 'audio', key + '.mp3') }));

module.exports = {
	SHAPES, PICTURES, NO_FOG, ADD,
	def: {
		kind: 'game', slug: 'first-tide', title: 'First Tide',
		description: 'A typing game about a baby sea turtle. Hatch it, crawl it down the beach at sunset and swim it out to the open sea, one letter at a time. Calm has no danger and no hurry; in Survive a gull and a big fish close in when you type too slowly, and lit houses pull it the wrong way. True facts on the way, read aloud. Tap the letters on a phone; drag to look round.',
		author: 'theprototype', license: 'CC0-1.0', tags: ['typing', 'calm', 'learning', 'touch'],
		env: {
			preset: 'custom', base: 'sunset', exposure: 1.05, background: { top: '#4a3f86', bottom: '#f58b5c' }, fog: { color: '#e08a6e', near: 34, far: 190 },
			sun: { color: '#ffb469', intensity: 4.2, dir: [0.6, 0.36, -0.55] }, hemi: { sky: '#c0a8ff', ground: '#c08468', intensity: 1.9 }
		},
		physics: { ground: { enabled: false }, play: { interaction: 'off', walker: false, simOnPlay: false, cursor: 'free', banner: { mode: 'hide' } } },
		post: { enabled: true, changedAt: 0, effects: [{ id: 'tone', kind: 'tonemapping', enabled: true, params: { mode: 'ACES_FILMIC' } }, { id: 'bloom', kind: 'bloom', enabled: true, params: { intensity: 0.6, luminanceThreshold: 0.85 } }, { id: 'aa', kind: 'smaa', enabled: true, params: {} }] },
		view: { pos: [-3.6, 2.6, 4.2], target: [2.2, 0, 0] }, thumb: { camera: 'Game camera' },
		objects, graphs: { scene: main }, shaders, sounds, hud: { scene: { active: '', changedAt: 0, screens } }
	}
};
