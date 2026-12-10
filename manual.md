# Manual Técnico, Metodológico y Operativo del Sistema Integral de Admisión ESFM (2027–2031)

**Ministerio de Educación — Estado Plurinacional de Bolivia**  
**Dirección General de Formación de Maestros (DGFM)**

---

## 1. Ficha Técnica del Documento

| Atributo | Descripción |
| :--- | :--- |
| **Nombre del Sistema** | Sistema Integral de Estadística, Balance Predictivo y Planificación de Admisión ESFM |
| **Entidad Rectora** | Ministerio de Educación · Dirección General de Formación de Maestros (DGFM) |
| **Ámbito Territorial** | Nacional — 9 Departamentos (`Beni`, `Chuquisaca`, `Cochabamba`, `La Paz`, `Oruro`, `Pando`, `Potosí`, `Santa Cruz`, `Tarija`) |
| **Cobertura Institucional** | `48` Escuelas Superiores de Formación de Maestros (ESFM) y Unidades Académicas (UA) · `22` Especialidades Oficiales |
| **Horizonte de Planificación** | Quinquenio `2027–2031` (cohorte de ingreso `2027` con egreso estimado en `2031`) |
| **Propósito** | Planificación transparente, fidedigna, trazable y con fines estrictamente educativos |

---

## 2. Objetivos del Sistema

### 2.1 Objetivo General
Dotar a la Dirección General de Formación de Maestros (DGFM) y a las Direcciones Departamentales de Educación de una plataforma técnica unificada que permita definir, validar y respaldar la apertura anual y quinquenal (`2027–2031`) de paralelos y plazas en las ESFM/UA con base en evidencia estadística oficial de los nueve departamentos.

### 2.2 Objetivos Específicos
1. **Cuantificar el déficit docente real por departamento y especialidad:** Integrar horas descubiertas en aula, absorción de horas BTH, jubilación, prejubilación y sustitución de docentes sin pertinencia curricular.
2. **Proyectar la demanda escolar con rigor estadístico:** Combinar proyecciones poblacionales del INE y tasas de cobertura escolar con modelos de series temporales `ARIMA(1,1,0)` diferenciados por departamento y nivel educativo.
3. **Evaluar la oferta real de futuros titulados ESFM:** Proyectar cohortes en formación (`2027–2031`) considerando tasas de titulación configurables y contrastando el lugar de estudio (*Sede Física*) frente al destino laboral efectivo (*Radicación Real*).
4. **Resguardar la sostenibilidad presupuestaria de las ESFM/UA:** Vincular la asignación de nuevas plazas con el techo de planillas, ítems ocupados e ítems libres de cada ESFM y UA, junto con criterios institucionales de equipamiento e infraestructura.
5. **Garantizar trazabilidad y respaldo documental:** Generar Actas Técnicas PDF por departamento, reportes por gestión y libros Excel centralizadores listos para mesas técnicas y archivo institucional.

---

## 3. Criterios de Validación, Limpieza y Consistencia de Datos

Antes de alimentar los tableros y simuladores, las bases oficiales pasan por reglas estrictas de validación:

1. **Normalización territorial y nominal:** Unificación de etiquetas departamentales (`POTOSÍ` / `POTOSI`), nombres de ESFM/UA y códigos oficiales de las **22 especialidades** del SEP para evitar duplicidades o pérdidas en los cruces.
2. **Conteo real de convocatorias ESFM (sin doble conteo):** Al analizar `inscritos2022-2026.xlsx`, el sistema contabiliza **únicamente los ingresos a `1° Año`** en cada gestión, evitando contar varias veces a una misma cohorte cuando avanza a `2°`, `3°`, `4°` o `5° Año`. Además, exige un umbral mínimo de **`10` estudiantes** (configurable) para considerar que existió una convocatoria regular y no casos aislados de rezagados o convalidaciones.
3. **Aislamiento y reparto equitativo de la bolsa BTH:** En `Reporte_Deficit_Por_Materia_Oct2026.xlsx`, las **`88.063` horas genéricas** de *Técnica Tecnológica* que no especifican carrera técnica se distribuyen en partes iguales (**`1/8` por especialidad**) entre las 8 especialidades BTH oficiales, reguladas mediante el control de `% Absorción BTH`.
4. **Reparto proporcional de *Técnica Tecnológica General* en pedidos departamentales:** Los cupos solicitados bajo la denominación genérica *Técnica Tecnológica General* en `REQUERIMIENTO DEPARTAMENTAL.xlsx` (Cochabamba: `5`, La Paz: `3`, Santa Cruz: `38`) se redistribuyen proporcionalmente entre las especialidades BTH del respectivo departamento.
5. **Regla de Integridad del Déficit Real:** Al totalizar brechas por departamento o a nivel nacional, el sistema suma **exclusivamente las especialidades con saldo positivo (`Necesidad Neta > 0`)**. Las especialidades cubiertas o con excedente (`<= 0`) nunca se restan a las especialidades con déficit, evitando que un superávit en un área oculte la falta de docentes en otra.

