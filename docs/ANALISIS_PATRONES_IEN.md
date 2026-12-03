# Análisis de Patrones, Correlación entre Modalidades y Predictor IA — IEN UNI 2027-1

Informe generado con aprendizaje automático sobre datos reales y públicos de la **UNI**, **CEPRE-UNI** y la **Plataforma Nacional de Datos Abiertos (`datosabiertos.gob.pe`)**.

---

## 1. Corpus y Validación Real de los Modelos (Sin Data Leakage)

- **Temario oficial analizado:** 243 temas en 17 cursos
- **Historial de recurrencia:** 37+ exámenes Admisión Ordinario, 13 ciclos CEPRE 2.º Parcial (752 preguntas), 8 ciclos CEPRE Examen Final, 19 pruebas CEPRE Selección
- **Preguntas reales 2026–2027 alineadas por TF-IDF:** 420 preguntas (`IEN 2027`, `UNI 2026-2`, `CEPRE-UNI 2026-2`, `Simulacros UNI`)
- **Microdatos oficiales de postulantes/ingresantes:** 69,434 registros reales (2021-1 a 2026-1)

### Métricas reales fuera de muestra (Out-of-Sample)
- **Predictor de recurrencia de temas (LogisticRegression + RandomForest en los últimos 2 ciclos no vistos):**
  - `ROC-AUC Ensamble`: **0.8601** (LR: 0.8575 · RF: 0.8542)
  - `Precision@Top-20`: **75.0%** · `Precision@Top-40`: **85.0%** · `Brier Score`: **0.1042**
- **Predictor de puntaje de corte IEN por carrera (RidgeCV + RandomForestRegressor, Leave-One-Out sobre IEN 2025-1):**
  - `MAE`: **±1.10 pts (/20)** (**±32.9 pts /600**) · `R²`: **0.3335** (27 carreras evaluadas)

---

## 2. Correlación entre Modalidades de Admisión UNI

### A. Correlación de frecuencia temática
| Comparación de bancos de exámenes | Temas | Pearson r | Spearman ρ | p-valor |
| --- | ---: | ---: | ---: | ---: |
| Admisión Ordinario ↔ CEPRE Examen Final | 233 | 0.3625 | 0.2514 | 0.000105 |
| Admisión Ordinario ↔ CEPRE 2.º Parcial | 108 | 0.1383 | 0.1430 | 0.139914 |
| Admisión Ordinario ↔ CEPRE Selección | 82 | -0.1835 | -0.2342 | 0.034198 |
| Histórico Admisión UNI ↔ Exámenes 2026-2027 (420 preg.) | 243 | 0.2976 | 0.2892 | 0.000005 |

### B. Resumen comparativo por modalidad (microdatos oficiales 2021-1 a 2026-1)
| Modalidad | Postulantes | Ingresantes | Tasa ingreso | Nota mín. (/20) | Media (/20) | Máx. (/20) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| IEN | 7,403 | 490 | 6.62% | 10.0 | 13.622 | 19.05 |
| ORDINARIO | 47,748 | 6,117 | 12.81% | 6.914 | 12.613 | 20.0 |
| CEPRE-UNI | 11,422 | 4,487 | 39.28% | 0.011 | 12.833 | 18.22 |
| TALENTO BECA 18 | 434 | 78 | 17.97% | 10.006 | 12.186 | 18.36 |
| PRIMEROS PUESTOS | 1,145 | 384 | 33.54% | 2.024 | 11.884 | 17.943 |
| OTROS EXTRAORDINARIOS | 1,282 | 456 | 35.57% | 1.753 | 12.98 | 20.0 |

