#!/usr/bin/env python3
"""Fetch official UNI open-data microdata CSVs cited by unimauro/uni-admision-stats."""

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
    "Accept": "text/csv,text/plain,text/html,*/*;q=0.8",
    "Accept-Language": "es-PE,es;q=0.9,en;q=0.8",
}

URLS = {
    "uni_2025_2_2026_1.csv": "https://www.datosabiertos.gob.pe/sites/default/files/Datos_abiertos_admision_2025_2_2026_1.csv",
    "uni_2024_2_2025_1.csv": "https://www.datosabiertos.gob.pe/sites/default/files/Datos_abiertos_admision_2024_2_2025_1_0.csv",
    "uni_2021_1_2024_1.csv": "https://www.datosabiertos.gob.pe/sites/default/files/Datos_abiertos_admision_2021_1_2024_1.csv",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=60, context=ctx) as resp:
            return resp.read()
    except ssl.SSLError:
        with urllib.request.urlopen(req, timeout=60, context=ssl._create_unverified_context()) as resp:
            return resp.read()


def main() -> None:
    for name, url in URLS.items():
        out = CACHE_DIR / name
        if out.exists() and out.stat().st_size > 10000:
            print(f"[SKIP] {name}: already cached ({out.stat().st_size} bytes)")
            continue
        try:
            data = fetch(url)
            out.write_bytes(data)
            print(f"[OK] {name}: {len(data)} bytes")
        except Exception as exc:
            print(f"[ERR] {name}: {exc}")


if __name__ == "__main__":
    main()
