'use strict';
// Test helpers: build synthetic X12 text in memory and run the expressions.
const { parseX12 } = require('../lib/x12');
const { match } = require('../lib/engine');

const ISA = 'ISA*00*          *00*          *ZZ*DEMOSENDER     *ZZ*DEMORECEIVER   '
  + '*261201*0900*U*00401*000000001*0*T*>~';

function wrap(code, segs) {
  const body = [`ST*${code}*0001`, ...segs];
  body.push(`SE*${body.length + 1}*0001`);
  return [ISA, 'GS*XX*DEMOSENDER*DEMORECEIVER*20261201*0900*1*X*004010',
    ...body.map((s) => `${s}~`), 'GE*1*1~', 'IEA*1*000000001~'].join('\n') + '\n';
}

// lines: [item, qty, lot?, uom?]
const L = (item, qty, lot = '', uom = 'EA') => ({ item, qty, lot, uom });

// pos: [[po, [L(...)]]]
function text856(id, date, pos) {
  const segs = [`BSN*00*${id}*${date}*0900`, 'HL*1**S'];
  let n = 1;
  for (const [po, lines] of pos) {
    segs.push(`HL*${++n}*1*O`, `PRF*${po}`);
    for (const l of lines) {
      segs.push(`HL*${++n}*${n - 1}*I`, `LIN**VN*${l.item}${l.lot ? `*LT*${l.lot}` : ''}`, `SN1**${l.qty}*${l.uom}`);
    }
  }
  return wrap('856', segs);
}

function text944(id, date, po, lines) {
  const segs = [`W17*F*${date}*${id}*${po}`];
  for (const l of lines) {
    segs.push(`W07*${l.qty}*${l.uom}**VN*${l.item}`);
    if (l.lot) segs.push(`N9*LT*${l.lot}`);
  }
  return wrap('944', segs);
}

const PO = 'PO-1';
const asn = (lines, { id = 'S1', date = '20261201', po = PO } = {}) =>
  parseX12(text856(id, date, [[po, lines]]), '856', `${id}.edi`);
const rcv = (lines, { id = 'R1', date = '20261203', po = PO } = {}) =>
  parseX12(text944(id, date, po, lines), '944', `${id}.edi`);
const order = (item, qty, { po = PO, uom = 'EA', due = '2026-12-20' } = {}) => ({ po, item, qty, uom, due });

// Run all rules. asns and rcvs are lists of parsed document lists.
async function run({ orders = [], asns = [], rcvs = [], factors = [], today = '2026-12-10',
  tolPct = 0, tolAbs = 0, transitDays = 5 } = {}) {
  const report = await match({
    orders, asn: asns.flat(), rcv: rcvs.flat(), factors,
    params: { today, tolPct, tolPctText: String(tolPct), tolAbs, tolAbsText: String(tolAbs), transitDays, poFile: 'po.csv' },
  });
  return report.findings;
}

const rules = (fs) => fs.map((f) => `${f.rule} ${f.severity}`);

module.exports = { L, PO, asn, rcv, order, run, rules, text856, text944 };