### C. Correlación de puntajes de corte entre modalidades por carrera
| Modalidad A | Modalidad B | Carreras | Pearson r | Spearman ρ | Δ Promedio (A − B) |
| --- | --- | ---: | ---: | ---: | ---: |
| IEN | Ordinario | 29 | 0.5655 | 0.5576 | +0.889 |
| IEN | CEPRE-UNI | 29 | 0.4783 | 0.497 | -0.239 |
| IEN | Talento Beca 18 | 19 | 0.1522 | 0.0105 | +0.380 |
| IEN | Primeros Puestos | 27 | 0.1511 | 0.1648 | +1.196 |
| Ordinario | CEPRE-UNI | 34 | 0.9636 | 0.9126 | -1.067 |
| Ordinario | Talento Beca 18 | 19 | 0.3918 | 0.4123 | -0.424 |
| Ordinario | Primeros Puestos | 30 | 0.2991 | 0.156 | +0.509 |
| CEPRE-UNI | Talento Beca 18 | 19 | 0.3944 | 0.414 | +0.771 |
| CEPRE-UNI | Primeros Puestos | 30 | 0.3315 | 0.2645 | +1.613 |
| Talento Beca 18 | Primeros Puestos | 17 | 0.1589 | -0.0662 | +1.052 |

---

## 3. Top 30 Temas Fijos Predichos para el IEN UNI 2027-1

| # | Curso | Tema | Prob. IA | Señales clave |
| ---: | --- | --- | ---: | --- |
| 1 | Química | Estequiometría | **97.0%** | Vino en Simulacro IEN 2027 (4), Clásico UNI (30 admisiones), Sílabo IEN Sem. 7 |
| 2 | Geometría | Circunferencia | **97.0%** | Clásico UNI (35 admisiones), Frecuente CEPRE Selección (36), Sílabo IEN Sem. 4 |
| 3 | Razonamiento Verbal | Plan de Redacción | **91.9%** | Clásico UNI (26 admisiones), Sílabo IEN Sem. 7 |
| 4 | Física | Oscilaciones | **90.9%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (17 admisiones), Sílabo IEN Sem. 8 |
| 5 | Química | Ácidos y bases | **90.4%** | Clásico UNI (37 admisiones), Frecuente CEPRE Selección (7), Sílabo IEN Sem. 12 |
| 6 | Química | Química orgánica | **89.1%** | Clásico UNI (26 admisiones), Frecuente CEPRE Selección (33), Sílabo IEN Sem. 1 |
| 7 | Física | Corriente eléctrica | **88.6%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (28 admisiones), Frecuente CEPRE Selección (10) |
| 8 | Razonamiento Verbal | Comprensión de lectura | **87.8%** | Clásico UNI (30 admisiones) |
| 9 | Aritmética | Numeración | **85.4%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (20 admisiones), Frecuente CEPRE Selección (15) |
| 10 | Química | Estados de agregación de la materia | **85.1%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (19 admisiones), Sílabo IEN Sem. 10 |
| 11 | Química | Soluciones y coloides | **85.1%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (32 admisiones), Frecuente CEPRE Selección (27) |
| 12 | Química | Equilibrio químico | **83.3%** | Clásico UNI (30 admisiones), Sílabo IEN Sem. 13, Activo en UNI 2026-2 |
| 13 | Geometría | Triángulos | **82.5%** | Clásico UNI (30 admisiones), Frecuente CEPRE Selección (20), Sílabo IEN Sem. 2 |
| 14 | Razonamiento Verbal | Información eliminada | **81.6%** | Clásico UNI (18 admisiones), Sílabo IEN Sem. 6 |
| 15 | Razonamiento Verbal | Precisión léxica en contexto | **81.4%** | Clásico UNI (16 admisiones), Sílabo IEN Sem. 3, Activo en UNI 2026-2 |
| 16 | Razonamiento Matemático | Sucesiones y distribuciones numéricas | **80.4%** | Vino en Simulacro IEN 2027 (2), Clásico UNI (22 admisiones) |
| 17 | Razonamiento Verbal | Inclusión de enunciado | **78.9%** | Clásico UNI (18 admisiones), Sílabo IEN Sem. 8 |
| 18 | Razonamiento Matemático | Razonamiento numérico | **78.9%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (22 admisiones) |
| 19 | Aritmética | Números primos | **77.3%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (18 admisiones), Frecuente CEPRE Selección (11) |
| 20 | Física | Ondas mecánicas | **75.1%** | Clásico UNI (16 admisiones), Sílabo IEN Sem. 9, Activo en UNI 2026-2 |
| 21 | Razonamiento Verbal | Conectores Lógicos - textuales | **74.7%** | Clásico UNI (17 admisiones), Sílabo IEN Sem. 5 |
| 22 | Física | Leyes de Newton | **73.3%** | Vino en Simulacro IEN 2027 (4), Clásico UNI (36 admisiones), Frecuente CEPRE Selección (11) |
| 23 | Álgebra | Funciones Polinomiales | **73.2%** | Vino en Simulacro IEN 2027 (2), Frecuente CEPRE Selección (27), Sílabo IEN Sem. 6 |
| 24 | Física | Temperatura y calor | **72.8%** | Clásico UNI (30 admisiones), Sílabo IEN Sem. 11, Activo en UNI 2026-2 |
| 25 | Aritmética | Interés simple y compuesto | **72.7%** | Vino en Simulacro IEN 2027 (1), Clásico UNI (22 admisiones), Sílabo IEN Sem. 5 |
| 26 | Química | Electroquímica | **70.6%** | Clásico UNI (18 admisiones), Sílabo IEN Sem. 12, Activo en UNI 2026-2 |
| 27 | Aritmética | Estadística | **70.0%** | Sílabo IEN Sem. 7 |
| 28 | Química | Química y materia | **69.6%** | Clásico UNI (23 admisiones), Sílabo IEN Sem. 1 |
| 29 | Física | Cinemática de una partícula: movimiento en una dimensión | **69.1%** | Clásico UNI (24 admisiones), Frecuente CEPRE Selección (14), Sílabo IEN Sem. 2 |
| 30 | Razonamiento Verbal | Analogías | **69.0%** | Clásico UNI (15 admisiones), Sílabo IEN Sem. 2 |

