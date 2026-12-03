'use strict';
// Load the JSONata expressions in expr/ and run them in order.
// All match logic and all output text come from the expressions.
const fs = require('node:fs');
const path = require('node:path');
const jsonata = require('jsonata'); // npm install jsonata

const EXPR_DIR = path.join(__dirname, '..', 'expr');
const cache = new Map();

function expr(name) {
  if (!cache.has(name)) {
    const text = fs.readFileSync(path.join(EXPR_DIR, `${name}.jsonata`), 'utf8');
    cache.set(name, jsonata(text));
  }
  return cache.get(name);
}

const run = (name, input) => expr(name).evaluate(input);

// input: {orders, asn, rcv, factors, params}. Returns the JSON report.
async function match(input) {
  const keys = (await run('keys', input)) ?? [];
  const ctx = { ...input, keys };
  const findings = [
    ...((await run('item-rules', ctx)) ?? []),
    ...((await run('lot-rules', ctx)) ?? []),
    ...((await run('doc-rules', ctx)) ?? []),
  ];
  return run('report', { findings, params: input.params });
}

// Render the report in one format: text, json, csv or md.
async function render(report, format) {
  if (format === 'json') return `${JSON.stringify(report, null, 2)}\n`;
  const names = await run('rule-names', {});
  return run(`format-${format}`, { report, names });
}

module.exports = { match, render, run };
