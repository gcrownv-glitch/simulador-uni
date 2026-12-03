#!/usr/bin/env python3
"""
Normalize verified cached UNI datasets into clean JSON files under data/
and generate docs/IEN_UNI_GUIA.md.

Inputs in .cache/:
- cortes.json (universetostudy.com CEPRE-UNI cutoffs & 34 careers)
- admission-data.js (universetostudy.com Admisión Ordinario 2022-2..2026-2)
- examenesuni.json (universetostudy.com archive of UNI/IEN exams)
- ien_admision_uni.html (ien.admision.uni.edu.pe vacantesData for IEN 2027-1)
- unimauro_stats.json (unimauro/uni-admision-stats: Simulacro IEN 2027-1 stats & histogram)
- uni_2021_1_2024_1.csv & uni_2024_2_2025_1.csv (datosabiertos.gob.pe official UNI microdata)
"""

import csv
import json
import math
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CACHE_DIR = BASE_DIR / ".cache"
DATA_DIR = BASE_DIR / "data"
DOCS_DIR = BASE_DIR / "docs"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DOCS_DIR.mkdir(parents=True, exist_ok=True)

FACULTY_NAMES = {
    "FAUA": "Facultad de Arquitectura, Urbanismo y Artes",
    "FIC": "Facultad de Ingeniería Civil",
    "FIM": "Facultad de Ingeniería Mecánica",
    "FC": "Facultad de Ciencias",
    "FIEE": "Facultad de Ingeniería Eléctrica y Electrónica",
    "FIIS": "Facultad de Ingeniería Industrial y de Sistemas",
    "FIGMM": "Facultad de Ingeniería Geológica, Minera y Metalúrgica",
    "FIA": "Facultad de Ingeniería Ambiental",
    "FIEECS": "Facultad de Ingeniería Económica, Estadística y Ciencias Sociales",
    "FIQT": "Facultad de Ingeniería Química y Textil",
    "FIP": "Facultad de Ingeniería de Petróleo, Gas Natural y Petroquímica",
}


def fold(text: str) -> str:
    nfkd = unicodedata.normalize("NFD", str(text or ""))
    clean = "".join(ch for ch in nfkd if unicodedata.category(ch) != "Mn")
    clean = re.sub(r"[-–—/]+", " ", clean.upper())
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def build_careers(cortes: dict) -> tuple[list[dict], dict[str, dict]]:
    careers = []
    by_folded = {}
    for code, name, faculty in cortes["careers"]:
        item = {
            "code": code,
            "name": name,
            "faculty": faculty,
            "facultyName": FACULTY_NAMES.get(faculty, faculty),
            "isVocational": code in ("A1", "A2"),
        }
        careers.append(item)
        by_folded[fold(name)] = item
    return careers, by_folded


def map_career_code(raw_name: str, by_folded: dict[str, dict]) -> str | None:
    f = fold(raw_name)
    if f in by_folded:
        return by_folded[f]["code"]
    aliases = {
        "ARQUITECTURA URBANISMO Y ARTES": "A1",
        "ARQUITECTURA, URBANISMO Y ARTES": "A1",
        "INGENIERIA MECANICA ELECTRICA": "M4",
        "INGENIERIA DE TELECOMUNICACION": "L3",
        "INGENIERIA PETROQUIMICA": "P2",
        "INGENIERIA DE PETROLEO": "P3",
    }
    if f in aliases:
        return aliases[f]
    for k, item in by_folded.items():
        if k in f or f in k:
            return item["code"]
    return None


def build_cepre_cutoffs(cortes: dict) -> dict:
    return {
        "scale": 20,
        "source": "https://universetostudy.com/cepreuni/calculadorapre/cortes.json",
        "sedes": list(cortes["cuts"].keys()),
        "cyclesBySede": {sede: list(cycles.keys()) for sede, cycles in cortes["cuts"].items()},
        "cuts": cortes["cuts"],
    }


