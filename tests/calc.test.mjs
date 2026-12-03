import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  computeCepre,
  solveCepreNeeded,
  getCepreCutoffs,
  computeOrdinario,
  forecastOrdinarioCutoffs,
  solveOrdinarioNeeded,
  computeIen,
  computeIenPercentile,
  getIenCutoffs,
  solveIenNeeded,
  evaluateStatus,
  computeCareerReach,
  computeGaugeMetrics,
} from '../js/calc-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
const loadJson = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));

const careers = loadJson('careers.json');
const cepreData = loadJson('cepre_cutoffs.json');
const ordinarioData = loadJson('ordinario_cutoffs.json');
const ienData = loadJson('ien_cutoffs.json');
const rulesData = loadJson('ien_rules.json');

test('CEPRE-UNI: empty input returns null ponderado', () => {
  const res = computeCepre(new Array(17).fill(null), false);
  assert.equal(res.ponderado20, null);
  assert.equal(res.completedCount, 0);
  assert.equal(res.totalCount, 10);
});

test('CEPRE-UNI: drops single lowest of P1-P6 once >= 2 are entered (not P7)', () => {
  const vals = new Array(17).fill(null);
  vals[0] = 90;  // pc1 (dropped)
  vals[1] = 120; // pc2 (weight 1)
  vals[2] = 105; // ep1 (weight 2)
  vals[8] = 60;  // pc7 (weight 1, NOT droppable even though lower than 90)
  const res = computeCepre(vals, false);
  assert.equal(res.dropIndex, 0);
  // Kept: pc2(120*1) + ep1(105*2) + pc7(60*1) = 390; max: 150*(1+2+1) = 600 -> 390/600 * 20 = 13.0
  assert.ok(Math.abs(res.ponderado20 - 13.0) < 1e-9);
});

test('CEPRE-UNI: Architecture (A1) PAD / 3701 drops lowest of 6 vocational exams', () => {
  const vals = new Array(17).fill(null);
  vals[0] = 120; // pc1 -> 120/150 * 20 = 16
  vals[10] = 45; // v1 (dropped)
  vals[11] = 75; // v2
  vals[12] = 75; // v3
  vals[13] = 75; // v4
  vals[14] = 75; // v5
  vals[15] = 75; // v6
  vals[16] = 160; // PVD
  const res = computeCepre(vals, true);
  assert.equal(res.vocDropIndex, 10);
  assert.equal(res.totalCount, 17);
  assert.equal(res.completedCount, 8);
  assert.ok(res.padScore > 0 && res.padScore <= 3701);
});

test('CEPRE-UNI: binary search solveCepreNeeded reaches exact target & detects impossible', () => {
  const vals = new Array(17).fill(null);
  vals[0] = 75; // pc1 = 10/20
  vals[1] = 75; // pc2 = 10/20 (pc1 dropped if same -> 10/20 kept)
  const needed = solveCepreNeeded(vals, [9], 14.0, false);
  assert.equal(needed.reachable, true);
  assert.ok(needed.fraction > 0 && needed.fraction <= 1);
  const check = vals.slice();
  check[9] = needed.fraction * 150;
  assert.ok(Math.abs(computeCepre(check, false).ponderado20 - 14.0) < 1e-4);

  // Target 19.99 impossible when ep2=0
  const vals2 = new Array(17).fill(null);
  vals2[5] = 0; // ep2 weight 4 = 0
  const impossible = solveCepreNeeded(vals2, [9], 19.5, false);
  assert.equal(impossible.reachable, false);
});

test('CEPRE-UNI: Juliaca falls back to Lima if career has no Juliaca cutoffs', () => {
  const a2 = getCepreCutoffs(cepreData, 'A2', 'Juliaca');
  assert.equal(a2.fromSede, 'Lima');
  assert.ok(a2.rows.length > 0);
});

test('Admisión Ordinario: partial projection, needed score & Meta 2027-1 forecast', () => {
  const res = computeOrdinario({ mode: 'scores', scores: [450, 420, null], rules: rulesData });
  assert.equal(res.enteredCount, 2);
  assert.equal(res.remainingCount, 1);
  assert.equal(res.totalEntered, 870);
  assert.equal(res.projected1800, 1305);
  assert.equal(res.score20, null);

  const f = forecastOrdinarioCutoffs(ordinarioData, 'C1');
  assert.equal(f.rows.length, 9);
  assert.ok(f.metaRaw > f.loRaw && f.metaRaw <= 1800);

  const need = solveOrdinarioNeeded(870, 1, 1350);
  assert.equal(need.status, 'ok');
  assert.equal(need.perExam, 480);

  const unreachable = solveOrdinarioNeeded(500, 1, 1350);
  assert.equal(unreachable.status, 'unreachable');
});

