/**
 * Pure calculation engine for UNI admission modalities:
 * 1. IEN UNI (Ingreso Escolar Nacional)
 * 2. Admisión Ordinario UNI
 * 3. CEPRE-UNI Ciclo Pre
 *
 * Framework-free ES module; runs identically in Node tests and browsers.
 */

export const VOCATIONAL_CODES = new Set(['A1', 'A2']);

export const CEPRE_GENERAL_EVALS = [
  { id: 'pc1', label: '1.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 13 set' },
  { id: 'pc2', label: '2.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 27 set' },
  { id: 'ep1', label: '1.er parcial', weight: 2, droppable: false, max: 150, date: 'dom 11 oct' },
  { id: 'pc3', label: '3.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 25 oct' },
  { id: 'pc4', label: '4.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 15 nov' },
  { id: 'ep2', label: '2.º parcial', weight: 4, droppable: false, max: 150, date: 'dom 29 nov' },
  { id: 'pc5', label: '5.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 13 dic' },
  { id: 'pc6', label: '6.ª práctica', weight: 1, droppable: true, max: 150, date: 'dom 10 ene' },
  { id: 'pc7', label: '7.ª práctica', weight: 1, droppable: false, max: 150, date: 'dom 31 ene' },
  { id: 'ef', label: 'Examen final', weight: 6, droppable: false, max: 150, date: 'dom 7 feb' },
];

export const CEPRE_VOC_EVALS = [
  { id: 'v1', label: 'Vocacional 1', weight: 1.54, droppable: true, max: 90 },
  { id: 'v2', label: 'Vocacional 2', weight: 1.54, droppable: true, max: 90 },
  { id: 'v3', label: 'Vocacional 3', weight: 1.54, droppable: true, max: 90 },
  { id: 'v4', label: 'Vocacional 4', weight: 1.54, droppable: true, max: 90 },
  { id: 'v5', label: 'Vocacional 5', weight: 1.54, droppable: true, max: 90 },
  { id: 'v6', label: 'Vocacional 6', weight: 1.54, droppable: true, max: 90 },
  { id: 'pvd', label: 'Aptitud vocacional (PVD)', weight: 1.54, droppable: false, max: 200 },
];

export const CEPRE_ALL_EVALS = [...CEPRE_GENERAL_EVALS, ...CEPRE_VOC_EVALS];

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/* -------------------------------------------------------------------------- */
/* 1. CEPRE-UNI Engine                                                        */
/* -------------------------------------------------------------------------- */

export function computeCepre(values, isVocational = false) {
  const arr = Array.isArray(values) ? values : [];
  const take = (start, end) => {
    const out = [];
    for (let i = start; i < end; i++) {
      const v = arr[i];
      if (typeof v === 'number' && Number.isFinite(v)) out.push({ i, x: v });
    }
    return out;
  };
  const lowest = (items) => items.reduce((l, cur) => (cur.x < l.x ? cur : l));

  let gen = take(0, 10);
  let drop = null;
  let vocDrop = null;

  const droppablePcs = gen.filter((o) => CEPRE_GENERAL_EVALS[o.i].droppable);
  if (droppablePcs.length >= 2) {
    drop = lowest(droppablePcs);
    gen = gen.filter((o) => o !== drop);
  }

  let pts = gen.reduce((s, o) => s + o.x * CEPRE_GENERAL_EVALS[o.i].weight, 0);
  let pos = gen.reduce((s, o) => s + 150 * CEPRE_GENERAL_EVALS[o.i].weight, 0);

  const completedGen = take(0, 10).length;
  let completedVoc = 0;

  if (isVocational) {
    let vs = take(10, 16);
    completedVoc = vs.length + (typeof arr[16] === 'number' && Number.isFinite(arr[16]) ? 1 : 0);
    if (vs.length >= 2) {
      vocDrop = lowest(vs);
      vs = vs.filter((o) => o !== vocDrop);
    }
    pts += 1.54 * vs.reduce((s, o) => s + o.x, 0);
    pos += 1.54 * 90 * vs.length;
    if (typeof arr[16] === 'number' && Number.isFinite(arr[16])) {
      pts += 1.54 * arr[16];
      pos += 1.54 * 200;
    }
  }

  const ponderado20 = pos > 0 ? (pts / pos) * 20 : null;
  const padScore = isVocational && pos > 0 ? (ponderado20 / 20) * 3701 : null;

  return {
    ponderado20,
    score150: ponderado20 !== null ? ponderado20 * 7.5 : null,
    padScore,
    padMax: 3701,
    dropIndex: drop ? drop.i : null,
    vocDropIndex: vocDrop ? vocDrop.i : null,
    completedCount: completedGen + (isVocational ? completedVoc : 0),
    totalCount: isVocational ? 17 : 10,
  };
}