def build_ordinario_cutoffs(by_folded: dict[str, dict]) -> dict:
    adm_js = (CACHE_DIR / "admission-data.js").read_text(encoding="utf-8")
    m = re.search(r"window\.UNIVERSE_ADMISSION_DATA\s*=\s*(\{.*\})\s*;?\s*$", adm_js, re.S)
    if not m:
        raise ValueError("Could not parse UNIVERSE_ADMISSION_DATA from admission-data.js")
    raw = json.loads(m.group(1))

    cycles = raw["CYCLES"]
    max_score = raw.get("MAX_SCORE", 1800)
    data_by_cycle = {}
    for cy in cycles:
        cy_raw = raw["DATA"].get(cy, {})
        mapped = {}
        for cname, stats in cy_raw.items():
            code = map_career_code(cname, by_folded)
            if not code:
                continue
            mapped[code] = {
                "minRaw": stats["minRaw"],
                "maxRaw": stats["maxRaw"],
                "min20": stats["min20"],
                "max20": stats["max20"],
                "applicants": stats.get("applicants"),
                "capacity": stats.get("capacity"),
            }
        data_by_cycle[cy] = mapped

    return {
        "maxScore": max_score,
        "examMax": 600,
        "vigesimalDivisor": 90,
        "cycles": cycles,
        "totals": raw.get("TOTALS", {}),
        "data": data_by_cycle,
        "sources": {
            "primary": "https://universetostudy.com/admision",
            "officialUrls": raw.get("SOURCE_URLS", {}),
        },
    }


def extract_vacantes_ien() -> dict:
    html = (CACHE_DIR / "ien_admision_uni.html").read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"const\s+vacantesData\s*=\s*(\{.*?\});", html, re.S)
    if not m:
        return {"lm": [], "or": [], "beca": []}
    block = m.group(1)
    # Convert JS object literal to valid JSON
    block = re.sub(r"(\{|,|\s)(lm|or|beca|especialidad|vacantes)\s*:", r'\1"\2":', block)
    block = block.replace("'", '"')
    return json.loads(block)


