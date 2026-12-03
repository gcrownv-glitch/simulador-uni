#!/usr/bin/env python3
"""
Fetch syllabus, historical topic frequencies, CEPRE-UNI longitudinal topic matrices,
and full-text 2026-2027 UNI/IEN question banks into .cache/.
"""

import ssl
import urllib.request
from pathlib import Path

CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/javascript, */*",
}

TARGETS = {
    "temario.json": "https://universetostudy.com/temariouni/temario.json",
    "admission-frequency-data.js": "https://universetostudy.com/admission-frequency-data.js",
    "cepre_segundo_parcial.json": "https://universetostudy.com/cepreuni/fijas/segundo-parcial.json",
    "cepre_archivo.json": "https://universetostudy.com/cepreuni/fijas/archivo.json",
    "uni_2026_2_aptitud.js": "https://universetostudy.com/simulacrosuni/data/uni-2026-2/aptitud-humanidades.js",
    "uni_2026_2_mat.js": "https://universetostudy.com/simulacrosuni/data/uni-2026-2/matematica.js",
    "uni_2026_2_fq.js": "https://universetostudy.com/simulacrosuni/data/uni-2026-2/fisica-quimica.js",
    "cepre_2026_2_sim.js": "https://universetostudy.com/simulacrosuni/data/cepreuni-2026-2/simulacro.js",
    "uni_2026_2_s1.js": "https://universetostudy.com/simulacrosuni/data/uni-2026-2-s1/simulacro.js",
    "uni_2026_2_s2.js": "https://universetostudy.com/simulacrosuni/data/uni-2026-2-s2/simulacro.js",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
        return resp.read()


def main() -> None:
    for fname, url in TARGETS.items():
        out = CACHE_DIR / fname
        try:
            data = fetch(url)
            out.write_bytes(data)
            print(f"[OK] {fname}: {len(data)} bytes")
        except Exception as exc:
            print(f"[ERR] {fname}: {exc}")


if __name__ == "__main__":
    main()
