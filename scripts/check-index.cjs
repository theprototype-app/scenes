#!/usr/bin/env node
// index.json says what the card shows, so it has to match the files next to it.
//   node scripts/check-index.cjs          report, exit 1 on any mismatch
//   node scripts/check-index.cjs --write  set every `bytes` from its scene file
// Run --write after replacing a scene.tpscene by hand or with a script.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const indexFile = path.join(root, 'index.json');
const write = process.argv.includes('--write');

let text = fs.readFileSync(indexFile, 'utf8');
const index = JSON.parse(text);
const problems = [];
let rows = 0;
let written = 0;

for (const list of Object.values(index)) {
	if (!Array.isArray(list)) continue;
	for (const row of list) {
		rows++;
		for (const key of ['scene', 'thumb']) {
			if (!row[key] || !fs.existsSync(path.join(root, row[key])))
				problems.push(`${row.slug}: ${key} file is missing (${row[key]})`);
		}
		const file = row.scene && path.join(root, row.scene);
		if (!file || !fs.existsSync(file)) continue;
		const size = fs.statSync(file).size;
		if (row.bytes === size) continue;
		if (write && Number.isInteger(row.bytes)) {
			// replace only this row's number, so the file's layout is left alone
			const at = text.indexOf(`"slug": ${JSON.stringify(row.slug)}`);
			const next = text.slice(at).replace(/("bytes": )\d+/, `$1${size}`);
			if (at >= 0) {
				text = text.slice(0, at) + next;
				written++;
				continue;
			}
		}
		problems.push(`${row.slug}: bytes ${row.bytes}, file is ${size}`);
	}
}

if (written) fs.writeFileSync(indexFile, text);
for (const p of problems) console.log('FAIL ' + p);
console.log(`${rows} rows, ${written} rewritten, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