def build_ien_cutoffs(careers: list[dict], by_folded: dict[str, dict]) -> dict:
    # 1. Official IEN 2027-1 vacancies
    vac_raw = extract_vacantes_ien()
    vacantes_by_code = {}
    for region_key, out_key in [("lm", "lima"), ("or", "regiones"), ("beca", "beca18")]:
        for item in vac_raw.get(region_key, []):
            code = map_career_code(item["especialidad"], by_folded)
            if not code:
                continue
            vacantes_by_code.setdefault(code, {"lima": 0, "regiones": 0, "beca18": 0})
            vacantes_by_code[code][out_key] = int(item["vacantes"])

    # 2. Official historical IEN microdata from datosabiertos.gob.pe (2023-1, 2024-1, 2025-1)
    # Group by (cycle, code, scope) where scope in {"general", "lima", "regiones"}
    agg = defaultdict(lambda: {"applicants": 0, "admitted": 0, "scores": []})
    beca_agg = defaultdict(lambda: {"applicants": 0, "admitted": 0, "scores": []})

    for fname in ["uni_2021_1_2024_1.csv", "uni_2024_2_2025_1.csv"]:
        raw_bytes = (CACHE_DIR / fname).read_bytes()
        text = raw_bytes.decode("utf-8-sig", errors="replace")
        for row in csv.DictReader(text.splitlines()):
            mod = row.get("MODALIDAD", "").strip().upper()
            is_ien = "INGRESO ESCOLAR NACIONAL" in mod
            is_beca = "BECA 18" in mod
            if not (is_ien or is_beca):
                continue

            proc = f"{row.get('ANIO_POSTULA', '').strip()}-{row.get('CICLO_POSTULA', '').strip()}"
            if proc not in ("2023-1", "2024-1", "2025-1"):
                continue

            code = map_career_code(row.get("ESPECIALIDAD", ""), by_folded)
            if not code:
                continue

            depa = fold(row.get("COLEGIO_DEPA", ""))
            prov = fold(row.get("COLEGIO_PROV", ""))
            is_lmc = (depa == "CALLAO") or (depa == "LIMA" and prov == "LIMA")
            region_scope = "lima" if is_lmc else "regiones"

            ing = row.get("INGRESO", "").strip().upper() in ("SI", "SÍ", "1", "INGRESO")
            val_str = row.get("CALIF_FINAL", "").strip().replace(",", ".")
            val = float(val_str) if val_str else None
            if val is not None and not math.isfinite(val):
                val = None

            target_dict = agg if is_ien else beca_agg
            for scope in ("general", region_scope):
                bucket = target_dict[(proc, code, scope)]
                bucket["applicants"] += 1
                if ing:
                    bucket["admitted"] += 1
                    if val is not None and val > 0:
                        bucket["scores"].append(val)

    ien_cycles = ["2023-1", "2024-1", "2025-1"]
    cycles_has_applicants = {"2023-1": True, "2024-1": True, "2025-1": False}
    data_by_cycle = {}
    for cy in ien_cycles:
        cy_obj = {}
        for c_item in careers:
            code = c_item["code"]
            scopes_obj = {}
            for scope in ("general", "lima", "regiones"):
                b = agg.get((cy, code, scope))
                if not b or b["admitted"] == 0 or not b["scores"]:
                    continue
                sc = b["scores"]
                min20 = round(min(sc), 3)
                max20 = round(max(sc), 3)
                avg20 = round(sum(sc) / len(sc), 3)
                scopes_obj[scope] = {
                    "min20": min20,
                    "max20": max20,
                    "avg20": avg20,
                    "min600": round(min20 * 30, 1),
                    "max600": round(max20 * 30, 1),
                    "admitted": b["admitted"],
                    "applicants": b["applicants"] if cycles_has_applicants[cy] else None,
                }
            if scopes_obj:
                cy_obj[code] = scopes_obj
        data_by_cycle[cy] = cy_obj

    # 3. Simulacro Oficial IEN 2027-1 distribution from unimauro_stats.json
    unimauro = json.loads((CACHE_DIR / "unimauro_stats.json").read_text(encoding="utf-8"))
    pubs = unimauro.get("proceso_en_curso", {}).get("publicaciones", {})
    sim_am = pubs.get("simulacro-ien-2027-1-9-12", {})
    sim_pm = pubs.get("simulacro-ien-2027-1-15-18", {})

    # Combine histograms (30-pt bins from 0 to 600)
    combined_bins = defaultdict(int)
    for sim in (sim_am, sim_pm):
        for h in sim.get("histograma", []):
            combined_bins[(h["desde"], h["hasta"])] += int(h["n"])
    histogram = [
        {"from": d, "to": h, "count": combined_bins[(d, h)]}
        for (d, h) in sorted(combined_bins.keys())
    ]

    return {
        "hasOfficialIenCutoffs": True,
        "scale": 20,
        "rawMaxScore": 600,
        "cycles": ien_cycles,
        "cycleNotes": {
            "2023-1": "Microdatos oficiales UNI (postulantes e ingresantes IEN).",
            "2024-1": "Microdatos oficiales UNI (postulantes e ingresantes IEN).",
            "2025-1": "Microdatos oficiales UNI (solo ingresantes publicados para IEN 2025-1).",
        },
        "data": data_by_cycle,
        "vacancies2027": vacantes_by_code,
        "simulacro2027_1": {
            "title": "Simulacro Oficial IEN UNI 2027-1",
            "maxScore": 600,
            "totalParticipants": (sim_am.get("presentes", 0) or 0) + (sim_pm.get("presentes", 0) or 0),
            "morning": {
                "name": sim_am.get("nombre_oficial"),
                "participants": sim_am.get("presentes"),
                "stats": sim_am.get("puntajes"),
            },
            "afternoon": {
                "name": sim_pm.get("nombre_oficial"),
                "participants": sim_pm.get("presentes"),
                "stats": sim_pm.get("puntajes"),
            },
            "histogram": histogram,
        },
        "sources": [
            {
                "name": "Plataforma Nacional de Datos Abiertos del Perú (Microdatos Admisión UNI 2021-1 a 2025-1, licencia ODC-BY)",
                "url": "https://www.datosabiertos.gob.pe/",
            },
            {
                "name": "Portal Oficial IEN UNI 2027-1 (Vacantes y Sedes)",
                "url": "https://ien.admision.uni.edu.pe/",
            },
            {
                "name": "Admisión UNI en cifras — unimauro/uni-admision-stats (Simulacro Oficial IEN 2027-1)",
                "url": "https://github.com/unimauro/uni-admision-stats",
            },
        ],
    }


