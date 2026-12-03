'use strict';
// Rule tests: one or more per rule ID, plus the interactions between rules.
const test = require('node:test');
const assert = require('node:assert/strict');
const { L, PO, asn, rcv, order, run, rules } = require('./helpers');

test('MAT001 shipped but not ordered, with the reason', async () => {
  let f = await run({ orders: [order('B', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5)])] });
  assert.deepEqual(rules(f), ['MAT001 ERROR']);
  assert.match(f[0].message, /item not on PO/);
  f = await run({ orders: [order('A', 5, { po: 'PO-OTHER' })], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5)])] });
  assert.match(f[0].message, /PO not in PO file/);
  assert.deepEqual(await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5)])] }), []);
});

test('MAT002 received but not shipped', async () => {
  const f = await run({ orders: [order('A', 5), order('B', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5), L('B', 5)])] });
  assert.deepEqual(f.map((x) => [x.rule, x.item]), [['MAT002', 'B']]);
});

test('MAT003 fires only when the PO has a 944', async () => {
  const orders = [order('A', 5), order('B', 5)];
  let f = await run({ orders, asns: [asn([L('A', 5), L('B', 5)])], rcvs: [rcv([L('A', 5)])] });
  assert.deepEqual(f.map((x) => [x.rule, x.item]), [['MAT003', 'B']]);
  f = await run({ orders, asns: [asn([L('A', 5), L('B', 5)])] });
  assert.ok(!f.some((x) => x.rule === 'MAT003'));
});

test('MAT004 ERROR when shipped over ordered', async () => {
  const f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.ok(rules(f).includes('MAT004 ERROR'));
  assert.equal(f.find((x) => x.rule === 'MAT004').message, 'over-shipped: shipped 8 vs ordered 5');
});

test('MAT004 WARN when short and the due date is before today', async () => {
  let f = await run({ orders: [order('A', 10, { due: '2026-12-05' })], asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.deepEqual(rules(f), ['MAT004 WARN']);
  f = await run({ orders: [order('A', 10, { due: '2026-12-10' })], asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.deepEqual(f, []);
});

test('MAT004 uses the earliest due date of the PO lines', async () => {
  const orders = [order('A', 5, { due: '2026-12-20' }), order('A', 5, { due: '2026-12-01' })];
  const f = await run({ orders, asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.match(f[0].message, /due 2026-12-01$/);
});

test('MAT005 short and over', async () => {
  let f = await run({ orders: [order('A', 10)], asns: [asn([L('A', 10)])], rcvs: [rcv([L('A', 8)])] });
  assert.deepEqual(rules(f), ['MAT005 ERROR']);
  assert.match(f[0].message, /short/);
  f = await run({ orders: [order('A', 20)], asns: [asn([L('A', 10)])], rcvs: [rcv([L('A', 12)])] });
  assert.match(f[0].message, /^received over/);
});

test('MAT006 unknown UoM factor, and a known factor clears it', async () => {
  const input = { orders: [order('A', 12)], asns: [asn([L('A', 1, '', 'DZ')])], rcvs: [rcv([L('A', 1, '', 'DZ')])] };
  let f = await run(input);
  assert.deepEqual(rules(f), ['MAT006 ERROR']);
  assert.equal(f[0].message, 'no UoM factor for 856 DZ, 944 DZ; rows excluded from quantity rules');
  assert.equal(f[0].shipped, null);
  f = await run({ ...input, factors: [{ item: 'A', uom: 'DZ', factor: 12 }] });
  assert.deepEqual(f, []);
});

test('MAT007 lot received but not shipped', async () => {
  let f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5, 'L1')])], rcvs: [rcv([L('A', 5, 'L2')])] });
  assert.ok(f.some((x) => x.rule === 'MAT007' && x.lot === 'L2' && x.received === '5'));
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5, 'L1')])], rcvs: [rcv([L('A', 5, 'L1')])] });
  assert.deepEqual(f, []);
});

test('MAT008 lot shipped but not received, only when the item is received', async () => {
  const s = [L('A', 3, 'L1'), L('A', 2, 'L2')];
  let f = await run({ orders: [order('A', 5)], asns: [asn(s)], rcvs: [rcv([L('A', 3, 'L1'), L('A', 2)])] });
  assert.deepEqual(f.map((x) => [x.rule, x.lot]), [['MAT008', 'L2']]);
  f = await run({ orders: [order('A', 5), order('B', 1)], asns: [asn([...s, L('B', 1)])], rcvs: [rcv([L('B', 1)])] });
  assert.ok(!f.some((x) => x.rule === 'MAT008'));
});

test('MAT009 lot quantity differs', async () => {
  const s = [L('A', 6, 'L1'), L('A', 4, 'L2')];
  let f = await run({ orders: [order('A', 10)], asns: [asn(s)], rcvs: [rcv([L('A', 4, 'L1'), L('A', 6, 'L2')])] });
  assert.deepEqual(f.map((x) => [x.rule, x.lot]), [['MAT009', 'L1'], ['MAT009', 'L2']]);
  f = await run({ orders: [order('A', 10)], asns: [asn(s)], rcvs: [rcv(s)] });
  assert.deepEqual(f, []);
});