export function solveCepreNeeded(values, indices, target20, isVocational = false) {
  if (!indices || !indices.length || target20 == null || !Number.isFinite(target20)) return null;
  const fill = (frac) =>
    CEPRE_ALL_EVALS.map((ev, i) => (indices.includes(i) ? frac * ev.max : values[i] ?? null));

  const at = (frac) => computeCepre(fill(frac), isVocational).ponderado20;
  if (at(1) < target20 - 1e-9) return { reachable: false, fraction: null };
  if (at(0) >= target20) return { reachable: true, fraction: 0 };

  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < target20) lo = mid;
    else hi = mid;
  }
  return { reachable: true, fraction: hi };
}

export function getCepreCutoffs(cepreData, code, sede = 'Lima') {
  const bySede = cepreData?.cuts?.[sede] || {};
  let rows = Object.entries(bySede)
    .filter(([, obj]) => Array.isArray(obj?.[code]))
    .map(([cy, obj]) => ({ cy, min: obj[code][0], max: obj[code][1] }));
  let fromSede = sede;
  if (!rows.length && sede !== 'Lima') {
    const fallback = getCepreCutoffs(cepreData, code, 'Lima');
    rows = fallback.rows;
    fromSede = 'Lima';
  }
  if (!rows.length) {
    return { rows: [], lo: null, avg: null, hi: null, top: null, fromSede };
  }
  const mins = rows.map((r) => r.min);
  const maxs = rows.map((r) => r.max);
  return {
    rows,
    lo: Math.min(...mins),
    avg: mins.reduce((a, b) => a + b, 0) / mins.length,
    hi: Math.max(...mins),
    top: Math.max(...maxs),
    fromSede,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Admisión Ordinario Engine                                               */
/* -------------------------------------------------------------------------- */

export function computeOrdinario({ mode = 'scores', scores = [], questionInputs = [], rules }) {
  const exams = rules?.ordinario?.exams || [
    { id: 'aptitud_humanidades', questions: 100, correct: 6, wrong: -1.2, maxScore: 600 },
    { id: 'matematica', questions: 40, correct: 15, wrong: -3, maxScore: 600 },
    { id: 'fisica_quimica', questions: 40, correct: 15, wrong: -3, maxScore: 600 },
  ];

  const examScores = [null, null, null];
  const errors = [null, null, null];

  if (mode === 'questions') {
    exams.forEach((ex, idx) => {
      const inp = questionInputs[idx] || {};
      const c = inp.correct;
      const w = inp.wrong;
      const hasAny =
        (typeof c === 'number' && Number.isFinite(c)) ||
        (typeof w === 'number' && Number.isFinite(w));
      if (!hasAny) return;
      const cc = typeof c === 'number' && Number.isFinite(c) ? c : 0;
      const ww = typeof w === 'number' && Number.isFinite(w) ? w : 0;
      if (cc < 0 || ww < 0 || cc + ww > ex.questions) {
        errors[idx] = `Máximo ${ex.questions} preguntas en ${ex.name || ex.id}`;
        return;
      }
      examScores[idx] = clamp(cc * ex.correct + ww * ex.wrong, 0, ex.maxScore);
    });
  } else {
    for (let i = 0; i < 3; i++) {
      const v = scores[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < 0 || v > 600) {
          errors[i] = 'Puntaje válido entre 0 y 600';
        } else {
          examScores[i] = v;
        }
      }
    }
  }

  const validScores = examScores.filter((v) => v !== null);
  const enteredCount = validScores.length;
  const totalEntered = validScores.reduce((a, b) => a + b, 0);
  const projected1800 = enteredCount > 0 ? clamp((totalEntered / enteredCount) * 3, 0, 1800) : null;

  return {
    examScores,
    errors,
    enteredCount,
    remainingCount: 3 - enteredCount,
    totalEntered: enteredCount > 0 ? totalEntered : null,
    projected1800,
    score20: enteredCount === 3 ? totalEntered / 90 : null,
    projected20: projected1800 !== null ? projected1800 / 90 : null,
  };
}

export function forecastOrdinarioCutoffs(ordinarioData, code) {
  const cycles = ordinarioData?.cycles || [];
  const rows = [];
  for (const cy of cycles) {
    const rec = ordinarioData?.data?.[cy]?.[code];
    if (rec && typeof rec.minRaw === 'number') {
      rows.push({ cy, ...rec });
    }
  }
  if (!rows.length) {
    return { rows: [], loRaw: null, avgRaw: null, hiRaw: null, metaRaw: null, lowBand: null, highBand: null, lo20: null, avg20: null, hi20: null, meta20: null };
  }

  const mins = rows.map((r) => r.minRaw);
  const maxs = rows.map((r) => r.maxRaw);
  const n = mins.length;
  const loRaw = Math.min(...mins);
  const hiRaw = Math.max(...mins);
  const topRaw = Math.max(...maxs);
  const latestRaw = mins[n - 1];

  // Weighted average (weights 1..n)
  let wSum = 0;
  let wDen = 0;
  for (let i = 0; i < n; i++) {
    const w = i + 1;
    wSum += mins[i] * w;
    wDen += w;
  }
  const weighted = wSum / wDen;

  // OLS linear forecast at x = n
  let linearForecast = weighted;
  if (n >= 2) {
    const xMean = (n - 1) / 2;
    const yMean = mins.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - xMean) * (mins[i] - yMean);
      den += (i - xMean) ** 2;
    }
    const slope = den > 0 ? num / den : 0;
    const intercept = yMean - slope * xMean;
    linearForecast = intercept + slope * n;
  }

  const projected = clamp(0.58 * weighted + 0.42 * linearForecast, 0, 1800);
  const sd =
    n >= 2
      ? Math.sqrt(
          mins.reduce((s, y) => s + (y - mins.reduce((a, b) => a + b, 0) / n) ** 2, 0) / (n - 1)
        )
      : 70;
  const trend = n >= 2 ? (latestRaw - mins[0]) / (n - 1) : 0;
  const lowBand = clamp(projected + 0.2 * sd, 0, 1800);
  const highBand = clamp(projected + 0.75 * sd, 0, 1800);
  const metaRaw = clamp(highBand + clamp(Math.max(0, trend) * 0.75 + sd * 0.28, 35, 95), 0, 1800);

  return {
    rows,
    loRaw,
    latestRaw,
    hiRaw,
    topRaw,
    metaRaw,
    lowBand,
    highBand,
    lo20: loRaw / 90,
    latest20: latestRaw / 90,
    hi20: hiRaw / 90,
    meta20: metaRaw / 90,
    top20: topRaw / 90,
  };
}