def build_ien_rules() -> dict:
    # Exact 60-question structure extracted from universetostudy.com/simulacrosuni/data/ien-2027/simulacro.js
    return {
        "ien": {
            "name": "Ingreso Escolar Nacional (IEN UNI)",
            "examDate2027_1": "2026-12-13",
            "totalQuestions": 60,
            "durationMinutes": 180,
            "maxScore": 600,
            "vigesimalDivisor": 30,
            "clampZero": True,
            "note": (
                "En el examen único IEN UNI de 60 preguntas (3 horas, máx. 600 pts), la calificación UNI "
                "bonifica aciertos, descuenta 20% por error y no descuenta por pregunta en blanco. "
                "El peso por pregunta puede variar según el bloque en cada convocatoria."
            ),
            "scoringPresets": {
                "uniforme": {
                    "id": "uniforme",
                    "label": "Uniforme (10 pts/preg · -2.0 error)",
                    "description": "60 preguntas de igual peso: +10.0 correcta, -2.0 incorrecta, 0 en blanco (600 pts máx.).",
                    "blocks": [
                        {
                            "id": "aptitud_humanidades",
                            "name": "Aptitud Académica y Humanidades",
                            "questions": 28,
                            "correct": 10.0,
                            "wrong": -2.0,
                            "maxScore": 280.0,
                            "courses": [
                                {"id": "rl", "name": "Razonamiento Lógico", "questions": 4},
                                {"id": "rm", "name": "Razonamiento Matemático", "questions": 6},
                                {"id": "rv", "name": "Razonamiento Verbal", "questions": 11},
                                {"id": "hist", "name": "Historia", "questions": 1},
                                {"id": "geo", "name": "Geografía", "questions": 1},
                                {"id": "econ", "name": "Economía", "questions": 1},
                                {"id": "psic", "name": "Psicología", "questions": 2},
                                {"id": "act", "name": "Actualidad", "questions": 2},
                            ],
                        },
                        {
                            "id": "fisica_quimica",
                            "name": "Física y Química",
                            "questions": 16,
                            "correct": 10.0,
                            "wrong": -2.0,
                            "maxScore": 160.0,
                            "courses": [
                                {"id": "fis", "name": "Física", "questions": 8},
                                {"id": "qui", "name": "Química", "questions": 8},
                            ],
                        },
                        {
                            "id": "matematica",
                            "name": "Matemática",
                            "questions": 16,
                            "correct": 10.0,
                            "wrong": -2.0,
                            "maxScore": 160.0,
                            "courses": [
                                {"id": "arit", "name": "Aritmética", "questions": 4},
                                {"id": "alg", "name": "Álgebra", "questions": 4},
                                {"id": "geom", "name": "Geometría", "questions": 4},
                                {"id": "trig", "name": "Trigonometría", "questions": 4},
                            ],
                        },
                    ],
                },
                "bloques_200": {
                    "id": "bloques_200",
                    "label": "3 Bloques de 200 pts c/u (200 + 200 + 200)",
                    "description": "Ponderación equitativa por área (200 pts Aptitud/Hum, 200 pts Física/Química, 200 pts Matemática) con penalización del 20%.",
                    "blocks": [
                        {
                            "id": "aptitud_humanidades",
                            "name": "Aptitud Académica y Humanidades",
                            "questions": 28,
                            "correct": 200.0 / 28.0,
                            "wrong": -(200.0 / 28.0) * 0.2,
                            "maxScore": 200.0,
                        },
                        {
                            "id": "fisica_quimica",
                            "name": "Física y Química",
                            "questions": 16,
                            "correct": 12.5,
                            "wrong": -2.5,
                            "maxScore": 200.0,
                        },
                        {
                            "id": "matematica",
                            "name": "Matemática",
                            "questions": 16,
                            "correct": 12.5,
                            "wrong": -2.5,
                            "maxScore": 200.0,
                        },
                    ],
                },
            },
        },
        "ordinario": {
            "name": "Admisión Ordinario UNI",
            "maxScore": 1800,
            "vigesimalDivisor": 90,
            "exams": [
                {
                    "id": "aptitud_humanidades",
                    "order": "1.ª prueba",
                    "name": "Aptitud Académica y Humanidades",
                    "questions": 100,
                    "durationMinutes": 180,
                    "correct": 6.0,
                    "wrong": -1.2,
                    "maxScore": 600,
                },
                {
                    "id": "matematica",
                    "order": "2.ª prueba",
                    "name": "Matemática",
                    "questions": 40,
                    "durationMinutes": 180,
                    "correct": 15.0,
                    "wrong": -3.0,
                    "maxScore": 600,
                },
                {
                    "id": "fisica_quimica",
                    "order": "3.ª prueba",
                    "name": "Física y Química",
                    "questions": 40,
                    "durationMinutes": 180,
                    "correct": 15.0,
                    "wrong": -3.0,
                    "maxScore": 600,
                },
            ],
        },
        "cepre": {
            "name": "CEPRE-UNI Ciclo Pre",
            "internalScale": 150,
            "vigesimalScale": 20,
            "vocationalCodeSet": ["A1", "A2"],
            "padMax": 3701,
            "evaluations": [
                {"id": "pc1", "label": "1.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "pc2", "label": "2.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "ep1", "label": "1.er parcial", "weight": 2, "droppable": False, "max": 150},
                {"id": "pc3", "label": "3.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "pc4", "label": "4.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "ep2", "label": "2.º parcial", "weight": 4, "droppable": False, "max": 150},
                {"id": "pc5", "label": "5.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "pc6", "label": "6.ª práctica", "weight": 1, "droppable": True, "max": 150},
                {"id": "pc7", "label": "7.ª práctica", "weight": 1, "droppable": False, "max": 150},
                {"id": "ef", "label": "Examen final", "weight": 6, "droppable": False, "max": 150},
            ],
            "vocational": [
                {"id": "v1", "label": "Vocacional 1", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "v2", "label": "Vocacional 2", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "v3", "label": "Vocacional 3", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "v4", "label": "Vocacional 4", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "v5", "label": "Vocacional 5", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "v6", "label": "Vocacional 6", "weight": 1.54, "droppable": True, "max": 90},
                {"id": "pvd", "label": "Aptitud vocacional (PVD)", "weight": 1.54, "droppable": False, "max": 200},
            ],
        },
    }


def build_ien_exams() -> dict:
    raw = json.loads((CACHE_DIR / "examenesuni.json").read_text(encoding="utf-8"))
    docs = raw.get("docs", [])

    items = []
    for d in docs:
        scope = d.get("s", "")
        if scope not in ("ien", "both"):
            continue
        group_raw = d.get("g", "adm")
        provider = d.get("p", "")
        if group_raw == "sim":
            cat = "simulacros"
        elif group_raw == "comp":
            cat = "compilaciones"
        elif provider == "UNI":
            cat = "oficial"
        elif provider == "Saco Oliveros":
            cat = "saco_oliveros"
        else:
            cat = "academias"

        t_raw = (d.get("t") or "").strip()
        if "Claves" in t_raw or scope == "both":
            doc_type = "ambos"
        elif "Solucionario" in t_raw:
            doc_type = "solucionario"
        elif cat == "simulacros":
            doc_type = "simulacro"
        else:
            doc_type = "examen"

        cycle_label = str(d.get("c") or "").strip()
        k_val = d.get("k")
        if not cycle_label and k_val is not None and float(k_val) > 0:
            if isinstance(k_val, float) and k_val.is_integer():
                cycle_label = str(int(k_val))
            else:
                cycle_label = str(k_val)

        year_num = None
        m_yr = re.search(r"(20\d{2})", cycle_label or str(k_val or ""))
        if m_yr:
            year_num = int(m_yr.group(1))

        label = (d.get("l") or "").strip()
        if not label:
            if cat == "oficial":
                label = f"Examen IEN UNI {cycle_label} · {t_raw or 'Examen'}"
            else:
                label = f"{t_raw or 'Material'} IEN {cycle_label} ({provider})"

        file_id = d["i"]
        items.append({
            "id": file_id,
            "year": year_num,
            "cycle": cycle_label or "—",
            "title": label,
            "subtitle": (d.get("n") or "").strip(),
            "provider": provider,
            "category": cat,
            "type": doc_type,
            "scope": scope,
            "url": f"https://drive.google.com/file/d/{file_id}/view",
        })

    # Sort newest first, keeping category order clean
    cat_order = {"oficial": 0, "saco_oliveros": 1, "academias": 2, "simulacros": 3, "compilaciones": 4}
    items.sort(key=lambda x: (
        -(x["year"] or 0),
        cat_order.get(x["category"], 9),
        x["title"],
    ))

    return {
        "masterDriveUrl": raw.get("ien", "https://drive.google.com/drive/folders/1iGQGg2yIKVO28397qOtdv3KB5vwhPCy6"),
        "sourcePageUrl": "https://universetostudy.com/examenesuni",
        "onlineSimulacroUrl": "https://universetostudy.com/simulacrosuni#ien-2027",
        "officialPortals": [
            {"label": "Portal IEN Admisión UNI", "url": "https://ien.admision.uni.edu.pe/"},
            {"label": "Dirección de Admisión UNI", "url": "https://admision.uni.edu.pe/"},
            {"label": "Resultados y Puntajes UNI", "url": "https://puntajes.admision.uni.edu.pe/"},
        ],
        "count": len(items),
        "exams": items,
    }


def write_guide(careers: list[dict], ien_cutoffs: dict, ien_rules: dict, ien_exams: dict) -> None:
    lines = [
        "# Guía Completa IEN UNI (Ingreso Escolar Nacional)",
        "",
        "Recopilación de estructura del examen, fórmula de puntaje, vacantes oficiales, cortes históricos reales (2023-1 a 2025-1) y archivo completo de exámenes pasados del **IEN UNI**.",
        "",
        "---",
        "",
        "## 1. Estructura del Examen IEN UNI",
        "",
        f"- **Duración:** {ien_rules['ien']['durationMinutes'] // 60} horas ({ien_rules['ien']['durationMinutes']} minutos)",
        f"- **Cantidad total de preguntas:** {ien_rules['ien']['totalQuestions']} preguntas",
        f"- **Puntaje máximo:** {ien_rules['ien']['maxScore']} puntos (equivalente a `20.00` en escala vigesimal dividiendo entre `30`)",
        "- **Fecha de examen IEN 2027-1:** 13 de diciembre de 2026 (sede Lima y 17 sedes descentralizadas)",
        "",
        "### Distribución verificada por bloques y cursos (`Simulacro IEN 2027`)",
        "",
        "| Bloque | Cursos | Preguntas |",
        "| --- | --- | ---: |",
        "| Aptitud Académica y Humanidades | Razonamiento Lógico (4), Razonamiento Matemático (6), Razonamiento Verbal (11), Historia (1), Geografía (1), Economía (1), Psicología (2), Actualidad (2) | 28 |",
        "| Física y Química | Física (8), Química (8) | 16 |",
        "| Matemática | Aritmética (4), Álgebra (4), Geometría (4), Trigonometría (4) | 16 |",
        "| **Total** | **14 cursos** | **60** |",
        "",
        "### Sistema de calificación UNI",
        "- **Correcta:** Suma el puntaje del ítem (`+10.0` en escala uniforme o según peso de bloque).",
        "- **Incorrecta:** Descuenta **20 %** del valor de la pregunta (`-2.0` en escala uniforme).",
        "- **En blanco:** `0` puntos (no suma ni resta).",
        "",
        "---",
        "",
        "## 2. Cortes Históricos Reales IEN UNI (2023-1, 2024-1 y 2025-1) y Vacantes 2027-1",
        "",
        "> Fuente de cortes: Microdatos oficiales de la UNI publicados en la Plataforma Nacional de Datos Abiertos (`datosabiertos.gob.pe`, licencia ODC-BY). Escala vigesimal (`/20`) y su equivalente `/600` (`nota × 30`).",
        "",
        "| Código | Carrera | Vac. IEN 2027-1 (LM+C / OR+LP / B18) | Mín. 2023-1 | Mín. 2024-1 | Mín. 2025-1 |",
        "| --- | --- | :---: | ---: | ---: | ---: |",
    ]

    vacs = ien_cutoffs["vacancies2027"]
    d = ien_cutoffs["data"]
    for c in careers:
        code = c["code"]
        v = vacs.get(code, {})
        v_str = f"{v.get('lima', 0)} / {v.get('regiones', 0)} / {v.get('beca18', 0)}"
        vals = []
        for cy in ["2023-1", "2024-1", "2025-1"]:
            info = d.get(cy, {}).get(code, {}).get("general")
            vals.append(f"{info['min20']:.3f}" if info else "—")
        lines.append(f"| `{code}` | {c['name']} | {v_str} | {vals[0]} | {vals[1]} | {vals[2]} |")

    lines.extend([
        "",
        "---",
        "",
        f"## 3. Archivo de Exámenes Pasados IEN UNI ({ien_exams['count']} documentos)",
        "",
        f"- **Carpeta maestra en Google Drive:** {ien_exams['masterDriveUrl']}",
        f"- **Simulacro IEN 2027 en línea:** {ien_exams['onlineSimulacroUrl']}",
        "",
        "| Año / Periodo | Título | Categoría | Tipo | Fuente | Enlace |",
        "| --- | --- | --- | --- | --- | --- |",
    ])

    for ex in ien_exams["exams"]:
        yr = ex["cycle"] or (str(ex["year"]) if ex["year"] else "—")
        sub = f" ({ex['subtitle']})" if ex["subtitle"] else ""
        lines.append(
            f"| {yr} | {ex['title']}{sub} | {ex['category']} | {ex['type']} | {ex['provider']} | [Abrir PDF]({ex['url']}) |"
        )

    (DOCS_DIR / "IEN_UNI_GUIA.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    cortes = json.loads((CACHE_DIR / "cortes.json").read_text(encoding="utf-8"))
    careers, by_folded = build_careers(cortes)
    cepre_cutoffs = build_cepre_cutoffs(cortes)
    ordinario_cutoffs = build_ordinario_cutoffs(by_folded)
    ien_cutoffs = build_ien_cutoffs(careers, by_folded)
    ien_rules = build_ien_rules()
    ien_exams = build_ien_exams()

    outputs = {
        "careers.json": careers,
        "cepre_cutoffs.json": cepre_cutoffs,
        "ordinario_cutoffs.json": ordinario_cutoffs,
        "ien_cutoffs.json": ien_cutoffs,
        "ien_rules.json": ien_rules,
        "ien_exams.json": ien_exams,
    }
    for fname, payload in outputs.items():
        (DATA_DIR / fname).write_text(
            json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        print(f"[WROTE] data/{fname} ({(DATA_DIR / fname).stat().st_size} bytes)")

    write_guide(careers, ien_cutoffs, ien_rules, ien_exams)
    print(f"[WROTE] docs/IEN_UNI_GUIA.md ({(DOCS_DIR / 'IEN_UNI_GUIA.md').stat().st_size} bytes)")


if __name__ == "__main__":
    main()
