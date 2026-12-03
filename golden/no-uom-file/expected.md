# ASN three-way match report

- today: 2026-12-10
- tol_pct: 0
- tol_abs: 0
- transit_days: 5
- po_file: po.csv

**1 ERROR, 0 WARN, 0 INFO**

| Rule | Name | Count |
| --- | --- | ---: |
| MAT006 | Unknown UoM factor | 1 |

| Rule | Severity | PO | Item | Lot | Ordered | Shipped | Received | Message |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| MAT006 | ERROR | PO-DEMO-3001 | DEMO-SKU-B |  | 60 |  |  | no UoM factor for 856 CS, 944 CS; rows excluded from quantity rules |
