# ASN three-way match report

- today: 2026-12-10
- tol_pct: 0
- tol_abs: 0
- transit_days: 5
- po_file: po_dec.csv

**1 ERROR, 1 WARN, 0 INFO**

| Rule | Name | Count |
| --- | --- | ---: |
| MAT004 | Shipped vs ordered | 1 |
| MAT005 | Received vs shipped | 1 |

| Rule | Severity | PO | Item | Lot | Ordered | Shipped | Received | Message |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| MAT004 | WARN | PO-DEMO-5001 | DEMO-SKU-K1 |  | 0.5 | 0.3 | 0.3 | short shipment: shipped 0.3 vs ordered 0.5, due 2026-12-05 |
| MAT005 | ERROR | PO-DEMO-5001 | DEMO-SKU-K3 |  | 1.5 | 1.5 | 1.25 | received short: received 1.25 vs shipped 1.5 |