---

## 4. Pronóstico de Corte IEN UNI 2027-1 por Carrera

| Código | Carrera | Vac. 2027-1 | Prom. IEN hist. | Prom. Ordinario | Predicción IEN 2027-1 (/20) | Meta /600 (aciertos netos) | Confianza |
| --- | --- | ---: | ---: | ---: | :---: | :---: | --- |
| `A1` | Arquitectura | 25 | 10.771 | 11.742 | **11.82** (10.72–12.91) | 354 pts (~36 preg.) | alta |
| `A2` | Urbanismo | 0 | — | 9.271 | **11.74** (10.26–13.22) | 352 pts (~36 preg.) | transferencia |
| `C1` | Ingeniería Civil | 45 | 14.15 | 13.216 | **14.21** (13.12–15.31) | 426 pts (~43 preg.) | alta |
| `M3` | Ingeniería Mecánica | 34 | 14.994 | 12.416 | **14.22** (13.12–15.32) | 427 pts (~43 preg.) | alta |
| `M4` | Ingeniería Mecánica Eléctrica | 0 | 14.08 | 11.899 | **14.07** (12.98–15.17) | 422 pts (~43 preg.) | alta |
| `M5` | Ingeniería Naval | 0 | 12.56 | 11.233 | **12.87** (11.78–13.97) | 386 pts (~39 preg.) | media |
| `M6` | Ingeniería Mecatrónica | 22 | 12.24 | 13.536 | **12.97** (11.87–14.07) | 389 pts (~39 preg.) | alta |
| `M7` | Ingeniería Aeroespacial | 0 | — | 13.162 | **13.15** (11.67–14.63) | 394 pts (~40 preg.) | transferencia |
| `N1` | Física | 16 | 10.692 | 10.196 | **10.90** (10.00–12.00) | 327 pts (~33 preg.) | alta |
| `N2` | Matemática | 18 | 11.54 | 9.736 | **11.76** (10.66–12.85) | 353 pts (~36 preg.) | alta |
| `N3` | Química | 8 | 10.947 | 9.25 | **11.56** (10.46–12.66) | 347 pts (~35 preg.) | alta |
| `N5` | Ingeniería Física | 8 | 10.953 | 9.707 | **11.20** (10.10–12.30) | 336 pts (~34 preg.) | alta |
| `N6` | Ciencia de la Computación | 25 | 11.176 | 11.045 | **11.82** (10.72–12.91) | 354 pts (~36 preg.) | alta |
| `L1` | Ingeniería Eléctrica | 23 | 11.882 | 11.374 | **12.26** (11.17–13.36) | 368 pts (~37 preg.) | alta |
| `L2` | Ingeniería Electrónica | 23 | 11.879 | 11.937 | **12.38** (11.28–13.47) | 371 pts (~38 preg.) | alta |
| `L3` | Ingeniería de Telecomunicaciones | 10 | 12.035 | 11.018 | **12.53** (11.44–13.63) | 376 pts (~38 preg.) | alta |
| `L4` | Ingeniería de Ciberseguridad | 0 | 11.264 | 11.563 | **11.91** (10.81–13.01) | 357 pts (~36 preg.) | alta |
| `L5` | Ingeniería Biomédica | 0 | — | 9.423 | **10.40** (10.00–11.88) | 312 pts (~32 preg.) | transferencia |
| `I1` | Ingeniería Industrial | 30 | 12.096 | 12.561 | **12.66** (11.56–13.75) | 380 pts (~38 preg.) | alta |
| `I2` | Ingeniería de Sistemas | 28 | 12.131 | 13.205 | **12.94** (11.84–14.03) | 388 pts (~39 preg.) | alta |
| `I3` | Ingeniería de Software | 0 | 13.759 | 13.291 | **13.95** (12.85–15.05) | 418 pts (~42 preg.) | media |
| `I4` | Ingeniería de Inteligencia Artificial | 0 | — | 12.593 | **13.03** (11.55–14.52) | 391 pts (~40 preg.) | transferencia |
| `G1` | Ingeniería Geológica | 8 | 11.731 | 9.919 | **11.62** (10.53–12.72) | 349 pts (~35 preg.) | alta |
| `G2` | Ingeniería Metalúrgica | 8 | 11.532 | 9.633 | **12.01** (10.91–13.11) | 360 pts (~37 preg.) | media |
| `G3` | Ingeniería de Minas | 10 | 10.647 | 11.416 | **12.04** (10.95–13.14) | 361 pts (~37 preg.) | alta |
| `S1` | Ingeniería Sanitaria | 10 | 10.596 | 9.373 | **11.16** (10.06–12.26) | 335 pts (~34 preg.) | media |
| `S2` | Ingeniería de Higiene y Seguridad Industrial | 0 | 10.64 | 9.783 | **10.88** (10.00–11.98) | 326 pts (~33 preg.) | alta |
| `S3` | Ingeniería Ambiental | 23 | 10.203 | 9.516 | **10.71** (10.00–11.81) | 321 pts (~33 preg.) | alta |
| `E1` | Ingeniería Económica | 16 | 10.94 | 10.34 | **11.05** (10.00–12.15) | 332 pts (~34 preg.) | alta |
| `E3` | Ingeniería Estadística | 8 | 11.338 | 9.614 | **11.68** (10.59–12.78) | 350 pts (~36 preg.) | alta |
| `Q1` | Ingeniería Química | 12 | 10.689 | 9.749 | **10.78** (10.00–11.88) | 324 pts (~33 preg.) | alta |
| `Q2` | Ingeniería Textil | 8 | — | 9.75 | **12.39** (10.91–13.87) | 372 pts (~38 preg.) | transferencia |
| `P2` | Ingeniería Petroquímica | 8 | 11.962 | 9.502 | **12.11** (11.01–13.20) | 363 pts (~37 preg.) | alta |
| `P3` | Ingeniería de Petróleo y Gas Natural | 8 | 13.786 | 9.671 | **13.33** (12.23–14.43) | 400 pts (~40 preg.) | alta |

