# Justificación Técnica e Institucional: Toma de Decisiones Basada en Datos para el Proceso de Admisión ESFM – Gestión 2027

**Ministerio de Educación — Estado Plurinacional de Bolivia**  
**Viceministerio de Educación Superior de Formación Profesional**  
**Dirección General de Formación de Maestros (DGFM)**

---

## 1. Antecedentes y Contexto de Decisión (Alternativas Evaluadas)

En el marco de la planificación académica, presupuestaria e institucional para la gestión **2027**, la **Dirección General de Formación de Maestros (DGFM)** analizó inicialmente dos escenarios estratégicos respecto a la convocatoria de admisión a las **Escuelas Superiores de Formación de Maestros (ESFM)** y **Unidades Académicas (UA)**:

### 1.1 Propuesta N.° 1: Suspensión temporal (No apertura de admisión 2027)
Esta primera alternativa planteaba **no aperturar el proceso de admisión en la gestión 2027**, en atención al proceso de transformación institucional, curricular y administrativa previsto para las ESFM/UA, con el objetivo de reordenar la oferta formativa vigente antes de incorporar nuevas cohortes de estudiantes.

### 1.2 Propuesta N.° 2: Apertura técnica condicionada a cálculo cuantitativo (Admisión 2027)
Ante la coyuntura institucional y social —expresada en múltiples solicitudes formales e interinstitucionales presentadas ante la DGFM por autoridades legislativas, asambleístas departamentales, autoridades territoriales y directores de ESFM/UA demandando habilitación de especialidades y asignación de plazas a nivel nacional— se determinó viabilizar la **Propuesta N.° 2: Apertura del Proceso de Admisión 2027**, pero **sujeta estrictamente a criterios técnicos objetivos y verificables**.

En consecuencia, la apertura de paralelos y especialidades para la gestión 2027 **no responde a presiones coyunturales ni a asignaciones discrecionales**, sino a un modelo integral de **toma de decisiones basada en datos (*Data-Driven Decision Making*)**, diseñado para responder de forma real a las necesidades del Sistema Educativo Plurinacional (SEP).

---

## 2. Sustento Técnico: Sistema Integrado de Cálculo de Plazas (Horizonte 2027–2031)

Con el propósito de respaldar técnicamente la Propuesta N.° 2, la **Dirección General de Formación de Maestros (DGFM)** diseñó, elaboró e implementó el **Sistema Integrado de Cálculo de Plazas ESFM (2027–2031)**. Dado que la formación inicial docente tiene una duración de **cinco años**, toda plaza habilitada en **2027** impactará en la oferta de maestros recién en **2031**, por lo que el modelo proyecta el equilibrio quinquenal completo entre demanda y oferta docente.

### 2.1 Variables Estructurales e Insumos Oficiales Incorporados
El cálculo técnico integra cinco dimensiones cuantitativas provenientes de fuentes oficiales del Ministerio de Educación y del Instituto Nacional de Estadística (INE):

1. **Déficit de Carga Horaria en Aula (UIE / SIE):**  
   Análisis de **`16.273` Unidades Educativas** (`- UIE UNIDAD EDUCATIVA DEFICIT.xlsx` y `Reporte_Deficit_Por_Materia_Oct2026.xlsx`), contrastando `1.643.716` horas de carga horaria curricular frente a `825.191` horas pagadas en planilla fiscal, lo que evidencia **`818.525` horas descubiertas** (equivalentes a **`7.912` ítems** en `11.569` UEs afectadas), además del aislamiento de **`88.063` horas genéricas del Bachillerato Técnico Humanístico (BTH)** distribuidas equitativamente entre las 8 especialidades técnicas.

2. **Jubilaciones, Prejubilaciones y Pertinencia Curricular (Padrón SEP / SICH):**  
   Evaluación nominal de **`168.758` maestras y maestros** activos (`pertinencia.xlsx`), cuantificando la tasa de reemplazo por docentes en edad de **jubilación (`60+` años)**, docentes en etapa de **prejubilación (`2026–2031`)** y docentes que actualmente dictan asignaturas fuera de su especialidad de formación (**Baja** o **Sin Pertinencia**).

