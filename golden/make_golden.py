"""Make the golden files from the original Python tool (asn-three-way-match).

Usage: python golden/make_golden.py <folder of the original repository>

Each case runs `python -m asnmatch match <args>` in golden/inputs and saves
case.json (arguments and exit code) and the output in all four formats.
"""
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
INPUTS = HERE / "inputs"

ALL_ASN = sorted(p.name for p in INPUTS.glob("asn_0*.edi"))
ALL_RCV = sorted(p.name for p in INPUTS.glob("rcv_0*.edi"))
DEMO = ["--asn", *ALL_ASN, "--receipt", *ALL_RCV, "--po", "po.csv", "--uom", "uom.csv"]
DEC = ["--asn", "asn_dec.edi", "--receipt", "rcv_dec.edi", "--po", "po_dec.csv",
       "--uom", "uom_dec.csv"]

CASES = {
    "demo": DEMO + ["--today", "2026-12-10"],
    "clean": ["--asn", "asn_001.edi", "asn_008a.edi", "asn_008b.edi",
              "--receipt", "rcv_001.edi", "rcv_008.edi", "--po", "po.csv", "--uom", "uom.csv",
              "--today", "2026-12-10"],
    "tolerance": DEMO + ["--today", "2026-12-10", "--tol-pct", "0.2", "--tol-abs", "2",
                         "--transit-days", "10"],
    "early-date": DEMO + ["--today", "2026-12-03"],
    "no-uom-file": ["--asn", "asn_001.edi", "--receipt", "rcv_001.edi", "--po", "po.csv",
                    "--today", "2026-12-10"],
    "decimal": DEC + ["--today", "2026-12-10"],
    "decimal-tolerance": DEC + ["--today", "2026-12-10", "--tol-pct", "0.2"],
}

EXT = {"json": "json", "text": "txt", "csv": "csv", "md": "md"}


def main(original):
    env = dict(os.environ, PYTHONPATH=str(Path(original).resolve()))
    for name, args in CASES.items():
        out = HERE / name
        out.mkdir(exist_ok=True)
        code = None
        for fmt, ext in EXT.items():
            p = subprocess.run([sys.executable, "-m", "asnmatch", "match", *args, "--format", fmt],
                               cwd=INPUTS, env=env, capture_output=True, text=True,
                               encoding="utf-8")
            if p.stderr:
                raise SystemExit(f"{name}: {p.stderr}")
            code = p.returncode
            (out / f"expected.{ext}").write_text(p.stdout, encoding="utf-8", newline="\n")
        case = {"args": args, "exit": code}
        (out / "case.json").write_text(json.dumps(case, indent=2) + "\n", encoding="utf-8")
        print(f"{name}: exit {code}")


if __name__ == "__main__":
    main(sys.argv[1])
