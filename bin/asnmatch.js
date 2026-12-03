#!/usr/bin/env node
'use strict';
// Command line: match, demo. Exit 0 = no ERROR, 1 = at least one ERROR, 2 = bad input or usage.
const fs = require('node:fs');
const path = require('node:path');
const { InputError, toNumber, isIsoDate } = require('../lib/x12');
const { readPo, readUom, readDocs } = require('../lib/inputs');
const { match, render } = require('../lib/engine');

const ROOT = path.join(__dirname, '..');
const FORMATS = ['text', 'json', 'csv', 'md'];
const USAGE = `usage: asnmatch match --asn PATH [PATH ...] --receipt PATH [PATH ...] --po FILE
                      [--uom FILE] [--tol-pct N] [--tol-abs N] [--transit-days N]
                      [--today YYYY-MM-DD] [--format text|json|csv|md] [--out DIR]
       asnmatch demo`;

class UsageError extends Error {}

// Parse "match" options. --asn and --receipt take one or more values.
function parseMatchArgs(argv) {
  const multi = new Set(['asn', 'receipt']);
  const single = new Set(['po', 'uom', 'tol-pct', 'tol-abs', 'transit-days', 'today', 'format', 'out']);
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (!a.startsWith('--')) throw new UsageError(`unrecognized arguments: ${a}`);
    let inline = null;
    if (a.includes('=')) [a, inline] = [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)];
    const name = a.slice(2);
    if (multi.has(name)) {
      const vals = inline !== null ? [inline] : [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) vals.push(argv[++i]);
      if (!vals.length) throw new UsageError(`argument --${name}: expected at least one argument`);
      o[name] = vals;
    } else if (single.has(name)) {
      const v = inline !== null ? inline : argv[++i];
      if (v === undefined || (inline === null && v.startsWith('--'))) throw new UsageError(`argument --${name}: expected one argument`);
      o[name] = v;
    } else {
      throw new UsageError(`unrecognized arguments: ${argv[i]}`);
    }
  }
  const missing = ['asn', 'receipt', 'po'].filter((k) => !(k in o));
  if (missing.length) throw new UsageError(`the following arguments are required: ${missing.map((k) => `--${k}`).join(', ')}`);
  const num = (k) => {
    const t = (o[k] ?? '0').trim();
    try { return { value: toNumber(t, 'option'), text: t }; } catch (e) {
      throw new UsageError(`argument --${k}: ${e.message}`);
    }
  };
  const tolPct = num('tol-pct');
  const tolAbs = num('tol-abs');
  const td = (o['transit-days'] ?? '5').trim();
  if (!/^[+-]?\d+$/.test(td)) throw new UsageError(`argument --transit-days: invalid int value: '${o['transit-days']}'`);
  if (o.today !== undefined && !isIsoDate(o.today)) {
    throw new UsageError(`argument --today: bad date '${o.today}' (expected YYYY-MM-DD)`);
  }
  const format = o.format ?? 'text';
  if (!FORMATS.includes(format)) throw new UsageError(`argument --format: invalid choice: '${format}'`);
  return {
    asn: o.asn, receipt: o.receipt, po: o.po, uom: o.uom, today: o.today, format, out: o.out,
    tolPct, tolAbs, transitDays: Number(td),
  };
}

function localToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Read the inputs, run the expressions, print and write the outputs. Returns the exit code.
async function runMatch(opts, print = (s) => process.stdout.write(s)) {
  const today = opts.today ?? localToday();
  const input = {
    orders: readPo(opts.po),
    asn: readDocs(opts.asn, '856'),
    rcv: readDocs(opts.receipt, '944'),
    factors: opts.uom ? readUom(opts.uom) : [],
    params: {
      today,
      tolPct: opts.tolPct.value, tolPctText: opts.tolPct.text,
      tolAbs: opts.tolAbs.value, tolAbsText: opts.tolAbs.text,
      transitDays: opts.transitDays,
      poFile: opts.po,
    },
  };
  const report = await match(input);
  const out = {};
  for (const f of FORMATS) out[f] = await render(report, f);
  print(opts.format === 'text' ? `${out.text}\n` : out[opts.format]);
  if (opts.out) {
    fs.mkdirSync(opts.out, { recursive: true });
    const names = { csv: 'findings.csv', json: 'findings.json', md: 'report.md' };
    const written = Object.entries(names).map(([k, n]) => {
      const p = path.join(opts.out, n);
      fs.writeFileSync(p, out[k], 'utf8');
      return p;
    });
    if (opts.format === 'text') print(`\nFiles written:\n${written.map((w) => `  ${w}\n`).join('')}`);
  }
  return report.summary.errors > 0 ? 1 : 0;
}

// Match the committed sample files with a fixed date and write demo_out/.
function demo(print) {
  const s = path.relative(process.cwd(), path.join(ROOT, 'samples')) || '.';
  const files = fs.readdirSync(s).sort();
  const pick = (re) => files.filter((n) => re.test(n)).map((n) => path.join(s, n));
  return runMatch({
    asn: pick(/^asn_.*\.edi$/), receipt: pick(/^rcv_.*\.edi$/),
    po: path.join(s, 'po.csv'), uom: path.join(s, 'uom.csv'),
    tolPct: { value: 0, text: '0' }, tolAbs: { value: 0, text: '0' }, transitDays: 5,
    today: '2026-12-10', format: 'text', out: 'demo_out',
  }, print);
}

async function main(argv, print = (s) => process.stdout.write(s), printErr = (s) => process.stderr.write(s)) {
  try {
    const [cmd, ...rest] = argv;
    if (cmd === 'match') return await runMatch(parseMatchArgs(rest), print);
    if (cmd === 'demo' && rest.length === 0) return await demo(print);
    if (cmd === '-h' || cmd === '--help') { print(`${USAGE}\n`); return 0; }
    throw new UsageError(cmd ? `invalid command: '${cmd}'` : 'the following arguments are required: command');
  } catch (err) {
    if (err instanceof UsageError) { printErr(`error: ${err.message}\n`); return 2; }
    // Bad input, or a file system error such as EACCES on --out.
    if (err instanceof InputError || /^E[A-Z]+$/.test(err.code ?? '')) { printErr(`error: ${err.message}\n`); return 2; }
    throw err;
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}

module.exports = { main, parseMatchArgs };
