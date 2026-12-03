import {
  VOCATIONAL_CODES,
  CEPRE_GENERAL_EVALS,
  CEPRE_VOC_EVALS,
  CEPRE_ALL_EVALS,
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
} from './calc-engine.js';

const STORAGE_KEY = 'simulador-uni-v1';

const CATEGORY_LABELS = {
  all: 'Todos',
  oficial: 'Oficial UNI',
  saco_oliveros: 'Saco Oliveros',
  academias: 'Otras academias',
  simulacros: 'Simulacros',
  compilaciones: 'Compilaciones',
};

const TYPE_LABELS = {
  examen: 'Examen',
  solucionario: 'Solucionario',
  ambos: 'Claves / Ambos',
  simulacro: 'Simulacro',
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmt = (n, d = 2) => (n == null || !Number.isFinite(n) ? '—' : n.toFixed(d));

function defaultState() {
  return {
    theme: 'dark',
    tab: 'ien',
    career: 'C1',
    targetKey: 'avg',
    ien: {
      mode: 'questions',
      presetId: 'uniforme',
      scope: 'general',
      directScale: 600,
      directValue: null,
      blocks: {
        aptitud_humanidades: { correct: null, wrong: null },
        fisica_quimica: { correct: null, wrong: null },
        matematica: { correct: null, wrong: null },
      },
    },
    ordinario: {
      mode: 'scores',
      scores: [null, null, null],
      questions: [
        { correct: null, wrong: null },
        { correct: null, wrong: null },
        { correct: null, wrong: null },
      ],
    },
    cepre: {
      sede: 'Lima',
      scale: 150,
      values: new Array(17).fill(null),
    },
    examsFilter: {
      query: '',
      category: 'all',
      year: 'all',
      type: 'all',
    },
    predictor: {
      tier: 'fijo',
      course: 'all',
      query: '',
      doneDays: [],
      probFilter: 'all',
      probSearch: '',
      showAllSolutions: false,
      probAnswers: {},
      archCourse: 'all',
      archSearch: '',
    },
    compSearch: '',
  };
}

let state = defaultState();
let DATA = null;

function typesetMath(el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  } catch {
    // Ignore KaTeX edge errors
  }
}

function loadSavedState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (raw.theme === 'light' || raw.theme === 'dark') state.theme = raw.theme;
    if (['ien', 'ordinario', 'cepre', 'examenes', 'predictor'].includes(raw.tab)) state.tab = raw.tab;
    if (typeof raw.career === 'string') state.career = raw.career;
    if (['lo', 'avg', 'hi'].includes(raw.targetKey)) state.targetKey = raw.targetKey;
    if (raw.ien) state.ien = { ...state.ien, ...raw.ien, blocks: { ...state.ien.blocks, ...(raw.ien.blocks || {}) } };
    if (raw.ordinario) state.ordinario = { ...state.ordinario, ...raw.ordinario };
    if (raw.cepre) {
      state.cepre = { ...state.cepre, ...raw.cepre };
      if (!Array.isArray(state.cepre.values) || state.cepre.values.length !== 17) {
        state.cepre.values = new Array(17).fill(null);
      }
    }
    if (raw.predictor) {
      state.predictor = {
        ...state.predictor,
        ...raw.predictor,
        doneDays: Array.isArray(raw.predictor.doneDays) ? raw.predictor.doneDays : [],
        probAnswers: raw.predictor.probAnswers && typeof raw.predictor.probAnswers === 'object' ? raw.predictor.probAnswers : {},
      };
    }
  } catch {
    // Ignore private mode storage errors
  }
  const hashTab = location.hash.replace('#', '');
  if (['ien', 'ordinario', 'cepre', 'examenes', 'predictor'].includes(hashTab)) {
    state.tab = hashTab;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      theme: state.theme,
      tab: state.tab,
      career: state.career,
      targetKey: state.targetKey,
      ien: state.ien,
      ordinario: state.ordinario,
      cepre: state.cepre,
      predictor: {
        doneDays: state.predictor.doneDays,
        probAnswers: state.predictor.probAnswers,
      },
    }));
  } catch {
    // Ignore private mode storage errors
  }
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  $('#theme-icon').textContent = state.theme === 'dark' ? '☀' : '☾';
}

async function loadAllData() {
  const files = [
    'careers.json',
    'cepre_cutoffs.json',
    'ordinario_cutoffs.json',
    'ien_cutoffs.json',
    'ien_rules.json',
    'ien_exams.json',
    'pattern_predictions.json',
    'modality_correlations.json',
    'predicted_problems.json',
  ];
  const results = await Promise.all(
    files.map((f) => fetch(`./data/${f}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} en ./data/${f}`);
      return r.json();
    }))
  );
  DATA = {
    careers: results[0],
    cepre: results[1],
    ordinario: results[2],
    ien: results[3],
    rules: results[4],
    exams: results[5],
    patterns: results[6],
    correlations: results[7],
    predicted: results[8],
  };
}

function populateCareerSelect() {
  const sel = $('#career-select');
  const groups = new Map();
  for (const c of DATA.careers) {
    if (!groups.has(c.faculty)) groups.set(c.faculty, { name: c.facultyName, items: [] });
    groups.get(c.faculty).items.push(c);
  }
  sel.innerHTML = [...groups.entries()]
    .map(
      ([fac, grp]) =>
        `<optgroup label="${esc(fac)} — ${esc(grp.name)}">${grp.items
          .map((c) => `<option value="${esc(c.code)}">${esc(c.name)}</option>`)
          .join('')}</optgroup>`
    )
    .join('');

  if (!DATA.careers.some((c) => c.code === state.career)) {
    state.career = 'C1';
  }
  sel.value = state.career;
}