---

## 4. Documentos y Fuentes Oficiales Utilizadas (`public/datos/`)

### 4.1 Bloque Demográfico, Matrícula Escolar y Cobertura (INE / SIE / SEIE)
| Documento fuente | Contenido, periodo y uso específico en el sistema |
| :--- | :--- |
| **`-INE PROYECCION POR EDAD 2024-2034.xlsx`** | Proyección oficial del INE de población en edad escolar (**4 a 17 años**) por departamento y edad simple hasta **2034**. Sustenta el componente demográfico estructural. |
| **`-INE POBLACION 2000- 2050.xlsx`** | Serie demográfica nacional y departamental de largo plazo para validar tendencias poblacionales. |
| **`-INE MATRICULA 2011-2025.xlsx`** | Serie histórica de **15 años** (`2011–2025`) de matrícula efectiva. Calibra el parámetro autorregresivo del modelo `ARIMA(1,1,0)`. |
| **`-MATRI ESC RURAL URBANA 2000-2025.xlsx`** | Evolución histórica urbano/rural (`2000–2025`) de la matrícula escolar para análisis territorial complementario. |
| **`-SIE TOTAL EST INC-PRI-SEC 2026.xlsx`** | Cierre oficial del SIE gestión **2026**: **`2.815.162` estudiantes** efectivos (Inicial: `268.886`, Primaria: `1.310.438`, Secundaria: `1.235.838`). Es el **punto de anclaje real** de todas las curvas. |
| **`tasa de cobertura 2012-2024.xlsx`** | Serie histórica de cobertura escolar (`77,00%` en 2012 $\rightarrow$ `87,69%` en 2024), proyectada suavemente de **`88,85%` (2026)** a **`90,83%` (2031)** para ponderar la asistencia sobre la población INE. |
| **`-DISCAPACIDAD SEIE 2011-2025.xlsx`**, **`-SEIE DISCAPACIDAD 2011-2025.xlsx`**, **`-SIE DISCAPACIDAD 2026.xlsx`** | Registros históricos (`2011–2025`) y vigentes (`2026`) de población atendida en Educación Especial / Discapacidad. |

### 4.2 Bloque del Padrón Docente, Pertinencia y Déficit en Aula (SEP / SICH / UIE)
| Documento fuente | Contenido, periodo y uso específico en el sistema |
| :--- | :--- |
| **`pertinencia.xlsx` / `Pertinencia_oficial - copia.xlsx`** | Padrón oficial consolidado de **`168.758` maestras y maestros** activos del SEP. Registra edad (para proyectar **jubilación `60+` años** y **prejubilados `2026–2031`**), título/especialidad y carga dictada, clasificando la pertinencia en **Rango V (Alta Pertinencia)**, **Rango A (Media Pertinencia · Afín PROFE)**, **Rango SPC (Sin Pertinencia al Cargo)** y **Rango SFM (Sin Formación de Maestro)**. |
| **`- UIE UNIDAD EDUCATIVA DEFICIT.xlsx`** | Relevamiento de **`16.273` Unidades Educativas** comparando horas trabajadas en aula frente a horas pagadas en planilla fiscal para determinar el déficit real de ítems. |
| **`-UIEhistorial2024-2026.xlsx`** | Seguimiento trianual (`2024–2026`) del déficit por establecimiento educativo. |
| **`Reporte_Deficit_Por_Materia_Oct2026.xlsx`** | Déficit horario desagregado por materia y especialidad (`11.569` UEs afectadas, `1.643.716` horas de carga horaria frente a `825.191` horas pagadas = `818.525` horas descubiertas, equivalentes a **`7.912` ítems**). Aísla las **`88.063` horas genéricas BTH**. |