export function solveOrdinarioNeeded(totalEntered, remainingCount, targetRaw) {
  if (targetRaw == null || !Number.isFinite(targetRaw)) return null;
  if (remainingCount <= 0) {
    const diff = totalEntered - targetRaw;
    return { status: diff >= 0 ? 'already' : 'finished_below', perExam: null, remaining: 0 };
  }
  const entered = totalEntered || 0;
  const perExam = Math.ceil((targetRaw - entered) / remainingCount);
  if (perExam <= 0) return { status: 'already', perExam: 0, remaining: remainingCount };
  if (perExam > 600) return { status: 'unreachable', perExam, remaining: remainingCount };
  return { status: 'ok', perExam, remaining: remainingCount };
}

/* -------------------------------------------------------------------------- */
/* 3. IEN UNI Engine                                                          */
/* -------------------------------------------------------------------------- */

export function computeIen({
  mode = 'questions',
  presetId = 'uniforme',
  blockInputs = {},
  directValue = null,
  directScale = 600,
  rules,
}) {
  const ienRules = rules?.ien;
  const preset = ienRules?.scoringPresets?.[presetId] || ienRules?.scoringPresets?.uniforme;
  const maxScore = ienRules?.maxScore || 600;
  const divisor = ienRules?.vigesimalDivisor || 30;

  if (mode === 'direct') {
    if (directValue == null || !Number.isFinite(directValue)) {
      return { score600: null, score20: null, hasInput: false, errors: [], blockResults: [] };
    }
    const maxAllowed = directScale === 20 ? 20 : maxScore;
    if (directValue < 0 || directValue > maxAllowed) {
      return {
        score600: null,
        score20: null,
        hasInput: true,
        errors: [`Ingresa un puntaje entre 0 y ${maxAllowed}`],
        blockResults: [],
      };
    }
    const score600 = directScale === 20 ? directValue * divisor : directValue;
    return {
      score600,
      score20: score600 / divisor,
      hasInput: true,
      errors: [],
      blockResults: [],
    };
  }

  const blocks = preset?.blocks || [];
  let rawTotal = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalBlank = 0;
  let anyEntered = false;
  const errors = [];
  const blockResults = [];

  for (const blk of blocks) {
    const inp = blockInputs[blk.id] || {};
    const hasC = typeof inp.correct === 'number' && Number.isFinite(inp.correct);
    const hasW = typeof inp.wrong === 'number' && Number.isFinite(inp.wrong);
    if (hasC || hasW) anyEntered = true;
    const c = hasC ? inp.correct : 0;
    const w = hasW ? inp.wrong : 0;

    if (c < 0 || w < 0 || c + w > blk.questions) {
      errors.push(`${blk.name}: correctas + incorrectas no puede superar ${blk.questions}.`);
    }
    const blank = Math.max(0, blk.questions - c - w);
    const pts = c * blk.correct + w * blk.wrong;
    rawTotal += pts;
    totalCorrect += c;
    totalWrong += w;
    totalBlank += blank;
    blockResults.push({
      id: blk.id,
      name: blk.name,
      correct: c,
      wrong: w,
      blank,
      maxQuestions: blk.questions,
      score: pts,
      maxScore: blk.maxScore,
    });
  }

  if (!anyEntered) {
    return {
      score600: null,
      score20: null,
      hasInput: false,
      errors: [],
      blockResults,
      totalCorrect: 0,
      totalWrong: 0,
      totalBlank: 60,
    };
  }

  const clamped600 = clamp(rawTotal, 0, maxScore);
  return {
    score600: errors.length ? null : clamped600,
    rawUnclamped: rawTotal,
    score20: errors.length ? null : clamped600 / divisor,
    hasInput: true,
    errors,
    blockResults,
    totalCorrect,
    totalWrong,
    totalBlank,
  };
}