function populateIenPresets() {
  const sel = $('#ien-preset');
  const presets = Object.values(DATA.rules.ien.scoringPresets);
  sel.innerHTML = presets.map((p) => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('');
  sel.value = state.ien.presetId;
  $('#ien-preset-desc').textContent = DATA.rules.ien.scoringPresets[state.ien.presetId]?.description || '';
}

function renderIenBlocks() {
  const preset = DATA.rules.ien.scoringPresets[state.ien.presetId] || DATA.rules.ien.scoringPresets.uniforme;
  const uniformeBlocks = DATA.rules.ien.scoringPresets.uniforme.blocks;
  const wrap = $('#ien-blocks');
  wrap.innerHTML = preset.blocks
    .map((blk, i) => {
      const inp = state.ien.blocks[blk.id] || { correct: null, wrong: null };
      const c = typeof inp.correct === 'number' ? inp.correct : '';
      const w = typeof inp.wrong === 'number' ? inp.wrong : '';
      const cc = typeof inp.correct === 'number' ? inp.correct : 0;
      const ww = typeof inp.wrong === 'number' ? inp.wrong : 0;
      const blank = Math.max(0, blk.questions - cc - ww);
      const courses = uniformeBlocks[i]?.courses || [];
      return `
        <div class="eval-card" data-ien-block="${esc(blk.id)}">
          <div class="eval-top">
            <span class="eval-title">${esc(blk.name)}</span>
            <span class="eval-meta">${blk.questions} preg · +${blk.correct.toFixed(2).replace(/\.00$/, '')} / ${blk.wrong.toFixed(2).replace(/\.00$/, '')} · máx ${blk.maxScore}</span>
          </div>
          <div class="ien-inputs-grid">
            <label class="mini-field">
              <span>Correctas</span>
              <input type="number" class="num-input" data-ien-field="correct" data-block="${esc(blk.id)}" min="0" max="${blk.questions}" step="1" value="${esc(c)}" placeholder="0" />
            </label>
            <label class="mini-field">
              <span>Incorrectas</span>
              <input type="number" class="num-input" data-ien-field="wrong" data-block="${esc(blk.id)}" min="0" max="${blk.questions}" step="1" value="${esc(w)}" placeholder="0" />
            </label>
            <div class="blank-chip" data-blank-for="${esc(blk.id)}">En blanco: ${blank}</div>
          </div>
          ${courses.length ? `<div class="courses-tags">${courses.map((co) => `<span class="course-tag">${esc(co.name)} (${co.questions})</span>`).join('')}</div>` : ''}
        </div>
      `;
    })
    .join('');

  $('#ien-questions-box').hidden = state.ien.mode !== 'questions';
  $('#ien-direct-box').hidden = state.ien.mode !== 'direct';
  $$('[data-ien-mode]').forEach((b) => {
    const active = b.dataset.ienMode === state.ien.mode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
  $$('[data-ien-scale]').forEach((b) => {
    const active = Number(b.dataset.ienScale) === state.ien.directScale;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
  $('#ien-direct-input').value = state.ien.directValue ?? '';
  $('#ien-direct-input').max = state.ien.directScale === 20 ? 20 : 600;
}

function renderOrdinarioRows() {
  const exams = DATA.rules.ordinario.exams;
  const wrap = $('#ord-rows');
  if (state.ordinario.mode === 'scores') {
    wrap.innerHTML = exams
      .map((ex, idx) => {
        const val = state.ordinario.scores[idx] ?? '';
        return `
          <div class="eval-card">
            <div class="row-inline">
              <div>
                <div class="eval-title">${esc(ex.order)} · ${esc(ex.name)}</div>
                <div class="eval-meta">${ex.questions} preguntas · máx ${ex.maxScore} pts</div>
              </div>
              <input type="number" class="num-input" data-ord-score="${idx}" min="0" max="600" step="0.1" value="${esc(val)}" placeholder="0–600" />
            </div>
          </div>
        `;
      })
      .join('');
  } else {
    wrap.innerHTML = exams
      .map((ex, idx) => {
        const q = state.ordinario.questions[idx] || {};
        const c = q.correct ?? '';
        const w = q.wrong ?? '';
        const blank = Math.max(0, ex.questions - (q.correct || 0) - (q.wrong || 0));
        return `
          <div class="eval-card">
            <div class="eval-top">
              <span class="eval-title">${esc(ex.order)} · ${esc(ex.name)}</span>
              <span class="eval-meta">${ex.questions} preg · +${ex.correct} / ${ex.wrong}</span>
            </div>
            <div class="ien-inputs-grid">
              <label class="mini-field">
                <span>Correctas</span>
                <input type="number" class="num-input" data-ord-q="correct" data-idx="${idx}" min="0" max="${ex.questions}" step="1" value="${esc(c)}" placeholder="0" />
              </label>
              <label class="mini-field">
                <span>Incorrectas</span>
                <input type="number" class="num-input" data-ord-q="wrong" data-idx="${idx}" min="0" max="${ex.questions}" step="1" value="${esc(w)}" placeholder="0" />
              </label>
              <div class="blank-chip">En blanco: ${blank}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  $$('[data-ord-mode]').forEach((b) => {
    const active = b.dataset.ordMode === state.ordinario.mode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
}

function renderCepreRows(dropIndex, vocDropIndex) {
  const scale = state.cepre.scale;
  const toDisplay = (v150, maxRaw) => {
    if (v150 == null || !Number.isFinite(v150)) return '';
    const raw = scale === 20 && maxRaw === 150 ? v150 / 7.5 : v150;
    return Number(raw.toFixed(2));
  };

  $('#cepre-rows').innerHTML = CEPRE_GENERAL_EVALS.map((ev, idx) => {
    const isDrop = dropIndex === idx;
    const maxDisplay = scale === 20 ? 20 : 150;
    return `
      <div class="eval-card ${isDrop ? 'is-dropped' : ''}">
        <div class="row-inline">
          <div>
            <div class="eval-title">
              ${esc(ev.label)}
              ${isDrop ? '<span class="drop-pill">No cuenta (más baja)</span>' : ''}
            </div>
            <div class="eval-meta">×${ev.weight} · ${esc(ev.date)}</div>
          </div>
          <input type="number" class="num-input" data-cepre-idx="${idx}" min="0" max="${maxDisplay}" step="0.01" value="${esc(toDisplay(state.cepre.values[idx], ev.max))}" placeholder="/ ${maxDisplay}" />
        </div>
      </div>
    `;
  }).join('');

  const isVoc = VOCATIONAL_CODES.has(state.career);
  $('#cepre-voc-box').hidden = !isVoc;
  if (isVoc) {
    $('#cepre-voc-rows').innerHTML = CEPRE_VOC_EVALS.map((ev, offset) => {
      const idx = 10 + offset;
      const isDrop = vocDropIndex === idx;
      return `
        <div class="eval-card ${isDrop ? 'is-dropped' : ''}">
          <div class="row-inline">
            <div>
              <div class="eval-title">
                ${esc(ev.label)}
                ${isDrop ? '<span class="drop-pill">No cuenta (más baja)</span>' : ''}
              </div>
              <div class="eval-meta">×${ev.weight} · máx ${ev.max}</div>
            </div>
            <input type="number" class="num-input" data-cepre-idx="${idx}" min="0" max="${ev.max}" step="0.01" value="${esc(toDisplay(state.cepre.values[idx], ev.max))}" placeholder="/ ${ev.max}" />
          </div>
        </div>
      `;
    }).join('');
  }

  $$('[data-cepre-scale]').forEach((b) => {
    const active = Number(b.dataset.cepreScale) === state.cepre.scale;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
}

function renderScopeSegmented() {
  const seg = $('#scope-seg');
  if (state.tab === 'ien') {
    const opts = [
      { id: 'general', label: 'Todos' },
      { id: 'lima', label: 'LM+C' },
      { id: 'regiones', label: 'Regiones' },
    ];
    seg.hidden = false;
    seg.innerHTML = opts
      .map(
        (o) =>
          `<button type="button" class="seg-btn ${state.ien.scope === o.id ? 'is-active' : ''}" data-scope-val="${o.id}" aria-pressed="${state.ien.scope === o.id}">${o.label}</button>`
      )
      .join('');
  } else if (state.tab === 'cepre') {
    const opts = ['Lima', 'Juliaca'];
    seg.hidden = false;
    seg.innerHTML = opts
      .map(
        (s) =>
          `<button type="button" class="seg-btn ${state.cepre.sede === s ? 'is-active' : ''}" data-scope-val="${s}" aria-pressed="${state.cepre.sede === s}">${s}</button>`
      )
      .join('');
  } else {
    seg.hidden = true;
    seg.innerHTML = '';
  }
}

function renderGauge({ score, projected, lo, avg, hi }) {
  const g = computeGaugeMetrics({ score, projected, lo, avg, hi });
  $('#gauge-min-tick').textContent = g.minTick;
  $('#gauge-mid-tick').textContent = Math.round((g.minTick + g.maxTick) / 2);
  $('#gauge-max-tick').textContent = g.maxTick;

  const band = $('#gauge-band');
  band.style.left = `${g.bandLeft}%`;
  band.style.width = `${g.bandWidth}%`;

  const avgEl = $('#gauge-avg');
  avgEl.hidden = g.avgPct == null;
  if (g.avgPct != null) avgEl.style.left = `${g.avgPct}%`;

  const curEl = $('#gauge-cur');
  curEl.hidden = g.scorePct == null;
  if (g.scorePct != null) curEl.style.left = `${g.scorePct}%`;

  const projEl = $('#gauge-proj');
  projEl.hidden = g.projPct == null;
  if (g.projPct != null) projEl.style.left = `${g.projPct}%`;
}

function renderHistTable(rows, score20, mode) {
  const body = $('#hist-body');
  if (!rows.length) {
    body.innerHTML = `<p class="muted-sm">Sin datos históricos publicados para esta especialidad en esta modalidad.</p>`;
    return;
  }
  const scaleMin = 8;
  const scaleMax = 20;
  const toPct = (v) => Math.max(0, Math.min(100, ((v - scaleMin) / (scaleMax - scaleMin)) * 100));

  body.innerHTML = `
    <table class="hist-table">
      <thead>
        <tr>
          <th>Ciclo</th>
          <th>Mín.</th>
          <th>Máx.</th>
          ${mode === 'ien' ? '<th>Ing.</th>' : mode === 'ordinario' ? '<th>Vac.</th>' : ''}
          <th class="range-cell">Rango (/20)</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map((r) => {
            const minV = mode === 'cepre' ? r.min : r.min20;
            const maxV = mode === 'cepre' ? r.max : r.max20;
            const left = toPct(minV);
            const width = Math.max(2, toPct(maxV) - left);
            const dot = score20 != null ? `<span class="mini-range-dot" style="left:${toPct(score20)}%"></span>` : '';
            const extra =
              mode === 'ien'
                ? `<td>${r.admitted ?? '—'}</td>`
                : mode === 'ordinario'
                  ? `<td>${r.capacity ?? '—'}</td>`
                  : '';
            return `
              <tr>
                <td>${esc(r.cy)}</td>
                <td>${fmt(minV, 2)}</td>
                <td>${fmt(maxV, 2)}</td>
                ${extra}
                <td class="range-cell">
                  <div class="mini-range">
                    <div class="mini-range-fill" style="left:${left}%;width:${width}%"></div>
                    ${dot}
                  </div>
                </td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  `;
}

function renderIenSimulacroHistogram(userScore600) {
  const card = $('#ien-sim-card');
  if (state.tab !== 'ien') {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  const sim = DATA.ien.simulacro2027_1;
  const bins = sim.histogram || [];
  const maxCount = Math.max(...bins.map((b) => b.count), 1);

  $('#sim-dist-chart').innerHTML = bins
    .map((b) => {
      const hPct = Math.max(4, Math.round((b.count / maxCount) * 100));
      const isUser = userScore600 != null && userScore600 >= b.from && (userScore600 < b.to || (b.to === 600 && userScore600 === 600));
      return `
        <div class="hist-bar-col" title="${b.from}–${b.to} pts: ${b.count} postulantes">
          <div class="hist-bar ${isUser ? 'is-user' : ''}" style="height:${hPct}%"></div>
        </div>
      `;
    })
    .join('');

  const m = sim.morning.stats;
  $('#sim-dist-stats').innerHTML = `
    <div class="mini-stat"><span>Media</span><strong>${fmt(m.media, 1)}</strong></div>
    <div class="mini-stat"><span>Mediana</span><strong>${fmt(m.mediana, 1)}</strong></div>
    <div class="mini-stat"><span>Percentil 75</span><strong>${fmt(m.p75, 1)}</strong></div>
    <div class="mini-stat"><span>Percentil 90</span><strong>${fmt(m.p90, 1)}</strong></div>
  `;
}

function renderReachAndComparator(score20, getStatsFn) {
  const reachCard = $('#reach-card');
  const { reachable, near, rows } = computeCareerReach({
    score20,
    careers: DATA.careers,
    getStatsForCode: getStatsFn,
  });

  if (score20 == null || !Number.isFinite(score20)) {
    reachCard.hidden = true;
  } else {
    reachCard.hidden = false;
    $('#reach-summary').textContent = `Con ${fmt(score20, 2)} / 20 alcanzas el corte promedio de ${reachable.length} de ${DATA.careers.length} carreras.`;
    $('#reach-ok').innerHTML = reachable.length
      ? reachable
          .slice(0, 12)
          .map(
            (c) =>
              `<button type="button" class="career-chip" data-pick-career="${esc(c.code)}">${esc(c.name)} <span>+${fmt(c.diff, 2)}</span></button>`
          )
          .join('') + (reachable.length > 12 ? `<span class="pill-info">+${reachable.length - 12} más</span>` : '')
      : `<span class="muted-sm">Aún no superas el promedio histórico de ninguna especialidad.</span>`;

    $('#reach-near-wrap').hidden = !near.length;
    $('#reach-near').innerHTML = near
      .map(
        (c) =>
          `<button type="button" class="career-chip" data-pick-career="${esc(c.code)}">${esc(c.name)} <span>-${fmt(c.diff, 2)}</span></button>`
      )
      .join('');
  }

  // Comparator table
  const q = state.compSearch.trim().toLowerCase();
  const filtered = rows.filter(
    (r) => !q || r.name.toLowerCase().includes(q) || r.faculty.toLowerCase().includes(q)
  );

  $('#comp-extra-col').textContent =
    state.tab === 'ien' ? 'Vac. 2027-1' : state.tab === 'ordinario' ? 'Meta 2027-1' : 'Máx. hist.';

  $('#comp-tbody').innerHTML = filtered
    .map((r) => {
      const vac = DATA.ien.vacancies2027[r.code] || { lima: 0, regiones: 0, beca18: 0 };
      const vacTotal = vac.lima + vac.regiones + vac.beca18;
      let extraCell = '—';
      if (state.tab === 'ien') extraCell = vacTotal > 0 ? `${vacTotal}` : '0';
      else if (state.tab === 'ordinario') {
        const f = forecastOrdinarioCutoffs(DATA.ordinario, r.code);
        extraCell = f.meta20 != null ? fmt(f.meta20, 2) : '—';
      } else {
        extraCell = fmt(r.top, 2);
      }

      const badgeMap = {
        safe: ['Sobre máx.', 'is-good'],
        above_avg: ['En ingreso', 'is-good'],
        border: ['Al límite', 'is-warn'],
        below: ['Debajo', 'is-bad'],
        nodata: ['Sin datos', 'is-neutral'],
      };
      const [bText, bCls] = score20 != null ? badgeMap[r.status] || badgeMap.nodata : ['—', 'is-neutral'];

      return `
        <tr data-pick-career="${esc(r.code)}" class="${r.code === state.career ? 'is-selected' : ''}">
          <td><strong>${esc(r.name)}</strong></td>
          <td>${esc(r.faculty)}</td>
          <td class="num-col">${fmt(r.lo, 2)}</td>
          <td class="num-col">${fmt(r.avg, 2)}</td>
          <td class="num-col">${fmt(r.hi, 2)}</td>
          <td class="num-col">${extraCell}</td>
          <td><span class="status-badge ${bCls}">${bText}</span></td>
        </tr>
      `;
    })
    .join('');
}

function updateTargetsUI({ lo, avg, hi, loSub, avgSub, hiSub, loLabel = 'Mínimo', avgLabel = 'Promedio', hiLabel = 'Más alto' }) {
  $('#t-lo-label').textContent = loLabel;
  $('#t-avg-label').textContent = avgLabel;
  $('#t-hi-label').textContent = hiLabel;
  $('#t-lo-val').textContent = fmt(lo, 2);
  $('#t-avg-val').textContent = fmt(avg, 2);
  $('#t-hi-val').textContent = fmt(hi, 2);
  $('#t-lo-sub').textContent = loSub;
  $('#t-avg-sub').textContent = avgSub;
  $('#t-hi-sub').textContent = hiSub;

  $$('.target-card').forEach((b) => {
    const active = b.dataset.target === state.targetKey;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
}

function updateOutputAndLower() {
  const careerObj = DATA.careers.find((c) => c.code === state.career);
  renderScopeSegmented();

  if (state.tab === 'ien') {
    const res = computeIen({
      mode: state.ien.mode,
      presetId: state.ien.presetId,
      blockInputs: state.ien.blocks,
      directValue: state.ien.directValue,
      directScale: state.ien.directScale,
      rules: DATA.rules,
    });

    // Update blank chips & errors
    if (state.ien.mode === 'questions') {
      const preset = DATA.rules.ien.scoringPresets[state.ien.presetId];
      preset.blocks.forEach((blk) => {
        const inp = state.ien.blocks[blk.id] || {};
        const blankEl = $(`[data-blank-for="${blk.id}"]`);
        if (blankEl) blankEl.textContent = `En blanco: ${Math.max(0, blk.questions - (inp.correct || 0) - (inp.wrong || 0))}`;
      });
    }
    const errBox = $('#ien-errors');
    errBox.hidden = !res.errors.length;
    errBox.innerHTML = res.errors.map((e) => `<div>${esc(e)}</div>`).join('');

    const cut = getIenCutoffs(DATA.ien, state.career, state.ien.scope);
    const pct = computeIenPercentile(res.score600, DATA.ien.simulacro2027_1.histogram);

    $('#out-label').textContent = 'Nota IEN estimada';
    $('#out-score').textContent = fmt(res.score20, 2);
    $('#out-denom').textContent = '/ 20';
    $('#out-raw').textContent = res.score600 != null ? `${fmt(res.score600, 1)} / 600 pts` : '— / 600 pts';
    $('#out-progress').textContent =
      state.ien.mode === 'questions'
        ? `${(res.totalCorrect || 0) + (res.totalWrong || 0)} de 60 respondidas`
        : 'Modo puntaje directo';

    const status = evaluateStatus(res.score20, cut.lo, cut.avg, cut.hi);
    const stEl = $('#out-status');
    stEl.textContent = cut.rows.length ? status.label : 'Sin cortes IEN publicados';
    stEl.className = `status-badge is-${status.tone}`;

    const pctEl = $('#out-percentile');
    pctEl.hidden = pct == null;
    if (pct != null) {
      pctEl.textContent = `Superas al ${Math.round(pct)}% del Simulacro 2027-1`;
    }

    updateTargetsUI({
      lo: cut.lo,
      avg: cut.avg,
      hi: cut.hi,
      loSub: cut.lo != null ? `${Math.round(cut.lo * 30)} / 600` : '—',
      avgSub: cut.avg != null ? `${Math.round(cut.avg * 30)} / 600` : '—',
      hiSub: cut.hi != null ? `${Math.round(cut.hi * 30)} / 600` : '—',
    });
    renderGauge({ score: res.score20, projected: null, lo: cut.lo, avg: cut.avg, hi: cut.hi });

    const target20 = cut[state.targetKey] ?? cut.avg;
    const preset = DATA.rules.ien.scoringPresets[state.ien.presetId];
    const avgPtsPerQ = 600 / 60;
    const needed = solveIenNeeded(res.score600, target20, avgPtsPerQ);
    const callout = $('#out-callout-text');

    if (!cut.rows.length) {
      callout.innerHTML = `<strong>${esc(careerObj.name)}</strong> no registra ingresantes IEN en 2023-1–2025-1 (carrera nueva o sin vacantes IEN en esos ciclos).`;
    } else if (!needed) {
      callout.textContent = 'Selecciona una meta para estimar cuántos puntos necesitas.';
    } else if (res.score600 == null) {
      callout.innerHTML = `Para alcanzar la meta (${fmt(target20, 2)} / 20 · <strong>${Math.round(target20 * 30)} pts</strong>), necesitas aprox. <strong>${Math.ceil((target20 * 30) / (preset?.blocks?.[0]?.correct || 10))} respuestas correctas</strong> netas.`;
    } else if (needed.reached) {
      callout.innerHTML = `<strong>¡Meta superada!</strong> Estás ${fmt(res.score20 - target20, 2)} pts (/20) por encima de tu meta seleccionada.`;
    } else {
      callout.innerHTML = `Te faltan <strong>${fmt(needed.delta600, 1)} pts</strong> (${fmt(needed.delta20, 2)} / 20) — aprox. <strong>${needed.extraQuestions} aciertos más</strong> sin errores para alcanzar ${fmt(target20, 2)}.`;
    }

    // Vacancies strip
    const vacStrip = $('#ien-vacancies-strip');
    vacStrip.hidden = false;
    const v = cut.vacancies;
    $('#ien-vacancies-pills').innerHTML = `
      <span class="vac-pill">Lima Met./Callao: <b>${v.lima}</b></span>
      <span class="vac-pill">Regiones/Lima Prov.: <b>${v.regiones}</b></span>
      <span class="vac-pill">Beca 18: <b>${v.beca18}</b></span>
    `;

    $('#hist-title').textContent = `Cortes IEN · ${careerObj.name}`;
    $('#hist-subtitle').textContent = cut.usedFallbackScope
      ? 'Mostrando histórico global IEN (sin ingresantes filtrados en este ámbito)'
      : 'Microdatos oficiales UNI (datosabiertos.gob.pe, 2023-1 a 2025-1)';
    renderHistTable(cut.rows, res.score20, 'ien');
    renderIenSimulacroHistogram(res.score600);
    renderReachAndComparator(res.score20, (code) => getIenCutoffs(DATA.ien, code, state.ien.scope));
  } else if (state.tab === 'ordinario') {
    $('#ien-vacancies-strip').hidden = true;
    $('#out-percentile').hidden = true;
    const res = computeOrdinario({
      mode: state.ordinario.mode,
      scores: state.ordinario.scores,
      questionInputs: state.ordinario.questions,
      rules: DATA.rules,
    });
    const errList = res.errors.filter(Boolean);
    const errBox = $('#ord-errors');
    errBox.hidden = !errList.length;
    errBox.innerHTML = errList.map((e) => `<div>${esc(e)}</div>`).join('');

    const f = forecastOrdinarioCutoffs(DATA.ordinario, state.career);
    const display20 = res.score20 ?? res.projected20;
    const displayRaw = res.enteredCount === 3 ? res.totalEntered : res.projected1800;

    $('#out-label').textContent = res.enteredCount === 3 ? 'Puntaje total Ordinario' : 'Proyección Ordinario';
    $('#out-score').textContent = fmt(display20, 2);
    $('#out-denom').textContent = '/ 20';
    $('#out-raw').textContent = displayRaw != null ? `${fmt(displayRaw, 1)} / 1800 pts` : '— / 1800 pts';
    $('#out-progress').textContent = `${res.enteredCount} de 3 exámenes`;

    const status = evaluateStatus(display20, f.lo20, f.meta20, f.hi20);
    const stEl = $('#out-status');
    stEl.textContent = display20 != null ? status.label : 'Ingresa tus puntajes';
    stEl.className = `status-badge is-${status.tone}`;

    updateTargetsUI({
      lo: f.lo20,
      avg: f.meta20,
      hi: f.hi20,
      loLabel: 'Mínimo (2022-2)',
      avgLabel: 'Meta 2027-1',
      hiLabel: 'Más alto',
      loSub: f.loRaw != null ? `${Math.round(f.loRaw)} / 1800` : '—',
      avgSub: f.metaRaw != null ? `${Math.round(f.metaRaw)} / 1800` : '—',
      hiSub: f.hiRaw != null ? `${Math.round(f.hiRaw)} / 1800` : '—',
    });

    renderGauge({
      score: res.score20,
      projected: res.score20 == null ? res.projected20 : null,
      lo: f.lo20,
      avg: f.meta20,
      hi: f.hi20,
    });

    const targetRaw = state.targetKey === 'lo' ? f.loRaw : state.targetKey === 'hi' ? f.hiRaw : f.metaRaw;
    const need = solveOrdinarioNeeded(res.totalEntered, res.remainingCount, targetRaw);
    const callout = $('#out-callout-text');
    if (!need) {
      callout.textContent = 'Sin datos de referencia para esta carrera.';
    } else if (need.status === 'already') {
      callout.innerHTML = `<strong>¡Meta alcanzada!</strong> Ya superas los ${Math.round(targetRaw)} pts requeridos.`;
    } else if (need.status === 'unreachable') {
      callout.innerHTML = `Necesitarías <strong>${need.perExam} pts por prueba restante</strong> (supera el máximo de 600 pts por examen).`;
    } else if (need.status === 'finished_below') {
      callout.innerHTML = `Con ${fmt(res.totalEntered, 1)} pts quedaste a <strong>${fmt(targetRaw - res.totalEntered, 1)} pts</strong> de los ${Math.round(targetRaw)} pts.`;
    } else {
      callout.innerHTML = `En ${need.remaining === 1 ? 'el examen restante' : `cada uno de los ${need.remaining} exámenes restantes`} necesitas promediar <strong>${need.perExam} / 600 pts</strong>.`;
    }

    $('#hist-title').textContent = `Cortes Ordinario · ${careerObj.name}`;
    $('#hist-subtitle').textContent = 'Admisión Ordinario UNI 2022-2 a 2026-2 (escala /1800 → /20)';
    renderHistTable(f.rows, display20, 'ordinario');
    renderIenSimulacroHistogram(null);
    renderReachAndComparator(display20, (code) => {
      const fc = forecastOrdinarioCutoffs(DATA.ordinario, code);
      return { lo: fc.lo20, avg: fc.meta20, hi: fc.hi20, top: fc.top20 };
    });
  } else if (state.tab === 'cepre') {
    $('#ien-vacancies-strip').hidden = true;
    $('#out-percentile').hidden = true;
    const isVoc = VOCATIONAL_CODES.has(state.career);
    const res = computeCepre(state.cepre.values, isVoc);
    renderCepreRows(res.dropIndex, res.vocDropIndex);

    const cut = getCepreCutoffs(DATA.cepre, state.career, state.cepre.sede);
    $('#out-label').textContent = 'Ponderado CEPRE-UNI';
    $('#out-score').textContent = fmt(res.ponderado20, 2);
    $('#out-denom').textContent = '/ 20';
    $('#out-raw').textContent = isVoc && res.padScore != null
      ? `PAD ${Math.round(res.padScore)} / 3701`
      : res.score150 != null
        ? `${fmt(res.score150, 2)} / 150`
        : '— / 150';
    $('#out-progress').textContent = `${res.completedCount} de ${res.totalCount} evaluaciones`;

    const status = evaluateStatus(res.ponderado20, cut.lo, cut.avg, cut.hi);
    const stEl = $('#out-status');
    stEl.textContent = status.label;
    stEl.className = `status-badge is-${status.tone}`;

    updateTargetsUI({
      lo: cut.lo,
      avg: cut.avg,
      hi: cut.hi,
      loSub: cut.lo != null ? `${fmt(cut.lo * 7.5, 1)} / 150` : '—',
      avgSub: cut.avg != null ? `${fmt(cut.avg * 7.5, 1)} / 150` : '—',
      hiSub: cut.hi != null ? `${fmt(cut.hi * 7.5, 1)} / 150` : '—',
    });

    renderGauge({ score: res.ponderado20, projected: null, lo: cut.lo, avg: cut.avg, hi: cut.hi });

    const remainingIdx = CEPRE_ALL_EVALS
      .map((ev, i) => (state.cepre.values[i] == null && (isVoc || i < 10) ? i : -1))
      .filter((i) => i >= 0);
    const nextIdx = remainingIdx.length ? [remainingIdx[0]] : [];
    const target20 = cut[state.targetKey] ?? cut.avg;
    const needNext = solveCepreNeeded(state.cepre.values, nextIdx, target20, isVoc);
    const needAll = solveCepreNeeded(state.cepre.values, remainingIdx, target20, isVoc);
    const callout = $('#out-callout-text');

    if (!remainingIdx.length) {
      callout.innerHTML = res.ponderado20 >= target20
        ? `<strong>¡Meta cumplida!</strong> Cerraste con ${fmt(res.ponderado20, 2)} / 20.`
        : `Cerraste con ${fmt(res.ponderado20, 2)} / 20 (meta: ${fmt(target20, 2)}).`;
    } else if (needAll && !needAll.reachable) {
      callout.innerHTML = `Incluso con puntaje perfecto en las evaluaciones restantes no alcanzas ${fmt(target20, 2)}.`;
    } else if (needAll) {
      const nextEv = CEPRE_ALL_EVALS[nextIdx[0]];
      const uniStr = state.cepre.scale === 20
        ? `${fmt(needAll.fraction * 20, 2)} / 20`
        : `${fmt(needAll.fraction * 150, 1)} / 150`;
      const nextStr = needNext && needNext.reachable
        ? `En <strong>${esc(nextEv.label)}</strong>: ${fmt(needNext.fraction * (state.cepre.scale === 20 && nextEv.max === 150 ? 20 : nextEv.max), 1)}. `
        : '';
      callout.innerHTML = `${nextStr}Promediando <strong>${uniStr}</strong> en lo que falta llegas a ${fmt(target20, 2)}.`;
    }

    $('#hist-title').textContent = `Cortes CEPRE-UNI · ${careerObj.name} (${cut.fromSede})`;
    $('#hist-subtitle').textContent = cut.fromSede !== state.cepre.sede
      ? `Sin datos en ${state.cepre.sede}; mostrando referencia de Lima`
      : 'Cortes históricos CEPRE-UNI (escala /20)';
    renderHistTable(cut.rows, res.ponderado20, 'cepre');
    renderIenSimulacroHistogram(null);
    renderReachAndComparator(res.ponderado20, (code) => getCepreCutoffs(DATA.cepre, code, state.cepre.sede));
  }
}

function renderExamsArchive() {
  const exData = DATA.exams;
  $('#master-drive-link').href = exData.masterDriveUrl;
  $('#online-sim-link').href = exData.onlineSimulacroUrl;

  const ienRules = DATA.rules.ien;
  $('#ien-rules-cards').innerHTML = `
    <div class="card rule-card">
      <h3>Formato oficial IEN</h3>
      <p>${ienRules.totalQuestions} preguntas únicas en ${ienRules.durationMinutes / 60} horas. Escala máxima de ${ienRules.maxScore} pts (nota vigesimal = puntaje ÷ ${ienRules.vigesimalDivisor}).</p>
    </div>
    <div class="card rule-card">
      <h3>Distribución por áreas</h3>
      <p>Aptitud Académica y Humanidades (28 preg.) · Física y Química (16 preg.) · Matemática (16 preg.).</p>
    </div>
    <div class="card rule-card">
      <h3>Archivo histórico (${exData.count} docs)</h3>
      <p>Exámenes oficiales UNI (2007–2026), solucionarios Saco Oliveros/Pamer/Delta, simulacros ASEUNI y compilaciones.</p>
    </div>
  `;

  // Populate year dropdown once
  const yrSel = $('#exam-year');
  if (yrSel.options.length <= 1) {
    const years = [...new Set(exData.exams.map((e) => e.year).filter(Boolean))].sort((a, b) => b - a);
    yrSel.innerHTML = '<option value="all">Todos los años</option>' + years.map((y) => `<option value="${y}">${y}</option>`).join('');
  }

  // Category pills
  const counts = { all: exData.exams.length };
  for (const e of exData.exams) counts[e.category] = (counts[e.category] || 0) + 1;
  $('#exam-cats').innerHTML = Object.entries(CATEGORY_LABELS)
    .map(
      ([id, label]) =>
        `<button type="button" class="cat-pill ${state.examsFilter.category === id ? 'is-active' : ''}" data-exam-cat="${id}">${label} (${counts[id] || 0})</button>`
    )
    .join('');

  const q = state.examsFilter.query.trim().toLowerCase();
  const filtered = exData.exams.filter((e) => {
    if (state.examsFilter.category !== 'all' && e.category !== state.examsFilter.category) return false;
    if (state.examsFilter.year !== 'all' && String(e.year) !== state.examsFilter.year) return false;
    if (state.examsFilter.type !== 'all' && e.type !== state.examsFilter.type) return false;
    if (q) {
      const hay = `${e.title} ${e.subtitle} ${e.provider} ${e.cycle} ${e.year || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  $('#exams-grid').innerHTML = filtered.length
    ? filtered
        .map(
          (e) => `
          <article class="exam-item">
            <div>
              <div class="exam-badges">
                <span class="year-badge">${esc(e.cycle)}</span>
                <span class="type-badge">${esc(TYPE_LABELS[e.type] || e.type)}</span>
              </div>
              <h3>${esc(e.title)}</h3>
              <div class="exam-provider">${esc(e.provider)}${e.subtitle ? ` · ${esc(e.subtitle)}` : ''}</div>
            </div>
            <a class="exam-open" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Abrir PDF / Drive →</a>
          </article>
        `
        )
        .join('')
    : `<div class="card"><p class="muted-sm">No se encontraron documentos con los filtros actuales.</p></div>`;
}

function renderPredictorView() {
  const pat = DATA.patterns;
  const corr = DATA.correlations;
  const mv = pat.mlValidation;
  const cv = corr.cutoffModelValidation;
  const ienOrd = corr.pairwiseCorrelations.find((c) => c.modalityA === 'IEN' && c.modalityB === 'Ordinario');
  const ordCepre = corr.pairwiseCorrelations.find((c) => c.modalityA === 'Ordinario' && c.modalityB === 'CEPRE-UNI');

  $('#ia-kpis').innerHTML = `
    <div class="card ia-kpi-card">
      <div class="ia-kpi-label">Problemas y Patrones IA</div>
      <div class="ia-kpi-val">${DATA.predicted.count} / ${DATA.predicted.archetypesCount}</div>
      <div class="ia-kpi-sub">60 problemas predichos + 86 arquetipos repetidos</div>
    </div>
    <div class="card ia-kpi-card">
      <div class="ia-kpi-label">ROC-AUC Modelo de Temas</div>
      <div class="ia-kpi-val">${fmt(mv.rocAucEnsemble, 3)}</div>
      <div class="ia-kpi-sub">Precisión Top-40: ${Math.round(mv.precisionAtTop40 * 100)}% · ${corr.microdataRowsAnalyzed.toLocaleString('es-PE')} registros</div>
    </div>
    <div class="card ia-kpi-card">
      <div class="ia-kpi-label">Correlación IEN ↔ Ordinario</div>
      <div class="ia-kpi-val">r = ${fmt(ienOrd?.pearsonR, 2)}</div>
      <div class="ia-kpi-sub">Ordinario ↔ CEPRE-UNI: r = ${fmt(ordCepre?.pearsonR, 2)}</div>
    </div>
    <div class="card ia-kpi-card">
      <div class="ia-kpi-label">Error pronóstico corte IEN</div>
      <div class="ia-kpi-val">±${fmt(cv.mae20, 2)}</div>
      <div class="ia-kpi-sub">±${fmt(cv.mae600, 1)} pts (/600) · LOO IEN 2025-1</div>
    </div>
  `;

  renderIaProblems();
  renderIaArchetypes();

  // 10-Day Pareto Plan
  const doneSet = new Set(state.predictor.doneDays);
  const doneCount = pat.plan10Dias.filter((d) => doneSet.has(d.day)).length;
  $('#plan-progress-label').textContent = `${doneCount} / ${pat.plan10Dias.length} días completados`;
  $('#plan-progress-fill').style.width = `${(doneCount / pat.plan10Dias.length) * 100}%`;

  $('#ia-plan-grid').innerHTML = pat.plan10Dias
    .map((d) => {
      const done = doneSet.has(d.day);
      return `
        <article class="plan-day-card ${done ? 'is-done' : ''}">
          <div class="plan-day-head">
            <label class="plan-check">
              <input type="checkbox" data-plan-day="${d.day}" ${done ? 'checked' : ''} />
              <span>Día ${d.day} (${esc(d.dateLabel)}) · ${esc(d.title)}</span>
            </label>
            <span class="type-badge">${d.estimatedHours} h</span>
          </div>
          <p class="muted-sm">${esc(d.focus)}</p>
          <ul class="plan-topics-list">
            ${d.topics
              .map(
                (tp) =>
                  `<li><strong>${esc(tp.course)}:</strong> ${esc(tp.title)} <span class="mono-muted">(${fmt(tp.prob, 1)}%)</span></li>`
              )
              .join('')}
          </ul>
          <div class="plan-exam-note">Práctica: <strong>${esc(d.practiceExam)}</strong></div>
        </article>
      `;
    })
    .join('');

  // Populate course filter once
  const crsSel = $('#ia-course-select');
  if (crsSel.options.length <= 1) {
    crsSel.innerHTML =
      '<option value="all">Todos los cursos (17)</option>' +
      pat.courseSummaries
        .map(
          (c) =>
            `<option value="${esc(c.id)}">${esc(c.name)}${c.ienQuestions ? ` · ${c.ienQuestions} preg.` : ''}</option>`
        )
        .join('');
    crsSel.value = state.predictor.course;
  }

  $$('[data-ia-tier]').forEach((b) => {
    const active = b.dataset.iaTier === state.predictor.tier;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });

  renderIaTopics();

  // Populate IA career dropdown synced with state.career
  const iaCarSel = $('#ia-career-select');
  if (!iaCarSel.options.length) {
    iaCarSel.innerHTML = $('#career-select').innerHTML;
  }
  iaCarSel.value = state.career;
  renderIaCareerComparison();

  // Cross-modality correlations table
  $('#ia-corr-tbody').innerHTML = corr.pairwiseCorrelations
    .map(
      (c) => `
      <tr>
        <td><strong>${esc(c.modalityA)} ↔ ${esc(c.modalityB)}</strong></td>
        <td class="num-col">${c.nCareers}</td>
        <td class="num-col">${c.pearsonR != null ? fmt(c.pearsonR, 3) : '—'}</td>
        <td class="num-col">${c.spearmanRho != null ? fmt(c.spearmanRho, 3) : '—'}</td>
        <td class="num-col">${c.meanDeltaAminusB != null ? `${c.meanDeltaAminusB >= 0 ? '+' : ''}${fmt(c.meanDeltaAminusB, 2)}` : '—'}</td>
      </tr>
    `
    )
    .join('');

  $('#ia-mod-tbody').innerHTML = corr.modalitySummary
    .map(
      (m) => `
      <tr>
        <td><strong>${esc(m.modality)}</strong></td>
        <td class="num-col">${m.postulantesRows.toLocaleString('es-PE')}</td>
        <td class="num-col">${m.ingresantes.toLocaleString('es-PE')}</td>
        <td class="num-col">${fmt(m.admissionRatePct, 1)}%</td>
        <td class="num-col">${m.mean20 != null ? fmt(m.mean20, 2) : '—'}</td>
      </tr>
    `
    )
    .join('');

  $('#ia-topic-corr-tbody').innerHTML = pat.crossModalityTopicCorrelations
    .map(
      (p) => `
      <tr>
        <td><strong>${esc(p.pair)}</strong></td>
        <td class="num-col">${p.nTopics}</td>
        <td class="num-col">${fmt(p.pearsonR, 4)}</td>
        <td class="num-col">${fmt(p.spearmanRho, 4)}</td>
        <td class="num-col">${fmt(p.pValue, 5)}</td>
      </tr>
    `
    )
    .join('');
}

function computePredictedExamStats() {
  const probs = DATA.predicted.problems;
  const ans = state.predictor.probAnswers || {};
  let answered = 0;
  let correct = 0;
  let wrong = 0;
  const byBlock = {
    aptitud_humanidades: { correct: 0, wrong: 0 },
    fisica_quimica: { correct: 0, wrong: 0 },
    matematica: { correct: 0, wrong: 0 },
  };
  for (const p of probs) {
    const picked = ans[p.num];
    if (typeof picked !== 'number') continue;
    answered++;
    const blkKey =
      p.block === 'Aptitud Académica y Humanidades'
        ? 'aptitud_humanidades'
        : p.block === 'Física y Química'
          ? 'fisica_quimica'
          : 'matematica';
    if (picked === p.answer) {
      correct++;
      byBlock[blkKey].correct++;
    } else {
      wrong++;
      byBlock[blkKey].wrong++;
    }
  }
  const raw = Math.max(0, correct * 10 - wrong * 2);
  return { answered, correct, wrong, score600: raw, score20: raw / 30, byBlock };
}

function updateProbScoreBar() {
  const st = computePredictedExamStats();
  $('#prob-answered').textContent = `${st.answered} / 60`;
  $('#prob-correct').textContent = `${st.correct}`;
  $('#prob-wrong').textContent = `${st.wrong}`;
  $('#prob-score').textContent = `${st.score600} / 600`;
  $('#prob-score20').textContent = `${fmt(st.score20, 2)} / 20`;
  const pct = st.answered > 0 ? computeIenPercentile(st.score600, DATA.ien.simulacro2027_1.histogram) : null;
  const pctEl = $('#prob-percentile');
  pctEl.hidden = pct == null;
  if (pct != null) pctEl.textContent = `Percentil ${Math.round(pct)}% en Simulacro 2027-1`;
}

function renderIaProblems() {
  updateProbScoreBar();
  const f = state.predictor.probFilter;
  const q = state.predictor.probSearch.trim().toLowerCase();
  const ans = state.predictor.probAnswers || {};
  const showAll = !!state.predictor.showAllSolutions;

  $$('[data-prob-filter]').forEach((b) => {
    const active = b.dataset.probFilter === f;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });
  $('#ia-prob-toggle-sol').textContent = showAll ? 'Ocultar soluciones abiertas' : 'Mostrar todas las soluciones';

  const matchesFilter = (p) => {
    if (f === 'logica_rm') return p.courseId === 'logica' || p.courseId === 'razonamientomatematico';
    if (f === 'rv') return p.courseId === 'razonamientoverbal';
    if (f === 'humanidades') return ['historia', 'geografia', 'economia', 'psicologia', 'actualidad'].includes(p.courseId);
    if (f === 'fisica') return p.courseId === 'fisica';
    if (f === 'quimica') return p.courseId === 'quimica';
    if (f === 'matematica') return ['aritmetica', 'algebra', 'geometria', 'trigonometria'].includes(p.courseId);
    return true;
  };

  const filtered = DATA.predicted.problems.filter((p) => {
    if (!matchesFilter(p)) return false;
    if (q) {
      const hay = `${p.num} ${p.courseName} ${p.topicTitle} ${p.archetype} ${p.statement}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const listEl = $('#ia-problems-list');
  listEl.innerHTML = filtered.length
    ? filtered
        .map((p) => {
          const picked = ans[p.num];
          const hasPicked = typeof picked === 'number';
          return `
          <article class="prob-card" data-prob-num="${p.num}">
            <div class="prob-card-head">
              <div class="prob-card-meta">
                <span class="prob-num">P${p.num}</span>
                <span class="type-badge">${esc(p.courseName)}</span>
                <span class="type-badge">${esc(p.topicTitle)}</span>
              </div>
              <span class="prob-pill">Prob. IA ${fmt(p.mlProb, 1)}%</span>
            </div>
            <div class="prob-arch-tag">Patrón: ${esc(p.archetype)}</div>
            <p class="prob-statement">${esc(p.statement)}</p>
            <div class="prob-opts">
              ${p.options
                .map((opt, idx) => {
                  const letter = 'ABCDE'[idx];
                  let cls = '';
                  if (hasPicked) {
                    if (idx === p.answer) cls = 'is-right';
                    else if (idx === picked) cls = 'is-wrong';
                  }
                  return `<button type="button" class="prob-opt ${cls}" data-prob-choice="${p.num}:${idx}"><b>${letter})</b> <span>${esc(opt)}</span></button>`;
                })
                .join('')}
            </div>
            <details class="prob-drawer" ${showAll || hasPicked ? 'open' : ''}>
              <summary>Ver solución, fórmula clave y trampa UNI</summary>
              <div class="prob-solution-body">
                <p><strong>Clave:</strong> ${'ABCDE'[p.answer]}</p>
                <p><strong>Fórmula / Método:</strong> ${esc(p.formula)}</p>
                <p><strong>Trampa típica UNI:</strong> ${esc(p.trap)}</p>
                <p><strong>Resolución:</strong> ${esc(p.solution)}</p>
              </div>
            </details>
          </article>
        `;
        })
        .join('')
    : `<p class="muted-sm">No hay problemas que coincidan con el filtro actual.</p>`;

  typesetMath(listEl);
}

function renderIaArchetypes() {
  const crsSel = $('#ia-arch-course');
  if (crsSel.options.length <= 1) {
    const courses = [...new Set(DATA.predicted.archetypes.map((a) => `${a.courseId}|${a.courseName}`))];
    crsSel.innerHTML =
      '<option value="all">Todos los cursos</option>' +
      courses
        .map((c) => {
          const [id, name] = c.split('|');
          return `<option value="${esc(id)}">${esc(name)}</option>`;
        })
        .join('');
    crsSel.value = state.predictor.archCourse;
  }

  const q = state.predictor.archSearch.trim().toLowerCase();
  const cFilter = state.predictor.archCourse;
  const filtered = DATA.predicted.archetypes.filter((a) => {
    if (cFilter !== 'all' && a.courseId !== cFilter) return false;
    if (q) {
      const hay = `${a.courseName} ${a.name} ${a.hint} ${a.periods}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  $('#ia-arch-grid').innerHTML = filtered.slice(0, 30).map((a) => `
    <article class="arch-card">
      <div class="arch-top">
        <span class="type-badge">${esc(a.courseName)}</span>
        <span class="mono-muted">${a.totalQuestions} preg. · ${a.examsCount} exámenes</span>
      </div>
      <h4>${esc(a.name)}</h4>
      <p class="arch-hint">${esc(a.hint)}${a.periods ? ` · Ciclos: ${esc(a.periods)}` : ''}</p>
    </article>
  `).join('') || '<p class="muted-sm">No se encontraron arquetipos con ese filtro.</p>';

  $('#ia-repeats-box').innerHTML = `
    <h3>16 Preguntas Repetidas Casi Literalmente en CEPRE-UNI / UNI</h3>
    <ul class="repeats-list">
      ${DATA.predicted.repeatedQuestions
        .map(
          (r) =>
            `<li><strong>${esc(r.courseName)}:</strong> ${esc(r.question)} <span class="mono-muted">(${esc(r.where)})</span></li>`
        )
        .join('')}
    </ul>
  `;
}

function renderIaTopics() {
  const q = state.predictor.query.trim().toLowerCase();
  const tier = state.predictor.tier;
  const crs = state.predictor.course;

  const filtered = DATA.patterns.topics.filter((t) => {
    if (tier !== 'all' && t.tier !== tier) return false;
    if (crs !== 'all' && t.courseId !== crs) return false;
    if (q) {
      const archText = (t.archetypes || []).map((a) => `${a.name} ${a.hint}`).join(' ');
      const hay = `${t.title} ${t.courseName} ${(t.subtopics || []).join(' ')} ${archText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const shown = filtered.slice(0, 60);
  $('#ia-topics-grid').innerHTML = shown.length
    ? shown
        .map(
          (t) => `
          <article class="topic-ia-card">
            <div class="topic-ia-top">
              <div>
                <span class="type-badge">${esc(t.courseName)}</span>
                <h3 class="topic-ia-title">${esc(t.title)}</h3>
              </div>
              <span class="prob-pill">${fmt(t.ien2027Prob, 1)}%</span>
            </div>
            <div class="prob-bar"><div class="prob-bar-fill" style="width:${Math.min(100, t.ien2027Prob)}%"></div></div>
            <div class="courses-tags">
              ${(t.flags || []).map((f) => `<span class="course-tag">${esc(f)}</span>`).join('')}
            </div>
            ${
              t.archetypes && t.archetypes.length
                ? `<div class="archetype-box"><strong>Patrón repetido:</strong> ${esc(t.archetypes[0].name)}${t.archetypes[0].hint ? ` · ${esc(t.archetypes[0].hint)}` : ''}</div>`
                : ''
            }
          </article>
        `
        )
        .join('')
    : `<p class="muted-sm">No hay temas que coincidan con el filtro actual.</p>`;
}

function renderIaCareerComparison() {
  const f = DATA.correlations.careerForecasts[state.career];
  if (!f) return;
  const pr = f.predictedIen2027;
  const rows = [
    { label: 'Predicción IA IEN 2027-1', val: pr.min20, cls: 'is-accent' },
    { label: 'IEN histórico (prom.)', val: f.ienAvgMin20, cls: 'is-good' },
    { label: 'Admisión Ordinario', val: f.ordAvgMin20, cls: '' },
    { label: 'CEPRE-UNI (Lima)', val: f.cepreAvgMin20, cls: '' },
    { label: 'Talento Beca 18', val: f.becaAvgMin20, cls: '' },
    { label: 'Primeros Puestos', val: f.ppAvgMin20, cls: '' },
  ];

  $('#ia-career-bars').innerHTML = rows
    .map((r) => {
      const pct = r.val != null ? Math.max(4, Math.min(100, (r.val / 20) * 100)) : 0;
      return `
        <div class="ia-bar-row">
          <span>${esc(r.label)}</span>
          <div class="ia-bar-track"><div class="ia-bar-fill ${r.cls}" style="width:${pct}%"></div></div>
          <strong class="num-col">${r.val != null ? fmt(r.val, 2) : '—'}</strong>
        </div>
      `;
    })
    .join('');

  const summary = $('#ia-career-summary');
  if (pr.min20 != null) {
    summary.innerHTML = `<p>Para <strong>${esc(f.name)}</strong> (vacantes 2027-1: <strong>${f.vacancies2027Total}</strong>), el modelo proyecta un corte de <strong>${fmt(pr.min20, 2)} / 20</strong> (rango ${fmt(pr.low20, 2)}–${fmt(pr.high20, 2)}), equivalente a <strong>${Math.round(pr.min600)} / 600 pts</strong> (~<strong>${pr.recommendedNetCorrect} aciertos netos</strong> de 60). Confianza: <strong>${esc(pr.confidence)}</strong>.</p>`;
  } else {
    summary.innerHTML = `<p>Sin suficientes datos históricos cruzados para <strong>${esc(f.name)}</strong>.</p>`;
  }
}

function renderActiveTab() {
  const heroMeta = {
    ien: {
      crumb: 'ADMISIÓN UNI · INGRESO ESCOLAR NACIONAL',
      title: 'Simulador <span class="accent">IEN UNI</span>',
      sub: 'Calcula tu puntaje sobre 600, tu nota vigesimal y compárate con los cortes históricos oficiales por carrera.',
      pills: ['IEN 2027-1 · Examen: dom 13 dic 2026', '60 preguntas · 3 horas · Máx. 600 pts'],
    },
    ordinario: {
      crumb: 'CONCURSO GENERAL · ADMISIÓN UNI',
      title: 'Simulador <span class="accent">Ordinario</span>',
      sub: 'Suma las 3 pruebas (Aptitud/Humanidades, Matemática y Física/Química) sobre 1800 pts y proyecta tu Meta 2027-1.',
      pills: ['Escala 1800 pts (600 c/u)', 'Cortes oficiales 2022-2 a 2026-2'],
    },
    cepre: {
      crumb: 'CEPREUNI · CICLO PREUNIVERSITARIO',
      title: 'Calculadora <span class="accent">PRE</span>',
      sub: 'Ponderado oficial CEPRE-UNI con descarte automático de la práctica más baja y fórmula PAD para FAUA.',
      pills: ['Ciclo Pre · 10 evaluaciones (+7 FAUA)', 'Sedes Lima y Juliaca'],
    },
    examenes: {
      crumb: 'BIBLIOTECA HISTÓRICA · IEN UNI',
      title: 'Exámenes <span class="accent">IEN UNI</span>',
      sub: 'Todos los exámenes oficiales, solucionarios de academias, simulacros y compilaciones históricas (2007–2027).',
      pills: [`${DATA.exams.count} documentos en Google Drive`, 'Oficial UNI · Saco Oliveros · ASEUNI · Delta'],
    },
    predictor: {
      crumb: 'INTELIGENCIA ARTIFICIAL · PATRONES HISTÓRICOS UNI',
      title: 'Predictor <span class="accent">IA 2027-1</span>',
      sub: 'Modelos entrenados con 69,434 registros oficiales, series históricas de admisión y 420 preguntas reales para maximizar el puntaje de tu hermano en 10 días.',
      pills: [`ROC-AUC ${fmt(DATA.patterns.mlValidation.rocAucEnsemble, 3)}`, 'Correlación IEN · Ordinario · CEPRE-UNI · Plan 10 días'],
    },
  }[state.tab];

  $('#hero-crumb').textContent = heroMeta.crumb;
  $('#hero-title').innerHTML = heroMeta.title;
  $('#hero-sub').textContent = heroMeta.sub;
  $('#hero-meta').innerHTML = heroMeta.pills.map((p) => `<span class="pill-info">${esc(p)}</span>`).join('');

  $$('.nav-tab').forEach((b) => {
    const active = b.dataset.tab === state.tab;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active);
  });

  const isExams = state.tab === 'examenes';
  const isPredictor = state.tab === 'predictor';
  $('#sim-view').hidden = isExams || isPredictor;
  $('#exams-view').hidden = !isExams;
  $('#predictor-view').hidden = !isPredictor;

  if (isExams) {
    renderExamsArchive();
  } else if (isPredictor) {
    renderPredictorView();
  } else {
    $('#panel-ien').hidden = state.tab !== 'ien';
    $('#panel-ordinario').hidden = state.tab !== 'ordinario';
    $('#panel-cepre').hidden = state.tab !== 'cepre';

    if (state.tab === 'ien') renderIenBlocks();
    if (state.tab === 'ordinario') renderOrdinarioRows();
    updateOutputAndLower();
  }
}

function bindEvents() {
  $('#theme-toggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
  });

  $$('[data-tab], [data-tab-link]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      state.tab = el.dataset.tab || el.dataset.tabLink;
      history.replaceState(null, '', `#${state.tab}`);
      saveState();
      renderActiveTab();
    });
  });

  $('#career-select').addEventListener('change', (ev) => {
    state.career = ev.target.value;
    saveState();
    updateOutputAndLower();
  });

  $('#scope-seg').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-scope-val]');
    if (!btn) return;
    if (state.tab === 'ien') state.ien.scope = btn.dataset.scopeVal;
    if (state.tab === 'cepre') state.cepre.sede = btn.dataset.scopeVal;
    saveState();
    updateOutputAndLower();
  });

  $$('.target-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.targetKey = btn.dataset.target;
      saveState();
      updateOutputAndLower();
    });
  });

  // IEN events
  $$('[data-ien-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ien.mode = btn.dataset.ienMode;
      saveState();
      renderIenBlocks();
      updateOutputAndLower();
    });
  });

  $$('[data-ien-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScale = Number(btn.dataset.ienScale);
      if (nextScale !== state.ien.directScale && state.ien.directValue != null) {
        state.ien.directValue =
          nextScale === 20
            ? Number((state.ien.directValue / 30).toFixed(2))
            : Number((state.ien.directValue * 30).toFixed(1));
      }
      state.ien.directScale = nextScale;
      saveState();
      renderIenBlocks();
      updateOutputAndLower();
    });
  });

  $('#ien-preset').addEventListener('change', (ev) => {
    state.ien.presetId = ev.target.value;
    $('#ien-preset-desc').textContent = DATA.rules.ien.scoringPresets[state.ien.presetId]?.description || '';
    saveState();
    renderIenBlocks();
    updateOutputAndLower();
  });

  $('#ien-blocks').addEventListener('input', (ev) => {
    const inp = ev.target.closest('[data-ien-field]');
    if (!inp) return;
    const blk = inp.dataset.block;
    const field = inp.dataset.ienField;
    const val = inp.value === '' ? null : Number(inp.value);
    state.ien.blocks[blk] = { ...(state.ien.blocks[blk] || {}), [field]: Number.isFinite(val) ? val : null };
    saveState();
    updateOutputAndLower();
  });

  $('#ien-direct-input').addEventListener('input', (ev) => {
    const val = ev.target.value === '' ? null : Number(ev.target.value);
    state.ien.directValue = Number.isFinite(val) ? val : null;
    saveState();
    updateOutputAndLower();
  });

  $('#ien-sample').addEventListener('click', () => {
    state.ien.mode = 'questions';
    state.ien.blocks = {
      aptitud_humanidades: { correct: 22, wrong: 3 },
      fisica_quimica: { correct: 11, wrong: 2 },
      matematica: { correct: 12, wrong: 2 },
    };
    saveState();
    renderIenBlocks();
    updateOutputAndLower();
  });

  $('#ien-clear').addEventListener('click', () => {
    state.ien.directValue = null;
    state.ien.blocks = {
      aptitud_humanidades: { correct: null, wrong: null },
      fisica_quimica: { correct: null, wrong: null },
      matematica: { correct: null, wrong: null },
    };
    saveState();
    renderIenBlocks();
    updateOutputAndLower();
  });

  // Ordinario events
  $$('[data-ord-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ordinario.mode = btn.dataset.ordMode;
      saveState();
      renderOrdinarioRows();
      updateOutputAndLower();
    });
  });

  $('#ord-rows').addEventListener('input', (ev) => {
    const sInp = ev.target.closest('[data-ord-score]');
    if (sInp) {
      const idx = Number(sInp.dataset.ordScore);
      const val = sInp.value === '' ? null : Number(sInp.value);
      state.ordinario.scores[idx] = Number.isFinite(val) ? val : null;
      saveState();
      updateOutputAndLower();
      return;
    }
    const qInp = ev.target.closest('[data-ord-q]');
    if (qInp) {
      const idx = Number(qInp.dataset.idx);
      const field = qInp.dataset.ordQ;
      const val = qInp.value === '' ? null : Number(qInp.value);
      state.ordinario.questions[idx] = { ...(state.ordinario.questions[idx] || {}), [field]: Number.isFinite(val) ? val : null };
      saveState();
      updateOutputAndLower();
    }
  });

  $('#ord-sample').addEventListener('click', () => {
    state.ordinario.mode = 'scores';
    state.ordinario.scores = [462, 435, 390];
    saveState();
    renderOrdinarioRows();
    updateOutputAndLower();
  });

  $('#ord-clear').addEventListener('click', () => {
    state.ordinario.scores = [null, null, null];
    state.ordinario.questions = [{ correct: null, wrong: null }, { correct: null, wrong: null }, { correct: null, wrong: null }];
    saveState();
    renderOrdinarioRows();
    updateOutputAndLower();
  });

  // CEPRE events
  $$('[data-cepre-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cepre.scale = Number(btn.dataset.cepreScale);
      saveState();
      updateOutputAndLower();
    });
  });

  const handleCepreInput = (ev) => {
    const inp = ev.target.closest('[data-cepre-idx]');
    if (!inp) return;
    const idx = Number(inp.dataset.cepreIdx);
    const val = inp.value === '' ? null : Number(inp.value);
    const maxRaw = CEPRE_ALL_EVALS[idx].max;
    if (val == null || !Number.isFinite(val)) {
      state.cepre.values[idx] = null;
    } else {
      const normalized = state.cepre.scale === 20 && maxRaw === 150 ? val * 7.5 : val;
      state.cepre.values[idx] = Math.max(0, Math.min(maxRaw, normalized));
    }
    saveState();
    // Update output without wiping active input focus
    const isVoc = VOCATIONAL_CODES.has(state.career);
    const res = computeCepre(state.cepre.values, isVoc);
    $$('#cepre-rows .eval-card').forEach((card, i) => {
      card.classList.toggle('is-dropped', res.dropIndex === i);
    });
    updateOutputCepreOnly();
  };

  $('#cepre-rows').addEventListener('input', handleCepreInput);
  $('#cepre-voc-rows').addEventListener('input', handleCepreInput);

  $('#cepre-sample').addEventListener('click', () => {
    state.cepre.values = new Array(17).fill(null);
    state.cepre.values[0] = 98;
    state.cepre.values[1] = 112;
    state.cepre.values[2] = 104;
    state.cepre.values[3] = 116;
    state.cepre.values[4] = 118;
    state.cepre.values[5] = 108;
    saveState();
    updateOutputAndLower();
  });

  $('#cepre-clear').addEventListener('click', () => {
    state.cepre.values = new Array(17).fill(null);
    saveState();
    updateOutputAndLower();
  });

  // Lower career click & comparator search
  $('#reach-card').addEventListener('click', (ev) => {
    const chip = ev.target.closest('[data-pick-career]');
    if (!chip) return;
    state.career = chip.dataset.pickCareer;
    $('#career-select').value = state.career;
    saveState();
    updateOutputAndLower();
  });

  $('#comp-tbody').addEventListener('click', (ev) => {
    const row = ev.target.closest('[data-pick-career]');
    if (!row) return;
    state.career = row.dataset.pickCareer;
    $('#career-select').value = state.career;
    saveState();
    updateOutputAndLower();
  });

  $('#comp-search').addEventListener('input', (ev) => {
    state.compSearch = ev.target.value;
    updateOutputAndLower();
  });

  // Exámenes IEN filters
  $('#exam-search').addEventListener('input', (ev) => {
    state.examsFilter.query = ev.target.value;
    renderExamsArchive();
  });

  $('#exam-year').addEventListener('change', (ev) => {
    state.examsFilter.year = ev.target.value;
    renderExamsArchive();
  });

  $('#exam-type').addEventListener('change', (ev) => {
    state.examsFilter.type = ev.target.value;
    renderExamsArchive();
  });

  $('#exam-cats').addEventListener('click', (ev) => {
    const pill = ev.target.closest('[data-exam-cat]');
    if (!pill) return;
    state.examsFilter.category = pill.dataset.examCat;
    renderExamsArchive();
  });

  // Predictor IA events
  $('#ia-plan-grid').addEventListener('change', (ev) => {
    const chk = ev.target.closest('[data-plan-day]');
    if (!chk) return;
    const day = Number(chk.dataset.planDay);
    const set = new Set(state.predictor.doneDays);
    if (chk.checked) set.add(day);
    else set.delete(day);
    state.predictor.doneDays = [...set];
    saveState();
    renderPredictorView();
  });

  $('#ia-topic-search').addEventListener('input', (ev) => {
    state.predictor.query = ev.target.value;
    renderIaTopics();
  });

  $('#ia-course-select').addEventListener('change', (ev) => {
    state.predictor.course = ev.target.value;
    renderIaTopics();
  });

  $('#ia-tier-seg').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-ia-tier]');
    if (!btn) return;
    state.predictor.tier = btn.dataset.iaTier;
    $$('[data-ia-tier]').forEach((b) => {
      const active = b.dataset.iaTier === state.predictor.tier;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active);
    });
    renderIaTopics();
  });

  $('#ia-career-select').addEventListener('change', (ev) => {
    state.career = ev.target.value;
    $('#career-select').value = state.career;
    saveState();
    renderIaCareerComparison();
  });

  // Predicted 60 Problems events
  $('#ia-problems-list').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-prob-choice]');
    if (!btn) return;
    const [numStr, choiceStr] = btn.dataset.probChoice.split(':');
    const num = Number(numStr);
    const choice = Number(choiceStr);
    if (state.predictor.probAnswers[num] === choice) {
      delete state.predictor.probAnswers[num];
    } else {
      state.predictor.probAnswers[num] = choice;
    }
    saveState();
    renderIaProblems();
  });

  $('#ia-prob-mode-seg').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-prob-filter]');
    if (!btn) return;
    state.predictor.probFilter = btn.dataset.probFilter;
    renderIaProblems();
  });

  $('#ia-prob-search').addEventListener('input', (ev) => {
    state.predictor.probSearch = ev.target.value;
    renderIaProblems();
  });

  $('#ia-prob-toggle-sol').addEventListener('click', () => {
    state.predictor.showAllSolutions = !state.predictor.showAllSolutions;
    renderIaProblems();
  });

  $('#ia-prob-reset').addEventListener('click', () => {
    state.predictor.probAnswers = {};
    saveState();
    renderIaProblems();
  });

  $('#ia-prob-to-sim').addEventListener('click', () => {
    const st = computePredictedExamStats();
    state.ien.mode = 'questions';
    state.ien.presetId = 'uniforme';
    state.ien.blocks = {
      aptitud_humanidades: { ...st.byBlock.aptitud_humanidades },
      fisica_quimica: { ...st.byBlock.fisica_quimica },
      matematica: { ...st.byBlock.matematica },
    };
    state.tab = 'ien';
    history.replaceState(null, '', '#ien');
    saveState();
    renderActiveTab();
  });

  $('#ia-arch-search').addEventListener('input', (ev) => {
    state.predictor.archSearch = ev.target.value;
    renderIaArchetypes();
  });

  $('#ia-arch-course').addEventListener('change', (ev) => {
    state.predictor.archCourse = ev.target.value;
    renderIaArchetypes();
  });
}

function updateOutputCepreOnly() {
  // Keeps input focus intact while refreshing output card and lower panels
  const focused = document.activeElement?.dataset?.cepreIdx;
  updateOutputAndLower();
  if (focused != null) {
    const el = $(`[data-cepre-idx="${focused}"]`);
    if (el) {
      el.focus();
      const v = el.value;
      el.value = '';
      el.value = v;
    }
  }
}

async function init() {
  loadSavedState();
  applyTheme();
  try {
    await loadAllData();
    populateCareerSelect();
    populateIenPresets();
    bindEvents();
    renderActiveTab();
  } catch (err) {
    $('#hero-sub').textContent = `Error al cargar los datos: ${err.message}. Abre la app desde un servidor HTTP (por ejemplo GitHub Pages o python -m http.server).`;
  }
}

init();