### 4.3 Bloque de Oferta ESFM, Migración, Techos y Requerimientos Departamentales
| Documento fuente | Contenido, periodo y uso específico en el sistema |
| :--- | :--- |
| **`inscritos2022-2026.xlsx` / `-INSCRITOS ESFM 2016 - 2026.xlsx`** | Nómina histórica de estudiantes inscritos (`1°` a `5° Año`) en ESFM/UA y las **22 especialidades oficiales**. Proyecta **`17.597` inscritos** que egresarán entre `2027` y `2031` y mide la frecuencia real de convocatorias. |
| **`migracion_planilla_2024_2025_2026.xls`**, **`datos_migracion_estudiantes.xlsx`**, **`entrantes_salientes.xlsx`** | Cruce nominal de **`35.474` egresados** comparando departamento de formación ESFM vs. departamento de ejercicio en planilla SEP (`6.580` entrantes, `4.522` salientes, **`17,6%`** de tasa de renovación). Sustenta los modos **Radicación Real** y **Sede Física**. |
| **`esfm_ua_48.xlsx` y `esfm_ua_48_cubierta.xlsx`** | Techos presupuestarios y cobertura actual de las **`48` ESFM/UA** del país (Techo nacional: **`824`**, Cubierta registrada: **`506`**, Libre base: **`318`**). |
| **`REQUERIMIENTO DEPARTAMENTAL.xlsx`** | Solicitudes oficiales remitidas por las **9 Direcciones Departamentales de Educación** para la Admisión 2027: **`4.899` cupos** en las 22 especialidades regulares ESFM más **`452`** requerimientos de áreas específicas. |

---

## 5. Consolidado de Datos Base por Departamento

| Departamento | Carga Horaria (UIE) | Horas Planilla | Déficit Horas | Ítems Déficit | Cobertura Horaria | UEs Afectadas | Req. Excel 2027 (22 Esp.) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **CHUQUISACA** | `107.928` | `76.598` | `31.330` | `306` | `71,0%` | `1.025` | `233 pl.` |
| **LA PAZ** | `402.908` | `213.252` | `189.656` | `1.843` | `52,9%` | `3.002` | `445 pl.` |
| **COCHABAMBA** | `213.364` | `94.137` | `119.227` | `1.178` | `44,1%` | `1.844` | `667 pl.` |
| **ORURO** | `56.828` | `28.242` | `28.586` | `289` | `49,7%` | `513` | `222 pl.` |
| **POTOSÍ** | `244.052` | `155.034` | `89.018` | `865` | `63,5%` | `1.661` | `833 pl.` |
| **TARIJA** | `24.860` | `16.973` | `7.887` | `87` | `68,3%` | `315` | `58 pl.` |
| **SANTA CRUZ** | `435.184` | `153.929` | `281.255` | `2.733` | `35,4%` | `2.336` | `1.848 pl.` |
| **BENI** | `134.360` | `81.593` | `52.767` | `511` | `60,7%` | `700` | `398 pl.` |
| **PANDO** | `24.232` | `5.433` | `18.799` | `186` | `22,4%` | `173` | `195 pl.` |
| **TOTAL NACIONAL** | **`1.643.716`** | **`825.191`** | **`818.525`** | **`7.912`** | **`50,2%`** | **`11.569`** | **`4.899 pl.`** |

---

## 6. Catálogo Oficial de las 22 Especialidades y Niveles

| Nivel Educativo | Especialidades Oficiales del SEP |
| :--- | :--- |
| **1. Educación Inicial** | `EDUCACIÓN INICIAL EN FAMILIA COMUNITARIA` |
| **2. Educación Primaria** | `EDUCACIÓN PRIMARIA COMUNITARIA VOCACIONAL` |
| **3. Educación Secundaria** | `ARTES PLÁSTICAS Y VISUALES` · `CIENCIAS NATURALES: BIOLOGÍA - GEOGRAFÍA` · `CIENCIAS NATURALES: FÍSICA - QUÍMICA` · `CIENCIAS SOCIALES` · `COMUNICACIÓN Y LENGUAJES: LENGUA CASTELLANA` · `COMUNICACIÓN Y LENGUAJES: LENGUA EXTRANJERA (INGLÉS)` · `COSMOVISIONES, FILOSOFÍAS Y SICOLOGÍA` · `EDUCACIÓN FÍSICA Y DEPORTES` · `EDUCACIÓN MUSICAL` · `MATEMÁTICA` · `VALORES, ESPIRITUALIDAD Y RELIGIONES` |
| **4. Técnica Tecnológica (BTH)** | `AGROPECUARIA` · `CARPINTERÍA INDUSTRIAL EN MADERA Y METAL` · `ELECTRICIDAD Y ELECTRÓNICA` · `ELECTROMECÁNICA` · `INDUSTRIA TEXTIL Y CONFECCIÓN` · `MECÁNICA AUTOMOTRIZ` · `MECÁNICA INDUSTRIAL` · `TRANSFORMACIÓN DE ALIMENTOS Y GASTRONOMÍA` |
| **5. Educación Especial** | `EDUCACIÓN ESPECIAL PARA PERSONAS CON DISCAPACIDAD` |

