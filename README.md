# Simulador UNI · IEN UNI, Admisión Ordinario, CEPRE-UNI y Exámenes Pasados

Aplicación web estática (sin dependencias ni build step) inspirada en la Calculadora PRE de UNIverse, adaptada con soporte completo para:

1. **Simulador IEN UNI (Ingreso Escolar Nacional)**:
   - Simulación **por preguntas (60 preguntas en 3 bloques / 14 cursos)** o **por puntaje directo (`/600` o `/20`)**.
   - Dos reglas de calificación (`Uniforme +10 / -2` o `3 Bloques de 200 pts`).
   - Comparación directa contra **cortes históricos reales IEN UNI (2023-1, 2024-1, 2025-1)** por especialidad y ámbito (**Todos**, **Lima Metropolitana y Callao**, **Regiones y Lima Provincias**).
   - Vacantes oficiales **IEN 2027-1** (`LM+C`, `OR+LP`, `Beca 18`) y percentil calculado sobre la distribución real del **Simulacro Oficial IEN 2027-1** (`n = 2,781` participantes).
2. **Simulador Admisión Ordinario UNI**:
   - Ingreso por puntaje (`0–600` por prueba, `/1800`) o por preguntas (`100 / 40 / 40`), proyección parcial, nota requerida en exámenes restantes y modelo **Meta 2027-1** con cortes reales `2022-2` a `2026-2`.
3. **Calculadora CEPRE-UNI (Ciclo Pre)**:
   - Regla oficial de 10 evaluaciones con descarte automático de la práctica más baja (`1.ª–6.ª`), escala `/20` ↔ `/150`, fórmula **PAD (`3701`)** para Arquitectura y Urbanismo, sedes **Lima** y **Juliaca**, y cálculo de nota mínima necesaria.
4. **Archivo de Exámenes Pasados IEN UNI (2007–2027)**:
   - **47 documentos** organizados y filtrables por año, tipo (`Examen`, `Solucionario`, `Claves`) y fuente (`Oficial UNI`, `Saco Oliveros`, `ASEUNI`, `Delta`, `Pamer`, `Logical`, `Nostradamus`).
   - Acceso directo a la carpeta maestra en Google Drive y al simulacro IEN 2027 en línea.
5. **Predictor IA (`#predictor`) — 60 Problemas Predichos, 86 Arquetipos, ML y Plan 10 Días**:
   - **Banco interactivo de 60 problemas predichos IEN 2027-1** con fórmulas renderizadas en KaTeX, autocalificación oficial (`+10 / -2 / 0`), fórmula clave, trampa típica UNI, solución paso a paso y transferencia directa de puntaje al simulador por carrera.
   - **Catálogo de 86 arquetipos de problemas repetidos + 16 preguntas repetidas literalmente** en CEPRE-UNI y Admisión UNI.
   - **Modelo de recurrencia temática** (`LogisticRegression + RandomForestClassifier` entrenado causalmente sobre CEPRE-UNI 2.º Parcial 13 ciclos y Examen Final 8 ciclos, alineado con 420 preguntas reales 2026–2027 por TF-IDF): **`ROC-AUC = 0.8601`**, **`Precision@Top-40 = 85.0%`** fuera de muestra.
   - **Correlación inter-modalidad** sobre **69,434 microdatos oficiales UNI** (`2021-1` a `2026-1`): `Ordinario ↔ CEPRE-UNI r = 0.9636` (`ρ = 0.9126`), `IEN ↔ Ordinario r = 0.5655` (`Δ = +0.889 / 20`).
   - **Pronóstico de corte IEN 2027-1 por carrera** (`RidgeCV + RandomForestRegressor`, validación Leave-One-Out sobre IEN 2025-1: `MAE = ±1.10 pts / 20` o `±32.9 pts / 600`).
   - **Plan Express Pareto de 10 días** interactivo con checklist guardado en el navegador.

---

## Demo en vivo

- **GitHub Pages:** https://gcrownv-glitch.github.io/simulador-uni/
- **Repositorio:** https://github.com/gcrownv-glitch/simulador-uni

---

## Estructura del proyecto

```text
simulador-uni/
├── index.html               # Interfaz principal (5 pestañas + tema oscuro/claro + KaTeX)
├── css/
│   └── styles.css           # Diseño minimalista responsivo
├── js/
│   ├── calc-engine.js       # Motor de cálculo puro (IEN, Ordinario, CEPRE-UNI)
│   └── app.js               # Estado, gráficos, simulador 60 problemas, comparador y archivo IEN
├── data/
│   ├── careers.json         # 34 carreras agrupadas por las 11 facultades UNI
│   ├── ien_cutoffs.json     # Cortes reales IEN (2023-1..2025-1), vacantes 2027-1 y simulacro
│   ├── ien_rules.json       # Estructura oficial 60 preguntas IEN, Ordinario y CEPRE
│   ├── ien_exams.json       # 47 documentos históricos IEN UNI (2007–2027)
│   ├── ordinario_cutoffs.json
│   ├── cepre_cutoffs.json
│   ├── pattern_predictions.json  # Temas fijos ML, arquetipos y plan 10 días
│   ├── modality_correlations.json # Correlaciones y pronóstico IEN 2027-1
│   └── predicted_problems.json   # 60 problemas predichos + 86 arquetipos + 16 repetidas
├── docs/
│   ├── IEN_UNI_GUIA.md      # Guía en Markdown con tabla de cortes y exámenes IEN
│   ├── ANALISIS_PATRONES_IEN.md # Informe completo de patrones ML y correlaciones
│   └── PROBLEMAS_PREDICHOS_IEN_2027.md # Cuadernillo imprimible con 60 problemas y soluciones
├── scripts/
│   ├── fetch_uni_data.py    # Descarga fuentes públicas oficiales
│   ├── fetch_datosabiertos.py
│   ├── fetch_pattern_data.py
│   ├── train_pattern_models.py # Entrena modelos ML y calcula correlaciones
│   ├── build_data.py        # Normaliza datasets y genera docs/IEN_UNI_GUIA.md
│   ├── build_predicted_problems.py # Genera 60 problemas predichos y 86 arquetipos
│   ├── verify_predicted_problems.py # Verifica matemáticamente los 60 problemas
│   └── validate_data.py     # Valida integridad de los 9 JSON
└── tests/
    └── calc.test.mjs        # Pruebas unitarias (node --test)
```

---

## Cómo ejecutar en local

```bash
# 1. Servir la web estática
python -m http.server 8000

# 2. Abrir en el navegador
# http://localhost:8000

# 3. Correr pruebas unitarias
node --test tests/calc.test.mjs
```

---

## Fuentes y atribución

Los datos son 100 % reales y públicos, obtenidos sin inventar ni estimar cortes faltantes:

- **Cortes históricos IEN UNI (2023-1 a 2025-1):** Microdatos oficiales de la UNI publicados en la [Plataforma Nacional de Datos Abiertos del Perú (`datosabiertos.gob.pe`)](https://www.datosabiertos.gob.pe/) bajo licencia **ODC-BY**.
- **Vacantes IEN 2027-1 y sedes oficiales:** [Portal IEN Admisión UNI](https://ien.admision.uni.edu.pe/) y [Dirección de Admisión UNI](https://admision.uni.edu.pe/).
- **Distribución Simulacro Oficial IEN 2027-1:** [`unimauro/uni-admision-stats`](https://github.com/unimauro/uni-admision-stats).
- **Cortes Ordinario, CEPRE-UNI, estructura IEN 60 preguntas y archivo de exámenes pasados:** [`universetostudy.com`](https://universetostudy.com/).
