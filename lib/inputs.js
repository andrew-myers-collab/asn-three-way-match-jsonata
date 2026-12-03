'use strict';
// Read the PO file, the UoM factor file and the X12 files into JSON.
const fs = require('node:fs');
const path = require('node:path');
const { InputError, parseX12, toNumber, isIsoDate } = require('./x12');

function readFile(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new InputError(`cannot read ${file}: ${err.message}`);
  }
}

// Split CSV text into rows. Handles quoted fields with commas, quotes and line breaks.
function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === '')); // skip blank lines
}

// Read a CSV file into objects with trimmed keys and values. Check required columns.
function readCsv(file, columns) {
  const rows = csvRows(readFile(file).replace(/^﻿/, ''));
  const names = (rows[0] || []).map((n) => n.trim());
  const missing = columns.filter((c) => !names.includes(c));
  if (missing.length) throw new InputError(`${file}: missing column(s): ${missing.join(', ')}`);
  return rows.slice(1).map((r) => Object.fromEntries(names.map((n, i) => [n, (r[i] ?? '').trim()])));
}

function readPo(file) {
  return readCsv(file, ['po_number', 'line', 'item', 'qty_ordered', 'uom', 'due_date']).map((r) => {
    const uom = r.uom.toUpperCase();
    if (!uom) throw new InputError(`${file}: blank uom for PO ${r.po_number}`);
    if (!isIsoDate(r.due_date)) throw new InputError(`${file}: bad due_date '${r.due_date}'`);
    return {
      po: r.po_number.toUpperCase(),
      item: r.item.toUpperCase(),
      qty: toNumber(r.qty_ordered, `${file} qty_ordered`),
      uom,
      due: r.due_date,
    };
  });
}

// Factor rows: {item, uom, factor}. The base unit EA is always 1 and needs no row.
function readUom(file) {
  return readCsv(file, ['item', 'uom', 'base_per_uom']).map((r) => {
    const factor = toNumber(r.base_per_uom, `${file} base_per_uom`);
    if (factor <= 0) throw new InputError(`${file}: base_per_uom must be above 0 for ${r.item}`);
    return { item: r.item.toUpperCase(), uom: r.uom.toUpperCase(), factor };
  });
}

// A path is a file, or a folder (all *.edi files, sorted by name).
function expand(paths) {
  const files = [];
  for (const p of paths) {
    let st = null;
    try { st = fs.statSync(p); } catch { /* not found */ }
    if (st && st.isDirectory()) {
      const found = fs.readdirSync(p).filter((n) => n.toLowerCase().endsWith('.edi')).sort();
      if (!found.length) throw new InputError(`no .edi files in ${p}`);
      files.push(...found.map((n) => path.join(p, n)));
    } else if (st && st.isFile()) {
      files.push(p);
    } else {
      throw new InputError(`cannot read ${p}: not found`);
    }
  }
  return files;
}

function readDocs(paths, kind) {
  return expand(paths).flatMap((f) => parseX12(readFile(f), kind, path.basename(f)));
}

module.exports = { readPo, readUom, readDocs, csvRows };
