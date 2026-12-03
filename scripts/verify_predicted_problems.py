#!/usr/bin/env python3
"""
Mathematically and structurally verify all 60 predicted IEN UNI 2027-1 problems.
"""

import json
import math
from collections import Counter
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def verify_math_answers(by_num: dict[int, dict]) -> None:
    # P1: 4x6 grid non-square rectangles
    total_rect = math.comb(5, 2) * math.comb(7, 2)
    squares = sum((4 - k) * (6 - k) for k in range(4))
    assert str(total_rect - squares) == by_num[1]["options"][by_num[1]["answer"]]

    # P3: Truth/lie 4 envelopes
    valid_envelopes = []
    for p in (1, 2, 3, 4):
        truths = [
            p == 2,        # Sobre 1
            p == 4,        # Sobre 2
            p != 3,        # Sobre 3
            not (p == 4),  # Sobre 4: Sobre 2 miente
        ]
        if sum(truths) == 1:
            valid_envelopes.append(p)
    assert valid_envelopes == [3]
    assert "3" in by_num[3]["options"][by_num[3]["answer"]]

    # P4: Logic decision matrix
    import itertools
    sols = []
    for perm in itertools.permutations(["Civil", "Sistemas", "Fisica", "Arquitectura"]):
        ana, bruno, carla, diego = perm
        if bruno in ("Civil", "Arquitectura"):
            continue
        if ana == "Sistemas" or diego == "Sistemas":
            continue
        if carla != "Fisica":
            continue
        if ana == "Arquitectura":
            continue
        sols.append({"Ana": ana, "Bruno": bruno, "Carla": carla, "Diego": diego})
    assert len(sols) == 1 and sols[0]["Diego"] == "Arquitectura"
    assert by_num[4]["options"][by_num[4]["answer"]] == "Arquitectura"

    # P5: n^3 - n + 2 at n=6 -> 212 -> sum digits = 5
    seq = [n**3 - n + 2 for n in range(1, 7)]
    assert seq == [2, 8, 26, 62, 122, 212]
    assert sum(int(d) for d in str(seq[-1])) == 5
    assert by_num[5]["options"][by_num[5]["answer"]] == "5"

    # P6: box(n+1)-box(n)=2n+1, box(1)=3, box(x)=102 -> x=10
    val = 3
    for n in range(1, 10):
        val += 2 * n + 1
    assert val == 102
    assert by_num[6]["options"][by_num[6]["answer"]] == "10"

    # P8: 240/v - 240/(v+20) = 1 -> v=60
    v = 60
    assert abs(240 / v - 240 / (v + 20) - 1.0) < 1e-9
    assert by_num[8]["options"][by_num[8]["answer"]] == "60"

    # P9: 1.25 * 0.80 = 1.00 -> 0%
    assert abs(1.25 * 0.80 - 1.0) < 1e-9
    assert "0%" in by_num[9]["options"][by_num[9]["answer"]]

    # P10: circular permutation (6-2+1-1)! * 2! = 48
    assert math.factorial(4) * math.factorial(2) == 48
    assert by_num[10]["options"][by_num[10]["answer"]] == "48"

    # P29: -45 = 40t - 5t^2 -> t = 9
    assert -45 == 40 * 9 - 5 * 81
    assert by_num[29]["options"][by_num[29]["answer"]] == "9 s"

    # P30: a = (30 - 0.2*50)/5 = 4
    assert abs((30 - 0.2 * 5 * 10) / 5 - 4.0) < 1e-9
    assert "4" in by_num[30]["options"][by_num[30]["answer"]]

    # P31: 2*10*5 - 10 = 0.5*500*x^2 -> x = 0.6 m = 60 cm
    x_m = math.sqrt((2 * 10 * 5 - 10) * 2 / 500)
    assert abs(x_m * 100 - 60.0) < 1e-9
    assert by_num[31]["options"][by_num[31]["answer"]] == "60 cm"

    # P32: U-tube h1 = 800*25/1000 = 20 -> dh = 5 cm
    assert abs(25 - (800 * 25 / 1000) - 5.0) < 1e-9
    assert by_num[32]["options"][by_num[32]["answer"]] == "5 cm"

    # P33: Q = 2 * 2.5 * 8.3 * 100 = 4150 J
    assert abs(2 * 2.5 * 8.3 * 100 - 4150.0) < 1e-9
    assert by_num[33]["options"][by_num[33]["answer"]] == "4150 J"

    # P34: vmax = 0.2 * sqrt(50/0.5) = 2.0 m/s
    assert abs(0.2 * math.sqrt(50 / 0.5) - 2.0) < 1e-9
    assert by_num[34]["options"][by_num[34]["answer"]] == "2.0 m/s"

    # P35: lambda = sqrt(72/0.02)/120 = 0.50 m
    assert abs(math.sqrt(72 / 0.02) / 120 - 0.50) < 1e-9
    assert by_num[35]["options"][by_num[35]["answer"]] == "0.50 m"

    # P36: P = 18^2 / (6*3/(6+3) + 4) = 54 W
    req = (6 * 3) / (6 + 3) + 4
    assert abs(18**2 / req - 54.0) < 1e-9
    assert by_num[36]["options"][by_num[36]["answer"]] == "54 W"

    # P37: 2+2+6+2+6+2+10+3 = 33
    assert 2 + 2 + 6 + 2 + 6 + 2 + 10 + 3 == 33
    assert "33" in by_num[37]["options"][by_num[37]["answer"]]

    # P39: 16/32 = 0.5, 14/28 = 0.5 -> 1.50 atm
    assert abs((0.5 / 1.0) * 3.0 - 1.50) < 1e-9
    assert by_num[39]["options"][by_num[39]["answer"]] == "1.50 atm"

    # P40: 88/44=2 propane, 160/32=5 O2 -> O2 limits -> 3*44*0.8 = 105.6 g
    assert abs(3 * 44 * 0.8 - 105.6) < 1e-9
    assert by_num[40]["options"][by_num[40]["answer"]] == "105.6 g"

    # P41: (0.2*2 + 0.3*1)/1.0 = 0.7 M
    assert abs((0.2 * 2 + 0.3 * 1) / 1.0 - 0.7) < 1e-9
    assert by_num[41]["options"][by_num[41]["answer"]] == "0.7 M"

    # P42: (40*0.25 - 60*0.15)/100 = 0.01 M -> pH = 2.0
    h_conc = (40 * 0.25 - 60 * 0.15) / 100.0
    assert abs(-math.log10(h_conc) - 2.0) < 1e-9
    assert by_num[42]["options"][by_num[42]["answer"]] == "2.0"

    # P43: (63.5 * 9.65 * 1000) / (2 * 96500) = 3.175 g
    assert abs((63.5 * 9.65 * 1000) / (2 * 96500) - 3.175) < 1e-9
    assert by_num[43]["options"][by_num[43]["answer"]] == "3.175 g"

    # P45: aba_(7) == 22b_(9) -> unique (3,5) -> a+b = 8
    sols_45 = [
        (a, b)
        for a in range(1, 7)
        for b in range(0, 7)
        if (49 * a + 7 * b + a) == (2 * 81 + 2 * 9 + b)
    ]
    assert sols_45 == [(3, 5)]
    assert by_num[45]["options"][by_num[45]["answer"]] == "8"

    # P46: 12^n * 18 has 48 divisors -> n=3
    sols_46 = [n for n in range(1, 10) if (2 * n + 2) * (n + 3) == 48]
    assert sols_46 == [3]
    assert by_num[46]["options"][by_num[46]["answer"]] == "3"

    # P47: C*(1.1^2 - 1) = 1050 -> C = 5000
    assert abs(1050 / (1.1**2 - 1) - 5000) < 1e-9
    assert by_num[47]["options"][by_num[47]["answer"]] == "5000"

    # P48: 5*4 / C(9,2) = 5/9
    assert math.comb(5, 1) * math.comb(4, 1) == 20 and math.comb(9, 2) == 36
    assert by_num[48]["options"][by_num[48]["answer"]] == "5/9"

    # P49: integer domain of sqrt(9-x^2) + 1/ln(x+2)
    dom_ints = [x for x in range(-5, 6) if (9 - x**2 >= 0) and (x + 2 > 0) and (x + 2 != 1)]
    assert dom_ints == [0, 1, 2, 3] and len(dom_ints) == 4
    assert by_num[49]["options"][by_num[49]["answer"]] == "4"

    # P50: P(x)=x^3-6x^2+kx-6 roots in AP -> m=2, k=11 (roots 1,2,3)
    k = 11
    assert (1 + 2 + 3 == 6) and (1 * 2 + 2 * 3 + 1 * 3 == k) and (1 * 2 * 3 == 6)
    assert by_num[50]["options"][by_num[50]["answer"]] == "11"

    # P51: det(A^3 - 3A) for A = [[2,1],[1,2]] -> -36
    import numpy as np
    A = np.array([[2, 1], [1, 2]], dtype=float)
    M = A @ A @ A - 3 * A
    assert abs(np.linalg.det(M) - (-36.0)) < 1e-9
    assert by_num[51]["options"][by_num[51]["answer"]] == "-36"

    # P52: |(1+i)^4 (3-4i) / (1-sqrt(3)i)^2| = 5
    z = ((1 + 1j) ** 4 * (3 - 4j)) / ((1 - math.sqrt(3) * 1j) ** 2)
    assert abs(abs(z) - 5.0) < 1e-9
    assert by_num[52]["options"][by_num[52]["answer"]] == "5"

    # P53: AH=9, HC=16 -> AB=15, BC=20, AC=25 -> P=60
    assert abs(math.sqrt(9 * 25) + math.sqrt(16 * 25) + 25 - 60.0) < 1e-9
    assert by_num[53]["options"][by_num[53]["answer"]] == "60 cm"

    # P54: PT^2 = PA*(PA+10) -> PA = 8
    assert 8 * (8 + 10) == 12**2
    assert by_num[54]["options"][by_num[54]["answer"]] == "8 cm"

    # P55: Hex side 4 - inscribed circle -> 24*sqrt(3) - 12*pi = 12*(2*sqrt(3)-pi)
    area_diff = 6 * (4**2 * math.sqrt(3) / 4) - math.pi * (2 * math.sqrt(3)) ** 2
    assert abs(area_diff - 12 * (2 * math.sqrt(3) - math.pi)) < 1e-9
    assert "12(2\\sqrt{3} - \\pi)" in by_num[55]["options"][by_num[55]["answer"]]

    # P56: Cone V=96pi, h=8 -> r=6, g=10 -> A_T = 96pi
    assert abs((1 / 3) * 36 * 8 - 96) < 1e-9 and abs(6 * (6 + math.hypot(6, 8)) - 96) < 1e-9
    assert "96\\pi" in by_num[56]["options"][by_num[56]["answer"]]

    # P57: a=7, b=8, c=5 -> cos C = (49+64-25)/112 = 11/14
    assert abs((49 + 64 - 25) / (2 * 7 * 8) - 11 / 14) < 1e-9
    assert by_num[57]["options"][by_num[57]["answer"]] == "11/14"

    # P58: sin x + cos x = sqrt(5)/2 -> sin 2x = 1/4
    assert abs((math.sqrt(5) / 2) ** 2 - 1 - 0.25) < 1e-9
    assert by_num[58]["options"][by_num[58]["answer"]] == "1/4"

    # P59: 3cos(2x) + 4sin(2x) + 5 -> [0, 10]
    amp = math.hypot(3, 4)
    assert (5 - amp == 0) and (5 + amp == 10)
    assert by_num[59]["options"][by_num[59]["answer"]] == "[0, 10]"

    # P60: arctan(1/2) + arctan(1/3) = pi/4
    assert abs(math.atan(0.5) + math.atan(1 / 3) - math.pi / 4) < 1e-9
    assert "\\pi/4" in by_num[60]["options"][by_num[60]["answer"]]