---

## 7. Metodología Estadística y Matemática

### 7.1 Proyección Demográfica: Consenso Híbrido (INE + ARIMA)
$$\text{Consenso Híbrido}_t = 0{,}50 \times (\text{Población INE}_t \times \text{Tasa Cobertura}_t) + 0{,}50 \times \text{Inercia ARIMA(1,1,0)}_t$$

- **Inercia `ARIMA(1,1,0)`:** Diferencia la matrícula histórica ($d=1$: $\Delta Y_t = Y_t - Y_{t-1}$) y estima el parámetro autorregresivo ($\phi_1 \approx +0{,}9298$), proyectando cambios anuales amortiguados ($\Delta \hat{Y}_t = 0{,}9298 \cdot \Delta Y_{t-1}$).
- **Modelo Planificado (`INE × Cobertura`):** Multiplica la población escolar proyectada por el INE por la Tasa de Cobertura proyectada (`88,85%` en 2026 $\rightarrow$ `89,34%` en 2027 $\rightarrow$ `89,78%` en 2028 $\rightarrow$ `90,17%` en 2029 $\rightarrow$ `90,52%` en 2030 $\rightarrow$ `90,83%` en 2031).
- **Calibración entera (Hamilton / Mayores Restos):** Garantiza que la suma de los **9 departamentos** y de los **niveles** cuadre exactamente con el total nacional (`2.815.162` en 2026 $\rightarrow$ `2.623.784` en 2031, variación nacional de **`-6,80%`**).

| Nivel Educativo | Variación 2026→2031 (Nacional) | Variación 2026→2031 (Ejemplo: La Paz) | Criterio de asignación |
| :--- | :---: | :---: | :--- |
| **Educación Inicial** | `-4,49%` | `-4,73%` (`66.835 → 63.675`) | Especialidad de Inicial |
| **Educación Primaria** | `-9,17%` | `-9,92%` (`325.726 → 293.412`) | Especialidad de Primaria |
| **Educación Secundaria** | `-2,13%` | `-2,85%` (`307.183 → 298.440`) | Especialidades de Secundaria |
| **Técnica Tecnológica (BTH)** | `-2,13%` | `-2,85%` | Usa la serie de Secundaria |
| **Educación Especial** | `-6,80%` | `-7,91%` (`699.744 → 644.383`) | Usa el promedio general del territorio |

### 7.2 Fórmulas del Balance Predictivo y Ejemplo Verificado
Para cada **Departamento × Especialidad** y gestión de corte $t \in \{2027, 2028, 2029, 2030, 2031\}$:

1. **Déficit Ajustado en Aula:** $\text{Déficit SIE} + \text{round}(\text{Bolsa BTH} \times \%\text{Absorción BTH})$
2. **Subtotal de Necesidad:** $\text{Déficit Ajustado} + \text{Jubilación} + \text{Prejubilación} + \text{Sustitución No Pertinentes}$
3. **Demanda Bruta Ajustada:** $\text{round}\big(\text{Subtotal} \times (1 + \%\text{ARIMA Nivel} / 100)\big)$
4. **Necesidad Neta (Brecha):** $\text{Demanda Bruta} - \text{Egresados ESFM}_t$

> **Ejemplo paso a paso — La Paz al 2031 (`20%` Jub., `10%` Prejub., `30%` No Pert., `82%` Titulación, Radicación Real):**  
> - `2.305` (Déficit SIE base) `+ 154` (BTH al `70%`, o `+ 187` al `85%` = `2.492`) `+ 1.415` (Jubilación) `+ 261` (Prejubilación) `+ 946` (No Pertinentes) = **`5.081`** subtotal (al `70%` BTH).  
> - Aplicando el ajuste demográfico por nivel (equivalente ponderado `-4,45%`) $\rightarrow$ **`4.855` Demanda Bruta**.  
> - Descontando egresados ESFM por especialidad y sumando **solo saldos positivos (`> 0`)** $\rightarrow$ **`+2.000` docentes** de brecha real.

---

