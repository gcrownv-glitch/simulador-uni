#!/usr/bin/env python3
"""
Fetch raw public UNI data snapshots into .cache/ for inspection and normalization.
Sources:
- universetostudy.com: cortes.json, admission-data.js, examenesuni.json, simulacrosuni, ingresantes-uni-2026-2
- GitHub unimauro/uni-admision-stats & Jhairo18/Admision-252-UNI file trees
- Official UNI admission portals (admision.uni.edu.pe, ien.admision.uni.edu.pe, puntajes.admision.uni.edu.pe)
"""

import json
import os
import ssl
import urllib.error
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CACHE_DIR = BASE_DIR / ".cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, text/html, */*",
    "Accept-Language": "es-PE,es;q=0.9,en;q=0.8",
}

TARGETS = {
    "cortes.json": "https://universetostudy.com/cepreuni/calculadorapre/cortes.json",
    "admission-data.js": "https://universetostudy.com/admission-data.js",
    "examenesuni.json": "https://universetostudy.com/examenesuni/examenesuni.json",
    "calculadorapre_calc.js": "https://universetostudy.com/cepreuni/calculadorapre/calc.js",
    "admision.js": "https://universetostudy.com/admision/assets/admision.js",
    "simulacrosuni.html": "https://universetostudy.com/simulacrosuni",
    "ingresantes_2026_2.html": "https://universetostudy.com/ingresantes-uni-2026-2",
    "unimauro_tree.json": "https://api.github.com/repos/unimauro/uni-admision-stats/git/trees/main?recursive=1",
    "jhairo_tree.json": "https://api.github.com/repos/Jhairo18/Admision-252-UNI/git/trees/main?recursive=1",
    "ien_admision_uni.html": "https://ien.admision.uni.edu.pe/",
    "admision_uni.html": "https://admision.uni.edu.pe/",
    "admision_uni_estadisticas.html": "https://admision.uni.edu.pe/estadisticas/index.html",
    "admision_uni_ien_2024_1.html": "https://admision.uni.edu.pe/ingresantes-ien-2024-1/index.html",
    "puntajes_uni.html": "https://puntajes.admision.uni.edu.pe/",
    "unimauro_stats.json": "https://raw.githubusercontent.com/unimauro/uni-admision-stats/main/data/stats.json",
    "sim.js": "https://universetostudy.com/simulacrosuni/sim.js",
    "ien_2027_simulacro.js": "https://universetostudy.com/simulacrosuni/data/ien-2027/simulacro.js",
    "cepreuni_home.html": "https://universetostudy.com/cepreuni/",
    "admision_wp_pages.json": "https://admision.uni.edu.pe/wp-json/wp/v2/pages?search=IEN&per_page=20",
    "admision_wp_posts.json": "https://admision.uni.edu.pe/wp-json/wp/v2/posts?search=IEN&per_page=20",
    "admission_2026_2_entrants.js": "https://universetostudy.com/admission-2026-2-entrants-data.js",
}


def fetch_url(url: str, timeout: int = 25) -> tuple[int, bytes, str]:
    req = urllib.request.Request(url, headers=HEADERS)
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return resp.status, resp.read(), resp.headers.get("Content-Type", "")
    except ssl.SSLError:
        # Some Peruvian university subdomains have incomplete intermediate certs
        unverified_ctx = ssl._create_unverified_context()
        with urllib.request.urlopen(req, timeout=timeout, context=unverified_ctx) as resp:
            return resp.status, resp.read(), resp.headers.get("Content-Type", "")


def main() -> None:
    report = {}
    for filename, url in TARGETS.items():
        out_path = CACHE_DIR / filename
        try:
            status, data, ctype = fetch_url(url)
            out_path.write_bytes(data)
            report[filename] = {
                "ok": True,
                "status": status,
                "bytes": len(data),
                "content_type": ctype,
                "url": url,
            }
            print(f"[OK] {filename}: {status} ({len(data)} bytes)")
        except urllib.error.HTTPError as exc:
            report[filename] = {
                "ok": False,
                "status": exc.code,
                "error": str(exc),
                "url": url,
            }
            print(f"[HTTP {exc.code}] {filename}: {exc}")
        except Exception as exc:
            report[filename] = {
                "ok": False,
                "status": None,
                "error": str(exc),
                "url": url,
            }
            print(f"[ERR] {filename}: {exc}")

    (CACHE_DIR / "_fetch_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