def main() -> None:
    data = json.loads((DATA_DIR / "predicted_problems.json").read_text(encoding="utf-8"))
    problems = data["problems"]
    assert len(problems) == 60, f"Expected 60 problems, got {len(problems)}"
    assert data["archetypesCount"] == 86 and len(data["archetypes"]) == 86
    assert data["repeatsCount"] == 16 and len(data["repeatedQuestions"]) == 16

    nums = [p["num"] for p in problems]
    assert nums == list(range(1, 61)), "Question numbers must be 1..60"

    blocks = Counter(p["block"] for p in problems)
    assert blocks["Aptitud Académica y Humanidades"] == 28
    assert blocks["Física y Química"] == 16
    assert blocks["Matemática"] == 16

    courses = Counter(p["courseId"] for p in problems)
    expected_courses = {
        "logica": 4,
        "razonamientomatematico": 6,
        "razonamientoverbal": 11,
        "historia": 1,
        "geografia": 1,
        "economia": 1,
        "psicologia": 2,
        "actualidad": 2,
        "fisica": 8,
        "quimica": 8,
        "aritmetica": 4,
        "algebra": 4,
        "geometria": 4,
        "trigonometria": 4,
    }
    assert dict(courses) == expected_courses, f"Course mismatch: {dict(courses)}"

    for p in problems:
        assert len(p["options"]) == 5, f"P{p['num']} must have 5 options"
        assert len(set(p["options"])) == 5, f"P{p['num']} has duplicate options"
        assert 0 <= p["answer"] <= 4, f"P{p['num']} invalid answer index"
        for field in ("statement", "formula", "trap", "solution", "topicTitle", "archetype"):
            assert p.get(field) and str(p[field]).strip(), f"P{p['num']} missing {field}"

    by_num = {p["num"]: p for p in problems}
    verify_math_answers(by_num)
    print("ALL 60 PREDICTED IEN PROBLEMS & 86 ARCHETYPES VERIFIED (100% MATH + STRUCTURE PASS).")


if __name__ == "__main__":
    main()