export function computeIenPercentile(score600, histogram) {
  if (score600 == null || !Number.isFinite(score600) || !Array.isArray(histogram) || !histogram.length) {
    return null;
  }
  const total = histogram.reduce((s, b) => s + (b.count || 0), 0);
  if (!total) return null;
  let below = 0;
  for (const bin of histogram) {
    if (score600 >= bin.to) {
      below += bin.count;
    } else if (score600 > bin.from) {
      const span = bin.to - bin.from;
      const frac = span > 0 ? (score600 - bin.from) / span : 0;
      below += bin.count * frac;
    }
  }
  return clamp((below / total) * 100, 0, 100);
}

export function getIenCutoffs(ienData, code, scope = 'general') {
  const cycles = ienData?.cycles || [];
  let activeScope = scope;
  const extract = (sc) => {
    const out = [];
    for (const cy of cycles) {
      const rec = ienData?.data?.[cy]?.[code]?.[sc];
      if (rec) out.push({ cy, ...rec });
    }
    return out;
  };

  let rows = extract(scope);
  let usedFallbackScope = false;
  if (!rows.length && scope !== 'general') {
    rows = extract('general');
    activeScope = 'general';
    usedFallbackScope = rows.length > 0;
  }

  const vacancies = ienData?.vacancies2027?.[code] || { lima: 0, regiones: 0, beca18: 0 };
  if (!rows.length) {
    return {
      rows: [],
      lo: null,
      avg: null,
      hi: null,
      top: null,
      vacancies,
      activeScope,
      usedFallbackScope,
    };
  }
  const mins = rows.map((r) => r.min20);
  const maxs = rows.map((r) => r.max20);
  return {
    rows,
    lo: Math.min(...mins),
    avg: mins.reduce((a, b) => a + b, 0) / mins.length,
    hi: Math.max(...mins),
    top: Math.max(...maxs),
    vacancies,
    activeScope,
    usedFallbackScope,
  };
}

