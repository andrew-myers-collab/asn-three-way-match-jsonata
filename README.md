# asn-three-way-match-jsonata

[![ci](https://github.com/andrew-myers-collab/asn-three-way-match-jsonata/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-myers-collab/asn-three-way-match-jsonata/actions/workflows/ci.yml)

A supplier ship notice (X12 856), the receipt posted by the warehouse (X12 944), and the purchase order (PO) should agree on item, quantity, and lot. This tool matches the three by PO number and reports each difference with a rule ID (`MAT001` to `MAT013`). It also finds shipments that were announced but not received after the expected transit time. It is a port of the Python tool `asn-three-way-match`. The match rules and all report text are JSONata expressions. A small Node.js runner reads the files and calls the expressions.

## Quick start

Node.js 20 or later.

```
npm ci
npm run demo
```

The demo matches the synthetic files in `samples/` with `--today 2026-12-10`, prints the findings, and writes `findings.csv`, `findings.json` and `report.md` to `demo_out/`. It exits with code 1 by design, because the sample data contains planted defects.

Match your own files:

```
node bin/asnmatch.js match --asn samples/asn_001.edi samples/asn_002.edi --receipt samples/rcv_001.edi --po samples/po.csv --uom samples/uom.csv
node bin/asnmatch.js match --asn asn_folder --receipt rcv_folder --po po.csv --uom uom.csv --format csv
node --test
```

`match` options: `--tol-pct` (default 0), `--tol-abs` (default 0), `--transit-days` (default 5), `--today YYYY-MM-DD`, `--format text|json|csv|md`, `--out DIR`. A PATH is a file, or a folder (all `*.edi` files, sorted by name).

Exit codes: 0 = no ERROR finding. 1 = at least one ERROR. 2 = usage error, unreadable file, an X12 file with no ISA header, a missing CSV column, or a bad number or date. Errors go to stderr as `error: <text>`.

## Sample output

Real output of `npm run demo`:

```
MAT005 ERROR PO PO-DEMO-3002 DEMO-SKU-C1: received short: received 90 vs shipped 100
MAT005 ERROR PO PO-DEMO-3002 DEMO-SKU-C2: received over: received 60 vs shipped 50
MAT003 ERROR PO PO-DEMO-3002 DEMO-SKU-C3: shipped but not received (the PO has a 944 without this item)
MAT002 ERROR PO PO-DEMO-3002 DEMO-SKU-C4: received but not shipped on any 856 for this PO
MAT001 ERROR PO PO-DEMO-3002 DEMO-SKU-C5: shipped but not ordered (item not on PO)
MAT004 ERROR PO PO-DEMO-3003 DEMO-SKU-D1: over-shipped: shipped 30 vs ordered 20
MAT012 ERROR PO PO-DEMO-3003 DEMO-SKU-D1: over-received: received 30 vs ordered 20
MAT004 WARN PO PO-DEMO-3003 DEMO-SKU-D2: short shipment: shipped 40 vs ordered 50, due 2026-12-05
MAT007 ERROR PO PO-DEMO-3004 DEMO-SKU-E1 lot LOT-E1B: lot received but not on any 856 line
MAT008 ERROR PO PO-DEMO-3004 DEMO-SKU-E2 lot LOT-E2B: lot shipped but not received
MAT009 ERROR PO PO-DEMO-3004 DEMO-SKU-E3 lot LOT-E3A: lot quantity differs: shipped 6 vs received 4
MAT009 ERROR PO PO-DEMO-3004 DEMO-SKU-E3 lot LOT-E3B: lot quantity differs: shipped 4 vs received 6
MAT006 ERROR PO PO-DEMO-3005 DEMO-SKU-F1: no UoM factor for 856 DZ, 944 DZ; rows excluded from quantity rules
MAT010 ERROR PO PO-DEMO-3006: no 944 posted; shipped 2026-12-01, more than 5 transit days before 2026-12-10
MAT010 INFO PO PO-DEMO-3007: in transit: shipped 2026-12-08, no 944 yet
MAT011 ERROR PO PO-DEMO-3099: receipt id RCV-DEMO-4099 appears in 2 944 documents: rcv_009.edi, rcv_010.edi
MAT013 WARN PO PO-DEMO-3099: 944 received for a PO with no 856
MAT002 ERROR PO PO-DEMO-3099 DEMO-SKU-P1: received but not shipped on any 856 for this PO

Rule    Name                          Count
MAT001  Shipped, not ordered          1
MAT002  Received, not shipped         2
MAT003  Shipped, not received         1
MAT004  Shipped vs ordered            2
MAT005  Received vs shipped           2
MAT006  Unknown UoM factor            1
MAT007  Lot received, not shipped     1
MAT008  Lot shipped, not received     1
MAT009  Lot quantity differs          2
MAT010  No receipt for ship notice    2
MAT011  Duplicate document id         1
MAT012  Over-received vs PO           1
MAT013  Receipt without ship notice   1

15 ERROR, 2 WARN, 1 INFO

Files written:
  demo_out\findings.csv
  demo_out\findings.json
  demo_out\report.md
```

`PO-DEMO-3001` (includes a `CS` to `EA` conversion) and `PO-DEMO-3008` (two 856 files, one 944) produce no finding. On Linux the file paths use `/`.

## File layouts

The same synthetic 4010-style layouts as the original. The tool does not validate X12 envelopes (ISA/GS/ST/SE/GE/IEA) and does not follow any trading partner guide. The element separator is ISA character 4. The segment terminator is ISA character 106.

- **856 ship notice**: `BSN02` shipment id, `BSN03` ship date `CCYYMMDD`, `PRF01` PO number (each item level uses the last PRF), `LIN03` item when `LIN02 = VN`, optional `LIN04 = LT` with `LIN05` lot, `SN102` quantity, `SN103` UoM.
- **944 receipt advice**: `W1702` receipt date, `W1703` receipt id, `W1704` PO number, `W07` lines (`W0701` quantity, `W0702` UoM, `W0704 = VN` with `W0705` item), optional `N9*LT*<lot>` after a `W07`.
- **po.csv**: `po_number, line, item, qty_ordered, uom, due_date`.
- **uom.csv** (optional): `item, uom, base_per_uom`. The base unit `EA` has factor 1. A non-EA UoM without a factor row is never guessed: `MAT006` fires and the key is left out of the quantity rules.

## Rules

Tolerance: a difference `d = abs(a - b)` is within tolerance when `d <= tol-abs` or `d <= tol-pct * max(a, b)`. Both default to 0.

| Rule | Severity | Fires when |
| --- | --- | --- |
| MAT001 | ERROR | `(po, item)` is shipped but not ordered, or the PO is not in `po.csv` |
| MAT002 | ERROR | `(po, item)` is received but not shipped on any 856 for that PO |
| MAT003 | ERROR | shipped, at least one 944 exists for the PO, but the item is not received |
| MAT004 | ERROR / WARN | ERROR: shipped > ordered beyond tolerance. WARN: shipped < ordered beyond tolerance and the PO due date is before today |
| MAT005 | ERROR | received differs from shipped beyond tolerance (`short` or `over`) |
| MAT006 | ERROR | unknown UoM factor for a non-EA row (PO, 856 or 944) |
| MAT007 | ERROR | a received lot is not on any 856 line for that `(po, item)` |
| MAT008 | ERROR | a shipped lot is not received, when the item is received |
| MAT009 | ERROR | lot quantity differs between 856 and 944 beyond tolerance, when the lot is in both |
| MAT010 | ERROR / INFO | an 856 PO has no 944. ERROR when `today > ship date + transit-days`, else INFO. Uses the latest ship date |
| MAT011 | ERROR | the same shipment id is in more than one 856, or the same receipt id in more than one 944 |
| MAT012 | ERROR | cumulative received > ordered beyond tolerance, even when it matches the 856 |
| MAT013 | WARN | a 944 PO number has no 856 at all |

Findings sort by PO, item, lot, rule. `findings.csv` columns: `rule, severity, po, item, lot, ordered, shipped, received, message`. Quantities are in base units and blank when they do not apply.

## Design notes

- `expr/` holds the logic, one JSONata file per step:
  - `keys.jsonata` builds one record per `(po, item)` with the PO, 856 and 944 totals, lots and lot sums.
  - `item-rules.jsonata` (MAT001 to MAT006, MAT012), `lot-rules.jsonata` (MAT007 to MAT009), `doc-rules.jsonata` (MAT010, MAT011, MAT013).
  - `report.jsonata` sorts and counts the findings and gives the JSON report.
  - `format-text.jsonata`, `format-csv.jsonata`, `format-md.jsonata` and `rule-names.jsonata` give the other outputs.
- JavaScript only reads files, turns X12 and CSV text into JSON (`lib/x12.js`, `lib/inputs.js`), calls the expressions in order (`lib/engine.js`), prints, and sets the exit code (`bin/asnmatch.js`). A test checks that no rule ID is in the JavaScript.
- Custom functions: none. All 3 allowed slots are unused. Date math uses the built-in `$toMillis`.
- One dependency: `jsonata` 2.3.1, exact version, with `package-lock.json`.
- Golden files: `golden/make_golden.py <original folder>` runs the original on `golden/inputs/` and saves `case.json` plus the expected JSON, text, CSV and Markdown for 7 cases (demo, clean, tolerance, early date, no UoM file, decimal, decimal with tolerance). `tests/golden.test.js` checks that the port gives the same exit code, the same JSON (quantities equal after rounding to 10 decimal places) and byte-equal text, CSV and Markdown.

## Differences from the original

- No `generate-sample` command. The sample files are committed in `samples/` (the same files that the original generates). The demo reads `samples/` and does not write `demo_out/data`.
- Quantities are JavaScript numbers, not `decimal.Decimal`. Sums, products and tolerance comparisons are rounded to 10 decimal places, so `0.1 + 0.2` equals `0.3`. Very large or very precise quantities can differ from the original.
- Numbers in messages are always printed in short form. The original prints the Decimal text, so a computed `30.0` in the original is `30` here. The JSON, CSV and Markdown quantity columns are the same in both.
- The report echoes `--tol-pct` and `--tol-abs` as the trimmed option text. The original echoes the Decimal text, which can differ (for example `1e-2` becomes `0.01` there).
- `due_date` and `--today` accept `YYYY-MM-DD` only. Quantities accept plain decimal or exponent numbers only (no `_` separators).
- The command line parser does not accept shortened option names, and its usage error texts are close to, but not the same as, Python `argparse`.
- No HTML or other outputs were in the original, so nothing else is left out.

## Limits

- No price, cost, freight or invoice matching. No EDI acknowledgments. No currency handling.
- No fuzzy item matching. Items match by exact trimmed, upper-cased text.
- Only the layouts above. Other X12 versions and other segments are ignored. No envelope validation.
- Read-only. The tool writes only to the `--out` folder.

All data in this repository is synthetic. Names, part numbers and PO numbers are fake.

## License

MIT. See [LICENSE](LICENSE).
