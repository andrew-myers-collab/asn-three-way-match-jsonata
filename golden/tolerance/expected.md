# ASN three-way match report

- today: 2026-12-10
- tol_pct: 0.2
- tol_abs: 2
- transit_days: 10
- po_file: po.csv

**10 ERROR, 1 WARN, 2 INFO**

| Rule | Name | Count |
| --- | --- | ---: |
| MAT001 | Shipped, not ordered | 1 |
| MAT002 | Received, not shipped | 2 |
| MAT003 | Shipped, not received | 1 |
| MAT004 | Shipped vs ordered | 1 |
| MAT006 | Unknown UoM factor | 1 |
| MAT007 | Lot received, not shipped | 1 |
| MAT008 | Lot shipped, not received | 1 |
| MAT010 | No receipt for ship notice | 2 |
| MAT011 | Duplicate document id | 1 |
| MAT012 | Over-received vs PO | 1 |
| MAT013 | Receipt without ship notice | 1 |

| Rule | Severity | PO | Item | Lot | Ordered | Shipped | Received | Message |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| MAT003 | ERROR | PO-DEMO-3002 | DEMO-SKU-C3 |  | 20 | 20 |  | shipped but not received (the PO has a 944 without this item) |
| MAT002 | ERROR | PO-DEMO-3002 | DEMO-SKU-C4 |  | 10 |  | 10 | received but not shipped on any 856 for this PO |
| MAT001 | ERROR | PO-DEMO-3002 | DEMO-SKU-C5 |  |  | 5 | 5 | shipped but not ordered (item not on PO) |
| MAT004 | ERROR | PO-DEMO-3003 | DEMO-SKU-D1 |  | 20 | 30 | 30 | over-shipped: shipped 30 vs ordered 20 |
| MAT012 | ERROR | PO-DEMO-3003 | DEMO-SKU-D1 |  | 20 | 30 | 30 | over-received: received 30 vs ordered 20 |
| MAT007 | ERROR | PO-DEMO-3004 | DEMO-SKU-E1 | LOT-E1B |  |  | 4 | lot received but not on any 856 line |
| MAT008 | ERROR | PO-DEMO-3004 | DEMO-SKU-E2 | LOT-E2B |  | 4 |  | lot shipped but not received |
| MAT006 | ERROR | PO-DEMO-3005 | DEMO-SKU-F1 |  | 12 |  |  | no UoM factor for 856 DZ, 944 DZ; rows excluded from quantity rules |
| MAT010 | INFO | PO-DEMO-3006 |  |  |  |  |  | in transit: shipped 2026-12-01, no 944 yet |
| MAT010 | INFO | PO-DEMO-3007 |  |  |  |  |  | in transit: shipped 2026-12-08, no 944 yet |
| MAT011 | ERROR | PO-DEMO-3099 |  |  |  |  |  | receipt id RCV-DEMO-4099 appears in 2 944 documents: rcv_009.edi, rcv_010.edi |
| MAT013 | WARN | PO-DEMO-3099 |  |  |  |  |  | 944 received for a PO with no 856 |
| MAT002 | ERROR | PO-DEMO-3099 | DEMO-SKU-P1 |  |  |  | 5 | received but not shipped on any 856 for this PO |
