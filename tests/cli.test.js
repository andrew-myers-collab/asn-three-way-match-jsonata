'use strict';
// Command line tests: exit codes, folder arguments, --out, the demo, and the planted defects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { main } = require('../bin/asnmatch');

const ROOT = path.join(__dirname, '..');
const SAMPLES = path.join(ROOT, 'samples');

async function call(argv) {
  let out = '';
  let err = '';
  const code = await main(argv, (s) => { out += s; }, (s) => { err += s; });
  return { code, out, err };
}

function tmp(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'asnmatch-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}

const pick = (re) => fs.readdirSync(SAMPLES).filter((n) => re.test(n)).sort().map((n) => path.join(SAMPLES, n));
const matchArgs = (...extra) => ['match', '--asn', ...pick(/^asn_/), '--receipt', ...pick(/^rcv_/),
  '--po', path.join(SAMPLES, 'po.csv'), '--uom', path.join(SAMPLES, 'uom.csv'), '--today', '2026-12-10', ...extra];

test('exit 1 when there is an ERROR finding', async () => {
  const r = await call(matchArgs());
  assert.equal(r.code, 1);
  assert.match(r.out, /15 ERROR, 2 WARN, 1 INFO\n$/);
});

test('exit 2 for a missing column, a missing file and a usage error', async (t) => {
  const d = tmp(t);
  fs.writeFileSync(path.join(d, 'po.csv'), 'po_number,line,item\nPO-1,1,A\n');
  let r = await call(['match', '--asn', ...pick(/^asn_001/), '--receipt', ...pick(/^rcv_001/), '--po', path.join(d, 'po.csv')]);
  assert.equal(r.code, 2);
  assert.match(r.err, /^error: .*missing column\(s\): qty_ordered, uom, due_date/);
  r = await call(['match', '--asn', 'nope.edi', '--receipt', 'nope.edi', '--po', path.join(SAMPLES, 'po.csv')]);
  assert.equal(r.code, 2);
  assert.match(r.err, /^error: cannot read nope.edi: not found/);
  for (const argv of [['match'], [], ['nope'], [...matchArgs(), '--format', 'xml'], [...matchArgs(), '--today', '2026-02-30']]) {
    r = await call(argv);
    assert.equal(r.code, 2, argv.join(' '));
    assert.match(r.err, /^error: /);
  }
});

test('a folder argument gives the same result as the file list', async (t) => {
  const d = tmp(t);
  for (const sub of ['asn', 'rcv']) fs.mkdirSync(path.join(d, sub));
  for (const f of pick(/^asn_/)) fs.copyFileSync(f, path.join(d, 'asn', path.basename(f)));
  for (const f of pick(/^rcv_/)) fs.copyFileSync(f, path.join(d, 'rcv', path.basename(f)));
  const base = await call(matchArgs());
  const r = await call(['match', '--asn', path.join(d, 'asn'), '--receipt', path.join(d, 'rcv'),
    '--po', path.join(SAMPLES, 'po.csv'), '--uom', path.join(SAMPLES, 'uom.csv'), '--today', '2026-12-10']);
  assert.deepEqual([r.code, r.out], [base.code, base.out]);
});

test('--out writes findings.csv, findings.json and report.md', async (t) => {
  const d = tmp(t);
  const r = await call(matchArgs('--out', d));
  assert.match(r.out, /Files written:/);
  for (const n of ['findings.csv', 'findings.json', 'report.md']) assert.ok(fs.existsSync(path.join(d, n)), n);
  const doc = JSON.parse(fs.readFileSync(path.join(d, 'findings.json'), 'utf8'));
  assert.deepEqual(Object.keys(doc), ['summary', 'findings']);
  assert.equal(doc.summary.errors + doc.summary.warnings + doc.summary.info, doc.findings.length);
});

test('the sample run finds exactly the planted defects', async () => {
  const r = await call(matchArgs('--format', 'json'));
  const planted = JSON.parse(fs.readFileSync(path.join(SAMPLES, 'planted.json'), 'utf8'));
  const key = (f) => [f.rule, f.severity, f.po, f.item, f.lot].join('|');
  const found = JSON.parse(r.out).findings;
  assert.deepEqual(found.map(key).sort(), planted.findings.map(key).sort());
  for (const po of planted.clean_pos) assert.ok(!found.some((f) => f.po === po), po);
});

test('the demo writes demo_out and exits 1 by design', async (t) => {
  const d = tmp(t);
  const cwd = process.cwd();
  process.chdir(d);
  let r;
  try { r = await call(['demo']); } finally { process.chdir(cwd); }
  assert.equal(r.code, 1);
  assert.match(r.out, /^MAT005 ERROR PO PO-DEMO-3002 DEMO-SKU-C1: received short/);
  assert.ok(fs.existsSync(path.join(d, 'demo_out', 'findings.json')));
});

test('the business logic is in expr/, not in JavaScript', () => {
  const js = ['bin/asnmatch.js', 'lib/engine.js', 'lib/inputs.js', 'lib/x12.js']
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  assert.doesNotMatch(js, /MAT0\d\d/);
  assert.doesNotMatch(js, /registerFunction/);
  const exprs = fs.readdirSync(path.join(ROOT, 'expr')).filter((n) => n.endsWith('.jsonata'));
  const all = exprs.map((n) => fs.readFileSync(path.join(ROOT, 'expr', n), 'utf8')).join('\n');
  for (let i = 1; i <= 13; i++) assert.match(all, new RegExp(`"MAT${String(i).padStart(3, '0')}"`));
});