export function solveIenNeeded(currentScore600, target20, pointsPerCorrect = 10) {
  if (target20 == null || !Number.isFinite(target20)) return null;
  const target600 = target20 * 30;
  const current = currentScore600 || 0;
  const diff600 = target600 - current;
  if (diff600 <= 0) {
    return { reached: true, delta600: 0, delta20: 0, extraQuestions: 0, target600 };
  }
  return {
    reached: false,
    delta600: diff600,
    delta20: diff600 / 30,
    extraQuestions: Math.ceil(diff600 / pointsPerCorrect),
    target600,
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Shared Status, Reach & Gauge Helpers                                    */
/* -------------------------------------------------------------------------- */

export function evaluateStatus(score, lo, avg, hi) {
  if (score == null || !Number.isFinite(score) || avg == null || lo == null || hi == null) {
    return { key: 'none', label: 'Sin notas', tone: 'neutral', delta: null };
  }
  if (score >= hi) {
    return { key: 'safe', label: 'Sobre el máximo histórico', tone: 'good', delta: score - hi };
  }
  if (score >= avg) {
    return { key: 'above_avg', label: 'En zona de ingreso', tone: 'good', delta: score - avg };
  }
  if (score >= lo) {
    return { key: 'border', label: 'En el límite (≥ mínimo)', tone: 'warn', delta: score - avg };
  }
  return { key: 'below', label: `A ${(lo - score).toFixed(2)} del mínimo`, tone: 'bad', delta: score - lo };
}

export function computeCareerReach({ score20, careers, getStatsForCode, nearMargin = 0.6 }) {
  if (score20 == null || !Number.isFinite(score20)) {
    return { reachable: [], near: [], rows: [] };
  }
  const reachable = [];
  const near = [];
  const rows = [];

  for (const c of careers) {
    const st = getStatsForCode(c.code);
    if (!st || st.avg == null) {
      rows.push({ ...c, lo: null, avg: null, hi: null, top: null, status: 'nodata', diffAvg: null });
      continue;
    }
    const diffAvg = score20 - st.avg;
    let status = 'below';
    if (score20 >= st.hi) status = 'safe';
    else if (score20 >= st.avg) status = 'above_avg';
    else if (score20 >= st.lo) status = 'border';

    if (score20 >= st.avg) {
      reachable.push({ ...c, avg: st.avg, lo: st.lo, hi: st.hi, diff: diffAvg });
    } else if (st.avg - score20 <= nearMargin) {
      near.push({ ...c, avg: st.avg, lo: st.lo, hi: st.hi, diff: st.avg - score20 });
    }
    rows.push({ ...c, lo: st.lo, avg: st.avg, hi: st.hi, top: st.top, status, diffAvg });
  }

  reachable.sort((a, b) => b.avg - a.avg);
  near.sort((a, b) => a.diff - b.diff);
  return { reachable, near, rows };
}

export function computeGaugeMetrics({ score, projected, lo, avg, hi }) {
  const vals = [lo, avg, hi, score, projected].filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!vals.length) {
    return { minTick: 8, maxTick: 20, bandLeft: 0, bandWidth: 0, avgPct: null, scorePct: null, projPct: null };
  }
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const minTick = Math.max(0, Math.floor(rawMin - 1));
  const maxTick = Math.min(20, Math.ceil(rawMax + 1));
  const span = Math.max(1, maxTick - minTick);
  const pct = (v) => clamp(((v - minTick) / span) * 100, 0, 100);

  const bandLeft = lo != null ? pct(lo) : 0;
  const bandRight = hi != null ? pct(hi) : bandLeft;

  return {
    minTick,
    maxTick,
    bandLeft,
    bandWidth: Math.max(0, bandRight - bandLeft),
    avgPct: avg != null ? pct(avg) : null,
    scorePct: score != null ? pct(score) : null,
    projPct: projected != null ? pct(projected) : null,
  };
}