---

## 5. Plan Express Pareto de 10 Días (3 dic → 13 dic 2026)

### Día 1 (Jue 3 dic): Aptitud Matemática + Lógica (10 preguntas · 100 pts) (4.5 h)
- **Enfoque:** Mayor retorno inmediato: 16.7 % del examen depende de razonamiento lógico y matemático.
- **Práctica recomendada:** Examen Oficial IEN UNI 2026 (sección Aptitud Académica)
  - `Razonamiento Matemático` — **Sucesiones y distribuciones numéricas** (80.4%)
  - `Razonamiento Matemático` — **Razonamiento numérico** (78.9%)
  - `Razonamiento Matemático` — **Suficiencia de datos** (59.7%)
  - `Razonamiento Matemático` — **Áreas y perímetros de figuras geométricas** (66.2%)
  - `Razonamiento Matemático` — **Razonamiento lógico** (53.6%)
  - `Lógica` — **Lógica I** (35.5%)

### Día 2 (Vie 4 dic): Razonamiento Verbal (11 preguntas · 110 pts) (4.0 h)
- **Enfoque:** Bloque individual más grande del IEN (18.3 % del examen): comprensión lectora, conectores e inclusión.
- **Práctica recomendada:** Simulacro IEN 2027 (preguntas 11–21) + IEN 2025
  - `Razonamiento Verbal` — **Plan de Redacción** (91.9%)
  - `Razonamiento Verbal` — **Comprensión de lectura** (87.8%)
  - `Razonamiento Verbal` — **Información eliminada** (81.6%)
  - `Razonamiento Verbal` — **Precisión léxica en contexto** (81.4%)
  - `Razonamiento Verbal` — **Inclusión de enunciado** (78.9%)
  - `Razonamiento Verbal` — **Conectores Lógicos - textuales** (74.7%)

