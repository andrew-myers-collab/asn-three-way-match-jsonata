'use strict';
// X12 reader tests. The reader only turns text into JSON.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseX12, InputError } = require('../lib/x12');
const { csvRows } = require('../lib/inputs');
const { L, text856, text944 } = require('./helpers');

test('separators come from the ISA segment', () => {
  const text = text944('R1', '20261201', 'PO-1', [L('X', 1)]).replaceAll('*', '|').replaceAll('~', '!');
  const docs = parseX12(text, '944', 't.edi');
  assert.equal(docs[0].id, 'R1');
  assert.equal(docs[0].lines[0].item, 'X');
});

test('856 item levels inherit the last PRF; PO and item are upper-cased', () => {
  const text = text856('S1', '20261201', [['po-1', [L('a', 1), L('b', 2)]], ['PO-2', [L('c', 3)]]]);
  const doc = parseX12(text, '856', 't.edi')[0];
  assert.deepEqual(doc.lines.map((x) => [x.po, x.item]), [['PO-1', 'A'], ['PO-1', 'B'], ['PO-2', 'C']]);
  assert.equal(doc.po, 'PO-1');
  assert.equal(doc.date, '2026-12-01');
});

test('856 lot comes from LIN04 = LT', () => {
  const text = text856('S1', '20261201', [['PO-1', [L('A', 1, 'LOT-9'), L('B', 2)]]]);
  assert.deepEqual(parseX12(text, '856', 't.edi')[0].lines.map((x) => x.lot), ['LOT-9', '']);
});

test('944 lot comes from the N9*LT after a W07, trimmed', () => {
  const text = text944('R1', '20261201', 'PO-1', [L('A', 4, ' LOT-7 '), L('B', 5)]);
  const lines = parseX12(text, '944', 't.edi')[0].lines;
  assert.deepEqual(lines.map((x) => [x.lot, x.qty, x.uom]), [['LOT-7', 4, 'EA'], ['', 5, 'EA']]);
});

test('input errors: no ISA header, bad number, bad date, blank id', () => {
  assert.throws(() => parseX12('ST*856*0001~', '856', 'bad.edi'), /bad.edi: no ISA header/);
  assert.throws(() => parseX12(text944('R1', '20261201', 'P', [L('A', 'abc')]), '944', 't'), InputError);
  assert.throws(() => parseX12(text944('R1', '20261301', 'P', [L('A', 1)]), '944', 't'), /bad date/);
  assert.throws(() => parseX12(text944('R1', '20261201', 'P', [L('A', 'NaN')]), '944', 't'), /bad number/);
  assert.throws(() => parseX12(text856(' ', '20261201', [['P', [L('A', 1)]]]), '856', 't'), /BSN02 shipment id is blank/);
});

test('CSV reader handles quotes and blank lines', () => {
  assert.deepEqual(csvRows('a,b\n"x,1","say ""hi"""\n\n'), [['a', 'b'], ['x,1', 'say "hi"']]);
});
