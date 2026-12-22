// FIRST TIDE: THE RULES, as nodes. No Script and no Behaviour: the app gives code that came with a file 8 ms of
// a frame and stops it after three slow ones, and on a phone the first few runs of any code are that slow. So the
// rules are the app's own nodes: Set Variable for what the game remembers, Math and Compare (standard library)
// for what follows from it, Switcher for tables, When True for "at the moment that ...", Delay for waiting.
//
// HOW IT WORKS. Each key and tap writes the variable `press` (which letter) and adds one to `presses`. One tick
// later PRESS fires, and one row of Set Variable nodes works out everything
// new from everything old:
//   ok      1 right, 0 wrong, 3 not asked, 2 nothing pressed in this stretch yet
//   k       letters done in this stretch
//   fx tx t0 du   the move: from, to, since, for how long (the motion nodes draw it)
//   ph      0 menu, 1 hatch, 2 out of the egg, 2.5 fact, 3 beach, 3.5, 4 fact, 5 beach, 6 wading in, 6.5 under,
//           7 sea, 7.5, 8 fact, 9 sea, 10 home. Odd = a letter is asked for
// All of a row read the values from before the row: every value is worked out once a tick, and `snapshot`, first
// in line, asks for all of them.
//
// Letters are not stored: letter k of a stretch is a sum of k and the seed `sd`, so the same everywhere.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const EASY = 'ASDFGHJKLERUIO'; // the first stretch: the resting keys and their neighbours (two rows of seven)
const SEA_ONE = ['WAVE', 'FOAM', 'TIDE', 'SALT', 'BLUE', 'DEEP', 'KELP', 'SWIM', 'CALM', 'MOON'];
const SEA_TWO = ['DRIFT', 'CORAL', 'GLIDE', 'OCEAN', 'FLOAT', 'SHELL', 'LIGHT', 'WATER', 'SHORE', 'SHINE'];
const STEP = 0.5, SLIP = 0.28; // metres: a right letter on the beach, a wrong one anywhere
const NEST = 1, BEACH = 5.5; // metres: where the first stretch starts, how long each one is
const WORDS = 5, GLIDE = 2.3; // a stretch of sea: how many words, how far each one goes

/** the small language the graph is written in @param {any} b graphBuilder() */
function language({ N, E, L }) {
	let n = 0;
	const wire = (v, node, input) => { if (Array.isArray(v?.[0])) v.forEach((one) => wire(one, node, input)); else if (Array.isArray(v)) E(v[0], node, input, v[1]); };
	const lib = (type, op) => (a, b = 0, label = op) => {
		const id = 'm' + ++n, values = {};
		if (!Array.isArray(a)) values.a = a;
		if (b !== null && !Array.isArray(b)) values.b = b;
		L(id, 'std/' + type, label, 300 + (n % 8) * 170, 1000 + Math.floor(n / 8) * 90, { params: { op }, values });
		wire(a, id, 'a'); wire(b, id, 'b');
		return [id, 'out'];
	};
	const M = Object.fromEntries(['add', 'sub', 'mul', 'div', 'min', 'max', 'mod', 'pow', 'sin', 'abs', 'floor', 'clamp', 'neg'].map((op) => [op, lib('math', op)]));
	const C = Object.fromEntries(['eq', 'gt', 'gte', 'lt', 'lte'].map((op) => [op, lib('compare', op)]));
	const B = Object.fromEntries(['and', 'or', 'not'].map((op) => [op, lib('gate', op)]));
	/** one node for a whole list: a sum, or "any of these" */
	const many = (type, op) => (...list) => {
		const id = 'm' + ++n, names = 'abcdefgh'.slice(0, list.length).split('');
		if (list.length > 8 || list.length < 2) throw new Error(op + ': two to eight inputs');
		L(id, 'std/' + type, op, 300 + (n % 8) * 170, 1000 + Math.floor(n / 8) * 90, { params: { op, extras: names.slice(2) }, values: Object.fromEntries(list.flatMap((v, i) => (Array.isArray(v) ? [] : [[names[i], v]]))) });
		list.forEach((v, i) => wire(v, id, names[i]));
		return [id, 'out'];
	};
	const any = many('gate', 'or'), every = many('gate', 'and'), sum = many('math', 'add');
	/** c ? p : q */
	const pick = (c, p, q) => {
		const id = 'm' + ++n;
		L(id, 'std/select', 'either or', 300 + (n % 8) * 170, 1000 + Math.floor(n / 8) * 90, { values: { ...(Array.isArray(q) ? {} : { a: q }), ...(Array.isArray(p) ? {} : { b: p }) } });
		wire(c, id, 'index'); wire(q, id, 'a'); wire(p, id, 'b');
		return [id, 'out'];
	};
	const vars = new Map();
	/** a variable of the game, as it stands */
	const V = (name, fallback = 0) => {
		if (!vars.has(name)) vars.set(name, N('v_' + name, 'getvariable', name, 100, vars.size * 80, { name: 'ft_' + name, fallback, output: 'number' }));
		return [vars.get(name), undefined];
	};
	let sets = 0;
	/** when `on` fires, these variables become these values @param {any} on @param {Record<string, any>} values */
	const set = (on, values, label = 'Set') => {
		for (const [name, v] of Object.entries(values)) {
			const id = 'set' + ++sets;
			N(id, 'setvariable', label + ': ' + name, 1500, sets * 80, { name: 'ft_' + name, op: 'set', scope: 'shared', value: Array.isArray(v) ? 0 : v });
			wire(on, id, 'trigger'); wire(v, id, 'value');
		}
	};
	/** at the moment `value` turns true / false */
	const when = (value, label) => { const id = 'w' + ++n; L(id, 'std/whentrue', label, 1300, n * 40, {}); wire(value, id, 'value'); return { on: [id, 'on'], off: [id, 'off'] }; };
	/** entry number `index` of a list of nodes */
	const table = (index, entries, label) => {
		const id = 't' + ++n;
		N(id, 'switcher', label, 1700, n * 40, { items: entries.map((_, i) => String(i)), index: 0 });
		wire(index, id, 'index');
		entries.forEach((e, i) => wire(e, id, 'in' + i));
		return [id, 'value'];
	};
	const words = new Map();
	/** some words, as a value (a variable nobody writes, which reads its fallback) */
	const say = (text) => { if (!words.has(text)) words.set(text, N('say' + words.size, 'getvariable', 'Words', 1900, words.size * 60, { name: 'ft_words', fallback: text, output: 'text' })); return [words.get(text), undefined]; };
	const count = (value, label) => [N('c' + ++n, 'number', label, 1900, n * 30, { value, step: 1 }), undefined];
	const later = (on, seconds, label, cancel) => { const id = 'd' + ++n; N(id, 'delay', label, 1300, n * 40, { seconds }); wire(on, id, 'trigger'); if (cancel) wire(cancel, id, 'cancel'); return [id, undefined]; };
	return { wire, M, C, B, any, every, sum, pick, V, set, when, table, say, count, later, vars };
}

/** a number between 0 and 1 from a whole number: the usual shader dice */
const dice = ({ M }, n, salt) => M.mod(M.mul(M.sin(M.add(M.mul(n, 12.9898), salt)), 43758.5453), 1);
/** a word as one number, and letter `i` of it */
const code = (word) => [...word].reduce((sum, c, i) => sum + LETTERS.indexOf(c) * 26 ** i, 0);

module.exports = { LETTERS, EASY, SEA_ONE, SEA_TWO, STEP, SLIP, NEST, BEACH, WORDS, GLIDE, language, dice, code };