### Día 3 (Sáb 5 dic): Física Clásica: Mecánica, Energía y Electromagnetismo (8 preg.) (5.0 h)
- **Enfoque:** Física representa 80 pts directos; enfócate en cinemática, estática, dinámica, trabajo y circuitos.
- **Práctica recomendada:** Examen Oficial IEN UNI 2025 + Solucionario Saco Oliveros 2026
  - `Física` — **Oscilaciones** (90.9%)
  - `Física` — **Corriente eléctrica** (88.6%)
  - `Física` — **Leyes de Newton** (73.3%)
  - `Física` — **Ondas mecánicas** (75.1%)
  - `Física` — **Temperatura y calor** (72.8%)

### Día 4 (Dom 6 dic): Química General y Estequiometría (8 preg.) (5.0 h)
- **Enfoque:** Temas altamente repetitivos y mecánicos: tabla periódica, enlace, estequiometría, soluciones y ácidos-bases.
- **Práctica recomendada:** Examen Oficial IEN UNI 2024 + Solucionario 2024
  - `Química` — **Estequiometría** (97.0%)
  - `Química` — **Estados de agregación de la materia** (85.1%)
  - `Química` — **Soluciones y coloides** (85.1%)
  - `Química` — **Ácidos y bases** (90.4%)
  - `Química` — **Química orgánica** (89.1%)

