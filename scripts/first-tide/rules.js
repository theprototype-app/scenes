// FIRST TIDE: THE RULES. What each key, tap and button does on the way from the nest to the open sea.
// Change anything here and press Ctrl+S.
//
//   A right key moves the turtle on. A wrong key lets it slide back a little, never past the last
//   checkpoint. There is no timer and no way to lose.
//
// How it plugs into the Main graph:
//   inputs    one per letter key (kA to kZ), the four big tap buttons, Keep going and the switches
//   outputs   words for the HUD, what is shown, and numbers the motion scripts draw the turtle from;
//             the events play a sound each (`good0`, `bad`, `dive`, `saySand` ...)
//
// Moving is "from, to, since, for how long": the scripts work out where the turtle is at this moment,
// the same on every screen, so nothing is sent while it crawls.

/** the first stretch keeps to the resting keys and their neighbours, the second uses them all */
const EASY = 'ASDFJKLGHEIRU';
const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SEA_ONE = ['WAVE', 'FOAM', 'TIDE', 'SALT', 'BLUE', 'DEEP', 'KELP', 'SWIM', 'CALM', 'MOON'];
const SEA_TWO = ['DRIFT', 'CORAL', 'GLIDE', 'OCEAN', 'FLOAT', 'SHELL', 'LIGHT', 'WATER', 'SHORE', 'SHINE'];
/** filled in from facts.json when the scene is built */
const FACTS = {};
/** a HUD text with an empty line shows its number, so "nothing" is one space that does not break */
const NONE = '\u00a0';
const DONE = '#8fd0c8';
const DIM = '#9fb3c8';

