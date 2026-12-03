'use strict';
// Compare the port with the output of the original tool, saved in golden/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { main } = require('../bin/asnmatch');

const GOLDEN = path.join(__dirname, '..', 'golden');
const QTY = ['ordered', 'shipped', 'received'];
const EXT = { json: 'json', text: 'txt', csv: 'csv', md: 'md' };

process.chdir(path.join(GOLDEN, 'inputs')); // the golden cases use paths relative to inputs/

const cases = fs.readdirSync(GOLDEN).filter((n) => fs.existsSync(path.join(GOLDEN, n, 'case.json'))).sort();

async function call(args) {
  let out = '';
  const code = await main(['match', ...args], (s) => { out += s; }, () => {});
  return { code, out };
}

// Quantities are text. Compare them as numbers rounded to 10 decimal places.
const round = (v) => (v === null ? null : Math.round(Number(v) * 1e10) / 1e10);
const norm = (report) => ({
  ...report,
  findings: report.findings.map((f) => ({ ...f, ...Object.fromEntries(QTY.map((k) => [k, round(f[k])])) })),
});

test('there are at least 3 golden cases', () => {
  assert.ok(cases.length >= 3, `found ${cases.length}`);
});

for (const name of cases) {
  const c = JSON.parse(fs.readFileSync(path.join(GOLDEN, name, 'case.json'), 'utf8'));
  const expected = (fmt) => fs.readFileSync(path.join(GOLDEN, name, `expected.${EXT[fmt]}`), 'utf8').replace(/\r\n/g, '\n');

  test(`golden ${name}: JSON report and exit code`, async () => {
    const { code, out } = await call([...c.args, '--format', 'json']);
    assert.equal(code, c.exit);
    assert.deepEqual(norm(JSON.parse(out)), norm(JSON.parse(expected('json'))));
  });

  for (const fmt of ['text', 'csv', 'md']) {
    test(`golden ${name}: ${fmt} output is identical`, async () => {
      const { out } = await call([...c.args, '--format', fmt]);
      assert.equal(out, expected(fmt));
    });
  }
}