3. **Dinámica Demográfica y Matrícula Escolar (INE Censo/Proyecciones + SIE 2026):**  
   Integración de la proyección poblacional en edad escolar (**4 a 17 años**) del **INE** (`-INE PROYECCION POR EDAD 2024-2034.xlsx`), la serie histórica de matrícula (`2011–2025`), las tasas de cobertura escolar (`88,85%` en `2026` $\rightarrow$ `90,83%` en `2031`) y el cierre real de matrícula del **SIE 2026** (**`2.815.162` estudiantes** en Inicial, Primaria y Secundaria).  
   A partir de estos datos se aplica un modelo **Consenso Híbrido** (`50%` Población INE × Cobertura + `50%` Inercia estadística `ARIMA(1,1,0)`), diferenciando la tasa de crecimiento o decrecimiento escolar por **departamento** y **nivel educativo** (`Inicial: -4,49%`, `Primaria: -9,17%`, `Secundaria/BTH: -2,13%`, `General/Especial: -6,80%` a nivel nacional `2026→2031`).

4. **Proyección de Oferta de Egresados ESFM (`2027–2031`) y Migración Docente:**  
   Cuantificación de la cohorte actualmente en formación (**`17.597` inscritos** en `inscritos2022-2026.xlsx`) proyectada por año de egreso (`2027` a `2031`) según tasa de titulación configurable, y evaluada mediante el cruce histórico de **`35.474` egresados** (`migracion_planilla_2024_2025_2026.xls`), permitiendo distinguir entre el lugar de egreso (**Sede Física**) y el departamento donde ejercen efectivamente (**Radicación Real**).

5. **Capacidad Presupuestaria de las `48` ESFM y Unidades Académicas:**  
   Control estricto de techos de planilla (`esfm_ua_48.xlsx` y `esfm_ua_48_cubierta.xlsx`): sobre un **techo nacional de `824`** y una **cobertura actual de `506`**, existe un saldo **libre base de `318`**, el cual se descuenta dinámicamente en cada asignación evaluada.

### 2.2 Ecuación de Decisión e Integridad del Déficit Real
El modelo determina la **Necesidad Bruta** y la **Necesidad Neta** por departamento y especialidad mediante:

$$\text{Demanda Bruta} = \text{round}\!\left((\text{Déficit SIE} + \text{BTH} + \text{Jubilación} + \text{Prejubilación} + \text{No Pertinentes}) \times \left(1 + \frac{\%\text{ARIMA Nivel}}{100}\right)\right)$$

$$\text{Necesidad Neta} = \text{Demanda Bruta} - \text{Egresados ESFM}_{2027\text{–}2031}$$

Para garantizar rigor técnico y evitar distorsiones estadísticas, los consolidados departamentales y nacionales suman **únicamente especialidades con déficit positivo (`Necesidad Neta > 0`)**, sin restar especialidades con superávit o cubiertas (`<= 0`). Asimismo, cada asignación de ESFM/UA queda condicionada a la verificación de **cinco criterios institucionales**:
1. *Continuidad de la oferta formativa*
2. *Naturaleza institucional*
3. *Equipamiento especializado*
4. *Capacidad de infraestructura*
5. *Techo de planillas y disponibilidad de ítems* (con descuento automático `-1` sobre el saldo libre de la ESFM al marcar `Cumple`).

---

## 3. Estado de Validación Institucional y Base para Resolución Ministerial

El cálculo preliminar generado por el **Sistema Integrado de Cálculo de Plazas ESFM** ya ha sido **presentado ante el Viceministerio de Educación Superior de Formación Profesional** y se encuentra actualmente en **proceso de presentación ante la Máxima Autoridad Ejecutiva (MAE) del Ministerio de Educación**, para su validación final con los actores institucionales y departamentales correspondientes.

Con base en esta información estadística validada, los techos presupuestarios verificados y las matrices de asignación departamental, se elaborará el **Manual / Reglamento del Proceso de Admisión a las ESFM y UA – Gestión 2027**, el cual será formalizado y aprobado mediante **Resolución Ministerial**, estableciendo de manera vinculante:

