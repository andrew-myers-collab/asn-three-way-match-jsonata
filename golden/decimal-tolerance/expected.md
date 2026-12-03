# ASN three-way match report

- today: 2026-12-10
- tol_pct: 0.2
- tol_abs: 0
- transit_days: 5
- po_file: po_dec.csv

**0 ERROR, 1 WARN, 0 INFO**

| Rule | Name | Count |
| --- | --- | ---: |
| MAT004 | Shipped vs ordered | 1 |

| Rule | Severity | PO | Item | Lot | Ordered | Shipped | Received | Message |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| MAT004 | WARN | PO-DEMO-5001 | DEMO-SKU-K1 |  | 0.5 | 0.3 | 0.3 | short shipment: shipped 0.3 vs ordered 0.5, due 2026-12-05 |