export default behaviour({
	name: 'First Tide rules',
	params: {
		step: { value: 0.5, min: 0.1, max: 2, step: 0.05, unit: 'm' },
		slip: { value: 0.28, min: 0, max: 1, step: 0.02, unit: 'm' },
		stretch: { value: 5.5, min: 2, max: 5.8, step: 0.1, unit: 'm' },
		words: { value: 5, min: 1, max: 8, step: 1 },
		glide: { value: 2.3, min: 1, max: 4, step: 0.1, unit: 'm' }
	},
	state: {
		phase: 'menu', next: '', want: '', queue: '', word: '', at: 0, wordsLeft: 0, used: '', cp: 0, goal: 0, note: 0, slips: 0,
		// drawn by the scripts
		stage: 0, since: 0, near: 0, hatched: 0, cracks: 0, crackAt: 0, wrongAt: 0,
		fx: 0, tx: 0, t0: 0, dur: 1, cf: 0, ct: 0, c0: 0, cd: 1,
		// read by the HUD
		letter: NONE, coming: NONE, wordLine: NONE, hint: NONE, place: NONE, bar: 0,
		showKey: 0, showWord: 0, showTap: 0, showFact: 0, showPlay: 1, tap: 1,
		a: '', b: '', c: '', d: '', factTitle: '', factText: '', factSource: '',
		talk: 0, talkAt: 0, voice: 1, music: 1, voiceLabel: 'Voice: on', musicLabel: 'Music: on', tapLabel: 'Tap letters: on'
	},
	inputs: ['arrive', 'begin', 'cont', 'tapA', 'tapB', 'tapC', 'tapD', 'swTap', 'swVoice', 'swMusic', 'KEYS'],
	outputs: [
		'stage', 'since', 'near', 'hatched', 'cracks', 'crackAt', 'wrongAt', 'fx', 'tx', 't0', 'dur', 'cf', 'ct', 'c0', 'cd',
		'letter', 'coming', 'wordLine', 'hint', 'place', 'bar', 'showKey', 'showWord', 'showTap', 'showFact', 'showPlay',
		'a', 'b', 'c', 'd', 'factTitle', 'factText', 'factSource', 'talk', 'talkAt', 'voice', 'music', 'voiceLabel', 'musicLabel', 'tapLabel',
		'good0', 'good1', 'good2', 'good3', 'good4', 'bad', 'cracked', 'wordDone', 'dive', 'finished',
		'saySand', 'sayLight', 'sayOcean', 'sayHome'
	],
	on: {
		arrive() { this.reset('menu'); },
		begin() {
			this.reset('hatch');
			this.state.near = this.clock();
			this.state.place = 'The nest';
			this.state.word = 'HATCH';
			this.state.showKey = 1;
			this.ask('H', 'ATCH');
			this.state.hint = 'Type the letter, or tap it';
		},
		cont() { if (this.state.showFact) this.goOn(); },
		tapA() { this.answer(this.state.a); },
		tapB() { this.answer(this.state.b); },
		tapC() { this.answer(this.state.c); },
		tapD() { this.answer(this.state.d); },
		swTap() { this.setTap(this.state.tap ? 0 : 1); },
		swVoice() {
			this.state.voice = this.state.voice ? 0 : 1;
			this.state.voiceLabel = this.state.voice ? 'Voice: on' : 'Voice: off';
		},
		swMusic() {
			this.state.music = this.state.music ? 0 : 1;
			this.state.musicLabel = this.state.music ? 'Music: on' : 'Music: off';
		},
		/* KEY HANDLERS */
	},

	/** everything back to the nest; the player's own switches stay as they are */
	reset(phase) {
		const s = this.state;
		Object.assign(s, {
			phase, next: '', want: '', queue: '', word: '', at: 0, wordsLeft: 0, used: '', cp: 0, goal: 0, note: 0, slips: 0,
			stage: 0, since: this.clock(), near: 0, hatched: 0, cracks: 0, crackAt: 0, wrongAt: 0,
			fx: 0, tx: 0, t0: 0, dur: 1, cf: 0, ct: 0, c0: 0, cd: 1,
			letter: NONE, coming: NONE, wordLine: NONE, hint: NONE, place: NONE, bar: 0,
			showKey: 0, showWord: 0, showTap: 0, showFact: 0, showPlay: 1, talk: 0
		});
	},

	/** the scripts' clock: seconds of the day, the same on every screen */
	clock() { return this.now() % 86400; },

	/** a real key: the big buttons step aside for someone who types */
	typed(letter) {
		if (this.state.want && this.state.tap) this.setTap(0);
		this.answer(letter);
	},
	setTap(on) {
		const s = this.state;
		s.tap = on;
		s.tapLabel = on ? 'Tap letters: on' : 'Tap letters: off';
		s.showTap = on && s.want ? 1 : 0;
	},

	/** ask for the next letter, with three others beside it for the tap buttons */
	ask(letter, coming) {
		const s = this.state;
		s.want = letter;
		s.letter = letter;
		s.coming = coming ? coming.split('').join('  ') : NONE;
		const others = [];
		while (others.length < 3) {
			const l = this.pick(ALL.split(''));
			if (l !== letter && !others.includes(l)) others.push(l);
		}
		others.splice(this.randInt(0, 3), 0, letter);
		[s.a, s.b, s.c, s.d] = others;
		s.showTap = s.tap ? 1 : 0;
	},
	quiet() {
		Object.assign(this.state, { want: '', letter: NONE, coming: NONE, wordLine: NONE, showKey: 0, showWord: 0, showTap: 0, hint: NONE });
	},

	answer(letter) {
		const s = this.state;
		if (!s.want || !letter) return;
		if (letter === s.want) {
			this.emit('good' + s.note);
			s.note = (s.note + 1 + this.randInt(0, 1)) % 5;
			if (s.phase === 'hatch') this.crackOne();
			else if (s.phase === 'beach1' || s.phase === 'beach2') this.crawl();
			else this.stroke();
			return;
		}
		s.wrongAt = this.clock();
		s.slips++;
		this.emit('bad');
		if (s.phase === 'hatch') { s.hint = 'Not yet. Look for ' + s.want; return; }
		const back = Math.max(s.cp, s.tx - this.params.slip);
		this.moveTo(back, 0.9);
		s.hint = back > s.cp ? 'A small slide back. Look for ' + s.want : 'Resting at the checkpoint. Look for ' + s.want;
	},

	crackOne() {
		const s = this.state;
		s.cracks++;
		s.crackAt = this.clock();
		this.emit('cracked');
		s.hint = NONE;
		if (s.cracks < 5) return this.ask(s.word[s.cracks], s.word.slice(s.cracks + 1));
		this.quiet();
		s.hatched = this.clock();
		this.after(1.7, 'leaveNest');
		this.after(4.4, 'fact', 'sand', 'beach1');
	},

	leaveNest() { this.moveTo(1, 2.2); },

	/** a stretch of beach, one letter a step */
	startBeach(n) {
		const s = this.state;
		s.phase = 'beach' + n;
		s.stage = 1;
		s.cp = s.tx;
		s.goal = 1 + this.params.stretch * n;
		s.place = n === 1 ? 'The beach, away from the dunes' : 'The beach, down to the water';
		s.showKey = 1;
		s.queue = '';
		s.hint = n === 1 ? 'Each right letter is one step' : NONE;
		this.nextLetter();
	},
	nextLetter() {
		const s = this.state;
		const pool = (s.phase === 'beach1' ? EASY : ALL).split('');
		while (s.queue.length < 4) {
			const l = this.pick(pool);
			if (l !== s.queue[s.queue.length - 1] && l !== s.want) s.queue += l;
		}
		const l = s.queue[0];
		s.queue = s.queue.slice(1);
		this.ask(l, s.queue);
	},
	crawl() {
		const s = this.state;
		const x = Math.min(s.goal, s.tx + this.params.step);
		this.moveTo(x, 0.55, 0.12); // the camera keeps close, so a phone never loses the front flipper
		s.hint = NONE;
		if (x < s.goal - 0.01) return this.nextLetter();
		s.cp = s.goal;
		this.quiet();
		if (s.phase === 'beach1') return this.after(1.2, 'fact', 'light', 'beach2');
		s.phase = 'enter';
		s.place = 'Into the water';
		this.after(0.7, 'wadeIn');
	},
	wadeIn() {
		this.moveTo(this.state.tx + 3.4, 2.6, 0.1);
		this.emit('dive');
		this.after(1.9, 'under');
	},
	/** the beach is over: the second set, under the surface */
	under() {
		const s = this.state;
		const t = this.clock();
		Object.assign(s, { stage: 2, since: t, fx: -2.5, tx: 0, t0: t, dur: 2.4, cf: -0.5, ct: 0, c0: t, cd: 2.4, cp: 0 });
		this.after(1.8, 'startSea', 1);
	},

	/** a stretch of sea, one word at a time */
	startSea(n) {
		const s = this.state;
		s.phase = 'sea' + n;
		s.place = n === 1 ? 'The first swim' : 'Out to the open ocean';
		s.wordsLeft = this.params.words;
		s.hint = n === 1 ? 'Now whole words' : NONE;
		s.showWord = 1;
		this.nextWord();
	},
	nextWord() {
		const s = this.state;
		const pool = (s.phase === 'sea1' ? SEA_ONE : SEA_TWO).filter((w) => !s.used.split(' ').includes(w));
		s.word = this.pick(pool);
		s.used += ' ' + s.word;
		s.at = 0;
		s.cp = s.tx;
		s.goal = s.tx + this.params.glide;
		this.drawWord();
		this.ask(s.word[0], '');
	},
	drawWord() {
		const s = this.state;
		const gap = (t) => t.split('').join(' ');
		const done = s.word.slice(0, s.at);
		const rest = s.word.slice(s.at + 1);
		s.wordLine = (done ? '{color:' + DONE + '}' + gap(done) + ' {/color}' : '') + '**' + (s.word[s.at] ?? '') + '**' + (rest ? '{color:' + DIM + '} ' + gap(rest) + '{/color}' : '');
	},
	stroke() {
		const s = this.state;
		s.at++;
		const left = s.word.length - s.at;
		this.moveTo(s.tx + (s.goal - s.tx) / (left + 1.6), 0.8);
		s.hint = NONE;
		if (left > 0) { this.drawWord(); return this.ask(s.word[s.at], ''); }
		this.moveTo(s.goal, 1.3);
		this.emit('wordDone');
		if (--s.wordsLeft > 0) return this.nextWord();
		s.cp = s.goal;
		this.quiet();
		if (s.phase === 'sea1') return this.after(1.6, 'fact', 'ocean', 'sea2');
		s.phase = 'home';
		this.moveTo(s.tx + 3, 5, 0); // the camera keeps level, so the turtle is in frame beside the end card
		this.after(1.8, 'finish');
	},
	finish() {
		this.state.talk = 4;
		this.state.talkAt = this.clock();
		this.emit('finished');
		this.after(1, 'say', 'sayHome');
	},
	say(name) { this.emit(name); },

	/** where the turtle is right now, then on to `x` (the motion script has the same easing) */
	moveTo(x, seconds, lag = 0.6) {
		const s = this.state;
		const t = this.clock();
		const ease = (from, to, t0, dur) => {
			const p = clamp((t - t0) / dur, 0, 1);
			return from + (to - from) * (1 - (1 - p) * (1 - p));
		};
		const now = ease(s.fx, s.tx, s.t0, s.dur);
		const cam = ease(s.cf, s.ct, s.c0, s.cd);
		Object.assign(s, { fx: now, tx: x, t0: t, dur: seconds, cf: cam, ct: x, c0: t, cd: seconds + lag });
		const sea = s.stage === 2;
		const whole = 1 + this.params.stretch * 2;
		s.bar = sea ? 50 + 50 * clamp(x / (this.params.glide * this.params.words * 2), 0, 1) : 50 * clamp(x / whole, 0, 1);
	},

	/** a true fact between two stretches; the facts and their sources are in facts.json */
	fact(key, next) {
		const f = FACTS[key];
		const s = this.state;
		s.next = next;
		s.phase = 'fact';
		s.factTitle = f.title;
		s.factText = f.text;
		s.factSource = 'Source: ' + f.source;
		s.showFact = 1;
		s.showPlay = 0;
		s.talk = f.n;
		s.talkAt = this.clock();
		this.after(0.5, 'say', f.say);
	},
	goOn() {
		const s = this.state;
		s.showFact = 0;
		s.showPlay = 1;
		s.talk = 0;
		if (s.next === 'beach1') return this.startBeach(1);
		if (s.next === 'beach2') return this.startBeach(2);
		this.startSea(2);
	}
});