test('MAT010 ERROR past transit time, INFO in transit', async () => {
  let f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)], { date: '20261204' })] });
  assert.deepEqual(rules(f), ['MAT010 ERROR']);
  assert.equal(f[0].item, '');
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)], { date: '20261205' })] });
  assert.deepEqual(rules(f), ['MAT010 INFO']);
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)])], transitDays: 10 });
  assert.deepEqual(rules(f), ['MAT010 INFO']);
});

test('MAT010 uses the latest ship date', async () => {
  const asns = [asn([L('A', 3)], { id: 'S1', date: '20261201' }), asn([L('A', 2)], { id: 'S2', date: '20261208' })];
  assert.deepEqual(rules(await run({ orders: [order('A', 5)], asns })), ['MAT010 INFO']);
});

test('MAT011 duplicate shipment id and duplicate receipt id', async () => {
  let f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 3)]), asn([L('A', 2)])], rcvs: [rcv([L('A', 5)])] });
  assert.deepEqual(rules(f), ['MAT011 ERROR']);
  assert.equal(f[0].message, 'shipment id S1 appears in 2 856 documents: S1.edi, S1.edi');
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 3)]), rcv([L('A', 2)])] });
  assert.deepEqual(rules(f), ['MAT011 ERROR']);
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 3)]), rcv([L('A', 2)], { id: 'R2' })] });
  assert.deepEqual(f, []);
});

test('MAT012 over-received even when the 856 agrees', async () => {
  let f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.ok(rules(f).includes('MAT012 ERROR'));
  f = await run({ orders: [order('A', 8)], asns: [asn([L('A', 8)])], rcvs: [rcv([L('A', 8)])] });
  assert.deepEqual(f, []);
});

test('MAT013 receipt without ship notice', async () => {
  let f = await run({ rcvs: [rcv([L('A', 5)])] });
  assert.ok(rules(f).includes('MAT013 WARN'));
  f = await run({ orders: [order('A', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5)])] });
  assert.ok(!f.some((x) => x.rule === 'MAT013'));
});

test('two 856 files that sum to one 944 are clean', async () => {
  const asns = [asn([L('A', 10)], { id: 'S1' }), asn([L('A', 10), L('B', 5)], { id: 'S2', date: '20261202' })];
  const f = await run({ orders: [order('A', 20), order('B', 5)], asns, rcvs: [rcv([L('A', 20), L('B', 5)])] });
  assert.deepEqual(f, []);
});

test('MAT001 skips MAT004; MAT002 skips MAT005 but not MAT012', async () => {
  let f = await run({ orders: [order('B', 1)], asns: [asn([L('A', 10)])], rcvs: [rcv([L('A', 8), L('B', 1)])] });
  assert.ok(!f.some((x) => x.rule === 'MAT004'));
  assert.ok(f.some((x) => x.rule === 'MAT001'));
  f = await run({ orders: [order('A', 5), order('B', 5)], asns: [asn([L('A', 5)])], rcvs: [rcv([L('A', 5), L('B', 9)])] });
  assert.deepEqual(f.filter((x) => x.item === 'B').map((x) => x.rule), ['MAT002', 'MAT012']);
});

test('findings sort by PO, item, lot, rule', async () => {
  const f = await run({
    orders: [order('A', 5, { po: 'PO-2' }), order('B', 5), order('A', 5)],
    asns: [asn([L('B', 9), L('A', 9)]), asn([L('A', 9)], { id: 'S2', po: 'PO-2' })],
    rcvs: [rcv([L('B', 9), L('A', 9)]), rcv([L('A', 9)], { id: 'R2', po: 'PO-2' })],
  });
  const keys = f.map((x) => [x.po, x.item, x.lot, x.rule].join('|'));
  assert.deepEqual(keys, [...keys].sort());
  assert.deepEqual([f[0].po, f[0].item], [PO, 'A']);
});

test('tolerance: absolute and percent, and exact by default', async () => {
  const base = { orders: [order('A', 10)], asns: [asn([L('A', 12)])], rcvs: [rcv([L('A', 12)])] };
  assert.deepEqual(await run({ ...base, tolAbs: 2 }), []);
  assert.ok((await run({ ...base, tolAbs: 1 })).length > 0);
  const pct = { asns: [asn([L('A', 98)])], rcvs: [rcv([L('A', 100)])] };
  assert.ok(!(await run({ ...pct, tolPct: 0.02 })).some((x) => x.rule === 'MAT005'));
  assert.ok((await run({ ...pct, tolPct: 0.01 })).some((x) => x.rule === 'MAT005'));
  const exact = { orders: [order('A', 10)], asns: [asn([L('A', 10)])], rcvs: [rcv([L('A', 10.0001)])] };
  assert.deepEqual(rules(await run(exact)), ['MAT005 ERROR', 'MAT012 ERROR']);
});

test('decimal sums do not drift (0.1 + 0.2 = 0.3)', async () => {
  const f = await run({ orders: [order('A', 0.3)], asns: [asn([L('A', 0.1, 'X'), L('A', 0.2, 'X')])], rcvs: [rcv([L('A', 0.3, 'X')])] });
  assert.deepEqual(f, []);
});

test('UoM conversion: CS to EA with a factor row', async () => {
  const f = await run({
    orders: [order('A', 60)], asns: [asn([L('A', 5, '', 'CS')])], rcvs: [rcv([L('A', 60)])],
    factors: [{ item: 'A', uom: 'CS', factor: 12 }],
  });
  assert.deepEqual(f, []);
});