test('Admisión Ordinario: question mode (100/40/40) computes exact scores & rejects overflow', () => {
  const res = computeOrdinario({
    mode: 'questions',
    questionInputs: [
      { correct: 80, wrong: 10 }, // 80*6 - 10*1.2 = 468
      { correct: 30, wrong: 5 },  // 30*15 - 5*3 = 435
      { correct: 25, wrong: 5 },  // 25*15 - 5*3 = 360
    ],
    rules: rulesData,
  });
  assert.deepEqual(res.examScores, [468, 435, 360]);
  assert.equal(res.totalEntered, 1263);
  assert.ok(Math.abs(res.score20 - 1263 / 90) < 1e-9);

  const bad = computeOrdinario({
    mode: 'questions',
    questionInputs: [{ correct: 90, wrong: 20 }, {}, {}],
    rules: rulesData,
  });
  assert.ok(bad.errors[0]);
});

test('IEN UNI: question mode scoring, clamp at 0, overflow validation & percentile', () => {
  const res = computeIen({
    mode: 'questions',
    presetId: 'uniforme',
    blockInputs: {
      aptitud_humanidades: { correct: 20, wrong: 4 }, // 200 - 8 = 192
      fisica_quimica: { correct: 10, wrong: 2 },      // 100 - 4 = 96
      matematica: { correct: 12, wrong: 2 },          // 120 - 4 = 116
    },
    rules: rulesData,
  });
  assert.equal(res.errors.length, 0);
  assert.equal(res.score600, 404);
  assert.ok(Math.abs(res.score20 - 404 / 30) < 1e-9);
  assert.equal(res.totalCorrect, 42);
  assert.equal(res.totalWrong, 8);
  assert.equal(res.totalBlank, 10);

  // Clamp at 0 when errors exceed correct points
  const neg = computeIen({
    mode: 'questions',
    presetId: 'uniforme',
    blockInputs: {
      aptitud_humanidades: { correct: 0, wrong: 10 },
    },
    rules: rulesData,
  });
  assert.equal(neg.score600, 0);
  assert.equal(neg.rawUnclamped, -20);

  // Overflow check
  const over = computeIen({
    mode: 'questions',
    presetId: 'uniforme',
    blockInputs: { matematica: { correct: 15, wrong: 2 } },
    rules: rulesData,
  });
  assert.equal(over.errors.length, 1);
  assert.equal(over.score600, null);

  // Percentile from real Simulacro 2027-1 histogram
  const pct = computeIenPercentile(404, ienData.simulacro2027_1.histogram);
  assert.ok(pct > 70 && pct < 95);
});

test('IEN UNI: cutoffs & reach computation across 34 careers', () => {
  const c1 = getIenCutoffs(ienData, 'C1', 'general');
  assert.equal(c1.rows.length, 3);
  assert.equal(c1.vacancies.lima, 25);

  const need = solveIenNeeded(360, 14.0, 10);
  assert.equal(need.reached, false);
  assert.equal(need.delta600, 60);
  assert.equal(need.extraQuestions, 6);

  const reach = computeCareerReach({
    score20: 13.5,
    careers,
    getStatsForCode: (code) => getIenCutoffs(ienData, code, 'general'),
  });
  assert.ok(reach.reachable.length > 0);
  assert.equal(reach.rows.length, 34);

  const st = evaluateStatus(14.5, 13.3, 14.15, 15.04);
  assert.equal(st.key, 'above_avg');

  const gauge = computeGaugeMetrics({ score: 13.5, projected: 14.2, lo: 12.0, avg: 13.0, hi: 14.5 });
  assert.ok(gauge.bandLeft >= 0 && gauge.bandWidth > 0 && gauge.scorePct >= 0 && gauge.scorePct <= 100);
});

test('Pattern ML & Cross-Modality datasets satisfy integrity invariants', () => {
  const pat = loadJson('pattern_predictions.json');
  const mc = loadJson('modality_correlations.json');

  assert.ok(pat.mlValidation.rocAucEnsemble >= 0.7);
  assert.equal(pat.plan10Dias.length, 10);
  assert.ok(pat.topics.length >= 240);
  assert.ok(pat.topics.every((t) => t.ien2027Prob >= 0 && t.ien2027Prob <= 100));

  assert.equal(Object.keys(mc.careerForecasts).length, 34);
  assert.ok(mc.microdataRowsAnalyzed > 60000);
  assert.ok(mc.pairwiseCorrelations.every((c) => c.pearsonR == null || (c.pearsonR >= -1 && c.pearsonR <= 1)));
});

test('Predicted IEN 2027-1 problems & 86 archetypes follow exact 28/16/16 structure', () => {
  const pp = loadJson('predicted_problems.json');
  assert.equal(pp.problems.length, 60);
  assert.equal(pp.archetypes.length, 86);
  assert.equal(pp.repeatedQuestions.length, 16);

  const byBlock = pp.problems.reduce((acc, p) => {
    acc[p.block] = (acc[p.block] || 0) + 1;
    return acc;
  }, {});
  assert.equal(byBlock['Aptitud Académica y Humanidades'], 28);
  assert.equal(byBlock['Física y Química'], 16);
  assert.equal(byBlock['Matemática'], 16);
  assert.ok(pp.problems.every((p) => p.options.length === 5 && p.answer >= 0 && p.answer <= 4));
});
