#!/usr/bin/env python3
"""Validate all generated JSON datasets in data/."""

import json
import math
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def check_no_nan(obj, path=""):
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj}"
    elif isinstance(obj, dict):
        for k, v in obj.items():
            check_no_nan(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            check_no_nan(v, f"{path}[{i}]")


def main() -> None:
    files = [
        "careers.json",
        "cepre_cutoffs.json",
        "ordinario_cutoffs.json",
        "ien_cutoffs.json",
        "ien_rules.json",
        "ien_exams.json",
        "pattern_predictions.json",
        "modality_correlations.json",
        "predicted_problems.json",
    ]
    loaded = {}
    for f in files:
        p = DATA_DIR / f
        assert p.exists(), f"Missing {p}"
        data = json.loads(p.read_text(encoding="utf-8"))
        check_no_nan(data, f)
        loaded[f] = data

    careers = loaded["careers.json"]
    assert len(careers) == 34, f"Expected 34 careers, got {len(careers)}"
    codes = {c["code"] for c in careers}
    assert len(codes) == 34

    # Check IEN cutoffs
    ien = loaded["ien_cutoffs.json"]
    assert ien["hasOfficialIenCutoffs"] is True
    for cy in ien["cycles"]:
        assert len(ien["data"][cy]) >= 25, f"Too few careers in IEN {cy}: {len(ien['data'][cy])}"
        for code in ien["data"][cy]:
            assert code in codes, f"Unknown career code {code} in IEN {cy}"

    # Check IEN exams
    exams = loaded["ien_exams.json"]["exams"]
    assert len(exams) >= 45, f"Expected >=45 IEN docs, got {len(exams)}"
    for ex in exams:
        assert ex["url"].startswith("https://"), f"Invalid URL: {ex['url']}"

    # Check Ordinario
    ord_d = loaded["ordinario_cutoffs.json"]
    assert len(ord_d["cycles"]) == 9
    for cy in ord_d["cycles"]:
        for code in ord_d["data"][cy]:
            assert code in codes, f"Unknown career code {code} in Ordinario {cy}"

    # Check CEPRE
    cep = loaded["cepre_cutoffs.json"]
    for sede, cyc_map in cep["cuts"].items():
        for cy, code_map in cyc_map.items():
            for code in code_map:
                assert code in codes, f"Unknown career code {code} in CEPRE {sede}/{cy}"

    # Check pattern_predictions.json
    pat = loaded["pattern_predictions.json"]
    assert 0.5 <= pat["mlValidation"]["rocAucEnsemble"] <= 1.0
    assert len(pat["topics"]) >= 240
    for tp in pat["topics"]:
        assert 0.0 <= tp["ien2027Prob"] <= 100.0
    assert len(pat["plan10Dias"]) == 10

    # Check modality_correlations.json
    mc = loaded["modality_correlations.json"]
    assert mc["microdataRowsAnalyzed"] > 50000
    for pc in mc["pairwiseCorrelations"]:
        for key in ("pearsonR", "spearmanRho"):
            if pc[key] is not None:
                assert -1.0001 <= pc[key] <= 1.0001
    assert len(mc["careerForecasts"]) == 34
    for code in mc["careerForecasts"]:
        assert code in codes

    # Check predicted_problems.json
    pp = loaded["predicted_problems.json"]
    assert pp["count"] == 60 and len(pp["problems"]) == 60
    assert pp["archetypesCount"] == 86 and len(pp["archetypes"]) == 86
    assert pp["repeatsCount"] == 16 and len(pp["repeatedQuestions"]) == 16
    for pr in pp["problems"]:
        assert len(pr["options"]) == 5 and 0 <= pr["answer"] <= 4

    print(
        f"VALIDATION PASSED: {len(careers)} careers, "
        f"{len(ien['cycles'])} IEN cycles, "
        f"{len(ord_d['cycles'])} Ordinario cycles, "
        f"{len(exams)} IEN exams, "
        f"{len(pat['topics'])} ML-scored topics, "
        f"{mc['microdataRowsAnalyzed']} microdata rows, "
        f"{len(pp['problems'])} predicted problems, "
        f"{len(pp['archetypes'])} archetypes."
    )


if __name__ == "__main__":
    main()