## 8. Rúbrica de los 5 Criterios de Evaluación para Asignación de ESFM

En la vista **Apertura Plazas (5 Años)** (`02 · Balance Predictivo`), antes de asignar una ESFM/UA a una especialidad en la columna **`ESFM A ASIGNAR`**, el equipo técnico debe evaluar cinco criterios institucionales:

| N° | Criterio | Qué verifica en campo / gabinete | Regla e impacto |
| :-: | :--- | :--- | :--- |
| **1** | **Continuidad de la oferta formativa** | Si la ESFM/UA tiene experiencia reciente o cohorte previa en la especialidad para garantizar continuidad académica. | Evalúa trayectoria institucional. |
| **2** | **Naturaleza institucional** | Pertinencia de la ESFM/UA según su vocación histórica, ubicación geográfica (urbana/rural) y ámbito lingüístico. | Verifica coherencia territorial y cultural. |
| **3** | **Equipamiento especializado** | Existencia de talleres, laboratorios, instrumentos o maquinaria exigidos por la especialidad (especialmente en BTH, Física–Química, Artes, Música). | Previene habilitar especialidades técnicas sin taller. |
| **4** | **Capacidad de infraestructura** | Disponibilidad física de aulas, ambientes administrativos y espacios pedagógicos para recibir un nuevo paralelo. | Evita hacinamiento institucional. |
| **5** | **Techo de planillas y disponibilidad de ítems** | Saldo presupuestario real de la ESFM/UA (`Techo - Ocupados = Libre`) para sostener la planta docente requerida. | **Al marcar `Cumple`, descuenta automáticamente `-1` del saldo libre de esa ESFM.** |

- **Estados disponibles por criterio:** **`Cumple`** (verde), **`No cumple`** (rojo), **`Pendiente`** (ámbar) y **`No aplica`** (neutro; se excluye del denominador del puntaje).
- **Cálculo del puntaje:** Si se evalúan los 5 criterios y `3` son `Cumple`, `1` es `No cumple` y `1` es `No aplica`, el puntaje mostrado es **`3/4`**. El detalle completo es consultable con un clic y se exporta en PDF y Excel.

---

## 9. Puntos Clave a Considerar y Casos Especiales

1. **Especialidades cubiertas vs. déficit real (no compensar saldos negativos):**  
   En cualquier departamento pueden coexistir especialidades con superávit (ej. Educación Inicial) y especialidades con déficit (ej. Primaria o Secundaria). El sistema **nunca resta** saldos negativos al total departamental (por ejemplo, Beni registra **`+330`** de déficit real y no `-53`).
2. **Especialidades sin historial reciente (`2022–2026`):**  
   Si una especialidad presenta déficit en un departamento pero ninguna ESFM la ofertó en los últimos 5 años, `05 · Admisiones ESFM` la agrupa como **tarjeta movible** para que pueda asignarse manualmente a una ESFM receptora (habilitación nueva).
3. **Diferencias entre `Req. Excel 2027` y oferta regular ESFM:**  
   - Algunos pedidos departamentales corresponden a especialidades ESFM que no cuentan con sede asignada en ese departamento (ej. `MECÁNICA INDUSTRIAL` en La Paz) y se listan por separado como *Sin ESFM*.  
   - Otros pedidos pertenecen a áreas técnicas o específicas fuera de las **22 especialidades regulares ESFM** (ej. *Sistemas Informáticos*, *Parvularia*, *Procurador Legal*), mostrándose como *Otros requerimientos en Excel* para no mezclarlos con la oferta regular.
4. **Educación Especial en proyecciones ARIMA:**  
   Debido a que la serie de proyección de matrícula desagrega `Inicial`, `Primaria` y `Secundaria`, `EDUCACIÓN ESPECIAL PARA PERSONAS CON DISCAPACIDAD` utiliza la variación demográfica general del territorio (`-6,80%` nacional; `-7,91%` en La Paz).
5. **ESFM/UA con techo libre en cero o negativo (`Libre <= 0`):**  
   Cuando `Cubierta >= Techo`, el sistema alerta en rojo dentro del Criterio 5 (*Sin ítems libres*). En esos casos se recomienda priorizar otras ESFM del mismo departamento con saldo libre positivo o gestionar reasignación presupuestaria antes de aprobar la convocatoria.
6. **Cobertura gradual `2027` vs. `2028–2031`:**  
   Si un departamento tiene un tope operativo de paralelos para la gestión `2027` menor al déficit total al `2031`, el sistema y el **Acta Técnica PDF** separan claramente el **Tope Admisión 2027** del saldo **Pendiente 2028–2031** para su cobertura escalonada.