- Los parámetros técnicos oficiales de cálculo para la asignación de especialidades, paralelos y plazas.
- Los procedimientos estandarizados de evaluación de capacidad institucional (los 5 criterios técnicos por ESFM/UA).
- Los formatos oficiales de respaldo documental (**Actas Técnicas Departamentales en PDF**, reportes anuales por gestión y **Centralizadores Nacionales en Excel**).

---

## 4. Respuesta Técnica sobre Manuales de Procesos y Procedimientos (MPP) en las ESFM/UA

> **Pregunta técnica de control:** *¿Cuáles ESFMs no cuentan con Manuales de Procesos y Procedimientos específicos aprobados para las operaciones administrativas que desarrollan?*

### 4.1 Diagnóstico Técnico y Documental
Desde la revisión de los repositorios de información consolidados en la Dirección General de Formación de Maestros (que abarcan las **`48` ESFM y Unidades Académicas** registradas en `esfm_ua_48.xlsx`):

1. **Ausencia de un registro único de MPP específicos aprobados por ESFM:**  
   Las **48 ESFM y UA** desarrollan sus operaciones administrativas y académicas (inscripción, matriculación, convocatorias y gestión de paralelos) principalmente al amparo de **reglamentos generales nacionales, instructivos anuales de gestión y resoluciones ministeriales emitidas por el Ministerio de Educación / DGFM**, y **no se dispone de un catastro nacional consolidado que acredite la aprobación individualizada de Manuales de Procesos y Procedimientos (MPP) específicos vigentes para cada una de las 48 instituciones**.
2. **Riesgo operativo identificado:**  
   La falta de MPP específicos aprobados y homologados por cada ESFM/UA genera heterogeneidad en los flujos administrativos internos (registro de cargas horarias, verificación de techos de ítems, criterios de apertura de paralelos y respaldo de requerimientos departamentales).
3. **Imposibilidad de imputación individual sin relevamiento documental:**  
   Para determinar con precisión jurídica qué ESFM específicas poseen un MPP interno formalmente aprobado y cuáles carecen de él, se requiere un **relevamiento normativo y documental expreso** en las 48 sedes (verificando número de Resolución Administrativa/Ministerial de aprobación, fecha de vigencia y alcance de procedimientos). En tanto no concluya dicho relevamiento, **no corresponde declarar de forma presuntiva qué sedes específicas cuentan o no con MPP aprobado** sin respaldo documental físico o digital.

### 4.2 Medida Estructural de Solución (Resolución Ministerial 2027)
Precisamente para subsanar esta brecha procedimental de manera inmediata, uniforme y verificable en todo el territorio nacional:

1. **Estandarización mediante Resolución Ministerial:** El nuevo **Manual de Procesos y Procedimientos del Proceso de Admisión ESFM 2027**, construido sobre los datos del Sistema Integrado de Cálculo de Plazas, será aprobado mediante **Resolución Ministerial**, dotando a las **48 ESFM/UA** de un instrumento normativo único, obligatorio y trazable para sus operaciones de admisión, asignación de plazas y control de techos presupuestarios.
2. **Matriz de Verificación Documental para las 48 ESFM/UA:** Como acción complementaria de control interno, la DGFM aplicará el registro de verificación institucional (con campos: `Departamento`, `ESFM / UA`, `Cuenta con MPP específico aprobado [Sí/No]`, `N.° de Resolución de Aprobación`, `Fecha` y `Observaciones`) para documentar formalmente el estado normativo de cada una de las 48 instituciones antes del inicio de la gestión 2027.

---

## 5. Conclusión Ejecutiva

La adopción de la **Propuesta N.° 2 (Apertura del Proceso de Admisión 2027)** resulta institucional, social y técnicamente viable **únicamente porque se sustenta en un cálculo cuantitativo integral basado en datos oficiales** (`UIE/SIE`, `SICH/Pertinencia`, `INE`, `Matrícula ESFM`, `Migración` y `Techos Presupuestarios`). Su formalización mediante **Resolución Ministerial** permitirá responder de manera equilibrada a las demandas departamentales, resguardar los techos de planillas, estandarizar los procedimientos administrativos en las **48 ESFM/UA** y garantizar que cada plaza habilitada responda a una necesidad educativa real del Estado Plurinacional de Bolivia.
