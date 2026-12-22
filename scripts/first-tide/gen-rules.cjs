// The rules file needs one handler per letter key (a behaviour has no "any key" event), so those
// 26 lines are written here and the rest of the file is rules.js as it stands.
const fs = require('fs');
const path = require('path');
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
function rulesSource() {
	const facts = JSON.parse(fs.readFileSync(path.join(__dirname, 'facts.json'), 'utf8'));
	const table = Object.fromEntries(Object.entries(facts).map(([k, f], i) => [k, { title: f.title, text: f.text, source: f.source, n: i + 1, say: 'say' + k[0].toUpperCase() + k.slice(1) }]));
	return fs
		.readFileSync(path.join(__dirname, 'rules.js'), 'utf8')
		.replace('const FACTS = {};', () => 'const FACTS = ' + JSON.stringify(table, null, '\t') + ';')
		.replace("'KEYS'", LETTERS.map((l) => `'k${l}'`).join(', '))
		.replace('/* KEY HANDLERS */', LETTERS.map((l) => `k${l}() { this.typed('${l}'); }`).join(',\n\t\t') + ',');
}
module.exports = { LETTERS, rulesSource };