---

## 10. Seguridad, Roles Institucionales y Módulos del Sistema

### 10.1 Roles de Usuario (`/login`)
- **`Administrador`:** Acceso total a los 7 módulos, edición de parámetros del Balance Predictivo, llenado y guardado del Plan Quinquenal (`2027–2031`), evaluación de ESFM, exportación de Actas/Excel y administración de catálogos (`/admin/especialidades`).
- **`Veedor`:** Acceso de **solo lectura y fiscalización** a los módulos habilitados dentro de los 7 botones principales del tablero, sin permisos de modificación ni acceso a rutas administrativas.

### 10.2 Resumen de los 7 Módulos y Reportes Exportables
| Módulo | Función principal | Salida / Respaldo oficial |
| :--- | :--- | :--- |
| **`01 · Dashboard Ejecutivo`** | Diagnóstico país en 5 pestañas: Matrícula, Matriz de Calor, Egresados, Pertinencia y Migración. | **Informe Data Science PDF** |
| **`02 · Balance Predictivo`** | Simulador de políticas, Proyección Multianual y **Plan Quinquenal `2027–2031`** con `ESFM A ASIGNAR`, 5 criterios y colores por fila. | **Informe Balance PDF**, **`PDF {Año}`** separado por departamento y **`Excel {Año}`** de 2 hojas (`CENTRALIZADOR` + `DETALLE_ESFM_CRITERIOS`) |
| **`03 · Resumen Departamental`** | Tablas anuales (`2027–2031`) de jubilación, prejubilación y variación demográfica por nivel. | Consulta departamental |
| **`04 · Matrícula ESFM`** | Histórico `2022–2026` por departamento, ESFM/UA, especialidad y año de estudio. | Consulta tabular y gráfica |
| **`05 · Admisiones ESFM`** | Frecuencia de convocatorias (`1° Año`), ajuste manual con tope departamental, techos ESFM, cajas movibles y comparación vs. `REQUERIMIENTO DEPARTAMENTAL.xlsx`. | **Acta Técnica PDF** por departamento con firmas |
| **`06 · UIE / SIE UE`** | Déficit horario e ítems en las `16.273` Unidades Educativas por materia y territorio. | Consulta filtrable |
| **`07 · Cartografía Oficial`** | Mapa nacional georreferenciado con capas de pertinencia y jubilación por unidad educativa. | Ficha georreferenciada por UE |

---

## 11. Glosario Técnico

- **Paralelo:** Curso o grupo de formación inicial en una ESFM/UA.
- **Plaza:** Cupo individual de estudiante (`Paralelos × Cupo por paralelo`).
- **Ítem (88 horas):** Unidad presupuestaria estándar equivalente a la carga horaria de referencia para cubrir horas descubiertas en aula.
- **Radicación Real (Ejercicio Docente):** Asignación de egresados según el departamento donde trabajan efectivamente en planilla SEP.
- **Sede Física (Lugar de Egreso):** Asignación de egresados según el departamento donde funciona la ESFM de formación.
- **Techo / Ocupado / Libre:** Límite presupuestario de paralelos/ítems de cada ESFM/UA, paralelos ocupados y saldo disponible.
- **Bolsa BTH:** Bolsa nacional de `88.063` horas genéricas de Técnica Tecnológica distribuidas equitativamente (`1/8`) entre las 8 especialidades BTH.

---

## 12. Protocolo Operativo para Mesas Técnicas Departamentales

1. **Acordar parámetros nacionales** en `02 · Balance Predictivo` (tasas de jubilación, prejubilación, pertinencia, absorción BTH, titulación y criterio de radicación) y guardar la configuración.
2. **Validar brechas por departamento y especialidad** verificando `Demanda Bruta`, `Egresados` y `Necesidad Neta` (`> 0`).
3. **Programar la apertura quinquenal (`2027–2031`)** asignando plazas por año y evaluando cada ESFM candidata con los **5 criterios institucionales**, verificando el **Libre restante** en el Criterio 5.
4. **Conciliar cupos y techos en `05 · Admisiones ESFM`** frente al requerimiento departamental y los techos de cada ESFM/UA.
5. **Emitir y suscribir los respaldos documentales** (`Acta Técnica PDF`, `PDF {Año}` por departamento y `Excel Centralizador` de 2 hojas) como constancia transparente del proceso de admisión.