### Día 5 (Lun 7 dic): Aritmética y Álgebra Fijas (8 preguntas · 80 pts) (5.0 h)
- **Enfoque:** Asegura puntos rápidos en porcentajes/interés, divisibilidad, ecuaciones, funciones y logaritmos.
- **Práctica recomendada:** Examen Oficial IEN UNI 2023 + Solucionario
  - `Aritmética` — **Numeración** (85.4%)
  - `Aritmética` — **Números primos** (77.3%)
  - `Álgebra` — **Funciones Polinomiales** (73.2%)
  - `Aritmética` — **Interés simple y compuesto** (72.7%)
  - `Aritmética` — **Estadística** (70.0%)
  - `Álgebra` — **Funciones** (67.8%)

### Día 6 (Mar 8 dic): Geometría y Trigonometría Esenciales (8 preguntas · 80 pts) (5.0 h)
- **Enfoque:** Triángulos, circunferencia, áreas/volúmenes, identidades trigonométricas y ecuaciones.
- **Práctica recomendada:** Simulacro IEN 2026-II (ASEUNI) + IEN 2022
  - `Geometría` — **Circunferencia** (97.0%)
  - `Geometría` — **Triángulos** (82.5%)
  - `Geometría` — **Relaciones métricas en la circunferencia** (58.4%)
  - `Geometría` — **Elementos de geometría del espacio** (66.7%)
  - `Geometría` — **Polígonos** (63.2%)
  - `Trigonometría` — **Resolución de triángulos** (60.9%)

### Día 7 (Mié 9 dic): Humanidades y Actualidad (7 preguntas · 70 pts) (3.5 h)
- **Enfoque:** Lectura rápida de alto rendimiento: Economía, Historia del Perú, Geografía, Psicología y Actualidad 2026.
- **Práctica recomendada:** Simulacro IEN 2027 (preguntas 22–28)
  - `Psicología` — **Memoria** (32.2%)
  - `Historia` — **El Proceso de Hominización** (38.9%)
  - `Economía` — **Rol económico** (28.6%)
  - `Economía` — **Sector público** (32.8%)
  - `Psicología` — **Los test psicológicos** (18.8%)
  - `Geografía` — **Agua como recurso del Perú** (29.4%)

### Día 8 (Jue 10 dic): Repaso de Arquetipos Repetidos y Puntos Débiles (4.5 h)
- **Enfoque:** Refuerza los problemas tipo que se repiten en CEPRE/UNI y corrige errores de penalización (-20 %).
- **Práctica recomendada:** Solucionarios Saco Oliveros IEN 2026 (1 y 2)
  - `Química` — **Estequiometría** (97.0%)
  - `Física` — **Oscilaciones** (90.9%)
  - `Física` — **Corriente eléctrica** (88.6%)
  - `Química` — **Estados de agregación de la materia** (85.1%)
  - `Química` — **Soluciones y coloides** (85.1%)
  - `Química` — **Ácidos y bases** (90.4%)

### Día 9 (Vie 11 dic): Simulacro Cronometrado Completo (60 preg. · 3 h) (4.0 h)
- **Enfoque:** Simula las condiciones reales de 8:00 a. m. Practica estrategia de descarte: deja en blanco si tienes duda (< 50 %).
- **Práctica recomendada:** Simulacro IEN 2027 en línea (universetostudy.com/simulacrosuni#ien-2027)
  - `Química` — **Estequiometría** (97.0%)
  - `Física` — **Oscilaciones** (90.9%)
  - `Física` — **Corriente eléctrica** (88.6%)
  - `Química` — **Estados de agregación de la materia** (85.1%)

### Día 10 (Sáb 12 dic): Revisión Ligera de Fórmulas y Descanso Activo (2.0 h)
- **Enfoque:** Solo formulario maestro, errores frecuentes y descanso temprano para rendir el domingo 13 de diciembre.
- **Práctica recomendada:** Repaso de claves del Simulacro IEN 2027 (sin examen pesado)
  - `Química` — **Estequiometría** (97.0%)
  - `Física` — **Oscilaciones** (90.9%)
  - `Física` — **Corriente eléctrica** (88.6%)
  - `Química` — **Estados de agregación de la materia** (85.1%)
