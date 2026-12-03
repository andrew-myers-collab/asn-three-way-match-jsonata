'use strict';
// Read the synthetic 4010-style 856 and 944 layouts into plain JSON documents.
// This file only turns X12 text into JSON. It does not validate envelopes.

class InputError extends Error {}

// Python-style repr of a short text, for error messages.
const repr = (t) => `'${String(t)}'`;

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

// Parse a quantity. Reject blank, NaN and infinity.
function toNumber(text, what) {
  const t = String(text ?? '').trim();
  if (!NUMBER.test(t)) throw new InputError(`bad number in ${what}: ${repr(text)}`);
  return Number(t);
}

// CCYYMMDD to YYYY-MM-DD. Reject impossible dates.
function parseYmd(text, what) {
  const t = String(text ?? '').trim();
  const bad = () => new InputError(`bad date in ${what}: ${repr(t)} (expected CCYYMMDD)`);
  if (!/^\d{8}$/.test(t)) throw bad();
  const iso = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}`;
  if (!isIsoDate(iso)) throw bad();
  return iso;
}

// True for a real calendar date in YYYY-MM-DD form.
function isIsoDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 1 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function segments(text, name) {
  const t = text.replace(/^[﻿ \t\r\n]+/, '');
  if (!t.startsWith('ISA') || t.length < 106) throw new InputError(`${name}: no ISA header`);
  const sep = t[3]; // element separator
  const term = t[105]; // segment terminator
  return t.split(term).map((s) => s.trim()).filter(Boolean).map((s) => s.split(sep));
}

const get = (el, i) => (i < el.length ? el[i] : '');
const key = (t) => t.trim().toUpperCase();

function parse856(segs, name) {
  const docs = [];
  let doc = null;
  let po = null;
  let item = null;
  let lot = '';
  for (const el of segs) {
    const tag = el[0];
    if (tag === 'BSN') {
      const id = get(el, 2).trim();
      if (!id) throw new InputError(`${name}: BSN02 shipment id is blank`);
      doc = { kind: '856', id, date: parseYmd(get(el, 3), `${name} BSN03`), file: name, po: '', lines: [] };
      docs.push(doc);
      po = null; item = null; lot = '';
    } else if (tag === 'PRF') {
      po = key(get(el, 1));
      if (doc && !doc.po) doc.po = po; // the first PO seen
    } else if (tag === 'LIN') {
      item = key(get(el, 2)) === 'VN' ? key(get(el, 3)) : null;
      lot = key(get(el, 4)) === 'LT' ? get(el, 5).trim() : '';
    } else if (tag === 'SN1') {
      if (!doc || !po || !item) throw new InputError(`${name}: SN1 without BSN, PRF or LIN item`);
      const qty = toNumber(get(el, 2), `${name} SN102`);
      doc.lines.push({ po, item, lot, qty, uom: key(get(el, 3)) });
      item = null; lot = '';
    }
  }
  return docs;
}

function parse944(segs, name) {
  const docs = [];
  let doc = null;
  let last = null;
  for (const el of segs) {
    const tag = el[0];
    if (tag === 'W17') {
      const id = get(el, 3).trim();
      if (!id) throw new InputError(`${name}: W1703 receipt id is blank`);
      doc = { kind: '944', id, date: parseYmd(get(el, 2), `${name} W1702`), file: name, po: key(get(el, 4)), lines: [] };
      docs.push(doc);
      last = null;
    } else if (tag === 'W07') {
      if (!doc || key(get(el, 4)) !== 'VN') throw new InputError(`${name}: W07 without W17 or without VN item`);
      const qty = toNumber(get(el, 1), `${name} W0701`);
      last = { po: doc.po, item: key(get(el, 5)), lot: '', qty, uom: key(get(el, 2)) };
      doc.lines.push(last);
    } else if (tag === 'N9') {
      if (last && key(get(el, 1)) === 'LT') last.lot = get(el, 2).trim();
      last = null;
    } else {
      last = null;
    }
  }
  return docs;
}

// Return the documents found in one file's text. kind is "856" or "944".
function parseX12(text, kind, name = '<text>') {
  const segs = segments(text, name);
  if (kind === '856') return parse856(segs, name);
  if (kind === '944') return parse944(segs, name);
  throw new Error(`unknown kind ${kind}`);
}

module.exports = { InputError, parseX12, toNumber, isIsoDate };
