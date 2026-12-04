# Historia, Datos y Guía Práctica del Sistema de Admisión ESFM (2027–2031)

**Dirección General de Formación de Maestros (DGFM) — Ministerio de Educación**  
**Explicación clara para todo público: qué documentos se usaron, cómo se proyectó el futuro educativo y cómo funciona cada pantalla del sistema**

---

## 1. La Idea Central: ¿Por qué se construyó este sistema?

Cada año, decidir cuántos nuevos estudiantes deben ingresar a las **46 Escuelas Superiores de Formación de Maestros (ESFM) y Unidades Académicas (UA)** es como preparar la cosecha con **cinco años de anticipación**: quien entra hoy a 1° Año recién saldrá a dar clases dentro de cinco gestiones.

Si se abren demasiados cupos en una especialidad donde ya sobran profesores, los nuevos maestros no encuentran ítem. Si se cierran cupos donde los maestros están por jubilarse o donde la población escolar sigue creciendo, las escuelas se quedan sin docentes.

Hasta ahora, esa información estaba repartida en planillas sueltas, archivos Excel gigantes y reportes separados. Este proyecto **reúne todas esas piezas en un solo tablero inteligente** para responder con evidencia real:

1. **¿Cómo está hoy la educación en aulas y escuelas?** $\rightarrow$ *Dashboard Ejecutivo*
2. **¿Cuántos maestros harán falta o sobrarán de aquí al 2031?** $\rightarrow$ *Balance Predictivo*
3. **¿Cuántas plazas abrimos para 2027, en qué ESFM y en qué especialidades?** $\rightarrow$ *Admisión ESFM*

---

## 2. Los Documentos y Bases de Datos: ¿Qué usamos y para qué sirvió cada uno?

Para que ninguna cifra sea inventada, el sistema se construyó cruzando **9 fuentes reales** del Ministerio de Educación, el INE y las Direcciones Departamentales, más una **base de datos en la nube (Supabase)**:

### A. Los Documentos de Estudiantes y Población (La Demanda en las Aulas)
1. **Censo y Proyección de Población (`-INE PROYECCION POR EDAD 2024-2034.xlsx`)**
   - *Qué es:* El conteo oficial del INE de cuántos niños y adolescentes entre **4 y 17 años** habrá en Bolivia cada año hasta 2034.
   - *Para qué sirvió:* Para saber si en un departamento habrá más niños o menos niños en edad de ir al colegio.
2. **Matrícula Histórica (`-INE MATRICULA 2011-2025.xlsx`)**
   - *Qué es:* La historia de cuántos estudiantes realmente se inscribieron en Bolivia durante 15 años.
   - *Para qué sirvió:* Para medir el ritmo real de crecimiento o caída de las inscripciones año tras año.
3. **Cierre Real en Aula (`-SIE TOTAL EST INC-PRI-SEC 2026.xlsx`)**
   - *Qué es:* El registro auditado del Sistema de Información Educativa (SIE) de **2026**, con **2.815.162 estudiantes** en Inicial, Primaria y Secundaria.
   - *Para qué sirvió:* Fue nuestro **"punto de anclaje real"**. Todas las proyecciones arrancan exactamente desde esta cifra verificada.
4. **Tasa de Cobertura Escolar (`tasa de cobertura 2012-2024.xlsx`)**
   - *Qué es:* El porcentaje de niños en edad escolar que efectivamente están dentro del sistema educativo.
   - *Para qué sirvió:* Para no asumir que el 100% de la población se inscribe, sino proyectar cómo la cobertura va subiendo suavemente (`88,85%` en 2026 hacia `90,83%` en 2031).

### B. Los Documentos de Maestros y Colegios (Dónde faltan profesores hoy)
5. **Padrón Docente y Pertinencia (`pertinencia.xlsx` / Padrón SEP–SICH)**
   - *Qué es:* La radiografía de los **168.758 maestros** activos de Bolivia. Dice qué edad tienen, qué especialidad estudiaron y qué materia están dictando hoy.
   - *Para qué sirvió:* Para descubrir tres cosas clave:
     - Quiénes ya tienen **60 o más años** (candidatos a jubilarse).
     - Quiénes se jubilarán en los próximos 5 años (**prejubilados 2026–2031**).
     - Quiénes están dictando materias fuera de su especialidad (**Baja o Sin Pertinencia**, por ejemplo un maestro de otra área enseñando Inglés o Física).
6. **Déficit de Carga Horaria (`UIE UNIDAD EDUCATIVA DEFICIT.xlsx` y `Reporte_Deficit_Por_Materia_Oct2026.xlsx`)**
   - *Qué es:* El detalle de **16.273 Unidades Educativas** comparando las horas trabajadas en aula contra las horas pagadas en planilla fiscal.
   - *Para qué sirvió:* Para detectar dónde faltan ítems hoy y aislar las **88.063 horas del Bachillerato Técnico Humanístico (BTH)**, que el sistema reparte en partes iguales (`1/8`) entre las 8 carreras técnicas.

### C. Los Documentos de ESFM, Migración y Pedidos Departamentales (La Oferta)
7. **Estudiantes en Formación (`inscritos2022-2026.xlsx` / `INSCRITOS ESFM 2016 - 2026.xlsx`)**
   - *Qué es:* La lista de jóvenes inscritos de `1°` a `5° Año` en las **46 ESFM/UA** y **22 especialidades oficiales**, con una base de **17.597 inscritos** que egresarán entre 2027 y 2031.
   - *Para qué sirvió:* Tuvo un **doble uso**:
     - Saber cuántos nuevos profesores ya vienen en camino para los próximos 5 años.
     - Contar **cuántas veces se abrió realmente cada especialidad** desde 2022 mirando únicamente los ingresos de `1° Año` (con al menos `10` estudiantes).
8. **Migración y Radicación Real (`migracion_planilla_2024_2025_2026.xls` / `datos_migracion_estudiantes.xlsx`)**
   - *Qué es:* El cruce de **35.474 egresados** comparando en qué departamento estudiaron vs. en qué departamento están cobrando su sueldo hoy en planilla SEP.
   - *Para qué sirvió:* Para descubrir un fenómeno real: muchos estudiantes se forman en una ESFM de un departamento (ej. Beni o Chuquisaca), pero luego migran a trabajar a otro (ej. Santa Cruz o La Paz).
9. **Pedidos de las Direcciones Departamentales (`REQUERIMIENTO DEPARTAMENTAL.xlsx`)**
   - *Qué es:* Las solicitudes oficiales enviadas por los **9 departamentos** para la Admisión 2027 (**4.899 cupos** en carreras ESFM oficiales y **452** de áreas específicas).
   - *Para qué sirvió:* Para comparar lo que cada departamento *pide* abrir contra lo que el Balance Predictivo demuestra que *realmente necesita*.

### D. La Base de Datos en la Nube (`Supabase`)
- **Tabla `esfm_configuraciones`:** Guarda automáticamente los porcentajes elegidos en el simulador, el tamaño de paralelo (`30` o `35` estudiantes), las plazas ajustadas manualmente por ESFM y las especialidades nuevas habilitadas.
- *Para qué sirve:* Para que el equipo técnico pueda configurar un escenario hoy, cerrar la computadora o abrirla en otra oficina y encontrar exactamente el mismo trabajo guardado.

---

## 3. ¿Cómo se Proyectó el Futuro sin Adivinar?

En lugar de usar un solo número, el sistema combina **dos miradas**:

1. **La mirada planificada (Población INE × Cobertura):** Es como ver el mapa demográfico. Si nacen menos niños en un departamento, habrá menos alumnos en Primaria en los próximos años; si la cobertura escolar mejora, parte de esos jóvenes que antes no asistían ahora sí irán a Secundaria.
2. **La mirada estadística (`ARIMA`):** Es como mirar el velocímetro del vehículo. Analiza cómo subió o bajó la matrícula real en los últimos años (`2011–2026`) y proyecta esa inercia suavizándola año a año para que no dé saltos bruscos.

Al unir ambas miradas (**50% Planificado + 50% Inercia ARIMA**), obtenemos el **Consenso Híbrido**: una proyección equilibrada que respeta tanto los datos del Censo como la realidad reciente de las escuelas. Además, se ajustó matemáticamente para que la suma de los 9 departamentos y de los niveles (`Inicial`, `Primaria`, `Secundaria`) cuadre **exactamente** con el total de Bolivia.

---

## 4. Qué Hace y Cómo se Usa Cada Pantalla Principal

### 4.1 `01 · Dashboard Ejecutivo` (La Radiografía del País)

Es la pantalla para entender **el porqué** de las cosas antes de tomar decisiones. Tiene **5 pestañas** y un botón para descargar un informe PDF de Ciencia de Datos:

1. **Proyección de Matrícula (2011–2031):** Muestra en un gráfico interactivo cómo evolucionó la matrícula desde 2011 y hacia dónde va hasta 2031. Al pasar el ratón por cualquier año, muestra la población INE, los inscritos reales/proyectados y la **Tasa de Cobertura (%)**. Se puede filtrar por departamento y por nivel.
2. **Matriz de Calor — Déficit de Ítems:** Un tablero de colores que permite ver en segundos en qué cruce de **Especialidad × Departamento** faltan más horas en aula.
3. **Proyección Egresados ESFM:** Muestra cuántos estudiantes ya están dentro de las ESFM y en qué año se titularán (`2027` a `2031`), permitiendo probar distintos porcentajes de titulación.
4. **Pertinencia Curricular Docente:** Resume cuántos de los `168.758` docentes enseñan en su especialidad (`Alta`) y cuántos están cubriendo materias que no les corresponden (`Baja` o `Sin Pertinencia`).
5. **Migración Docente:** Muestra cuántos profesores entran, salen o permanecen en cada departamento (`6.580` entrantes, `4.522` salientes, `17,6%` de renovación), demostrando por qué debemos pensar en dónde trabajan los maestros y no solo dónde estudian.

---

### 4.2 `02 · Balance Predictivo` (El Simulador de Políticas y Necesidades)

Aquí es donde la autoridad educativa **prueba escenarios y toma decisiones**. Compara frente a frente la **Demanda Bruta** (maestros que necesitaremos) contra la **Oferta ESFM** (maestros que se titularán).

#### Cómo se arma la necesidad (Demanda) de forma sencilla:
Imagina que cada especialidad suma cuatro "cajitas" de necesidad:
1. **Déficit en Aulas (SIE) + Horas BTH:** Ítems que faltan hoy en colegios según el cruce de carga horaria de las `16.273` Unidades Educativas (`UIE UNIDAD EDUCATIVA DEFICIT.xlsx`), más el porcentaje que decidamos absorber de la bolsa nacional de `88.063` horas técnicas BTH (repartida en `1/8` por cada carrera técnica).
2. **Jubilación (60+ años):** El porcentaje de maestros mayores de 60 años que se reemplazará.
3. **Prejubilados (2026–2031):** El porcentaje de maestros que se jubilarán en los próximos 5 años.
4. **Sustitución de No Pertinentes:** El porcentaje de docentes sin especialidad pertinente (`Baja` + `Sin Pertinencia`, con opción de incluir `Media`) que se irá reemplazando por nuevos titulados.

A la suma de esas 4 cajitas se le aplica el **ajuste demográfico por nivel educativo (Consenso Híbrido INE + ARIMA 2026→2031)** y la **Tasa de Cobertura %**, para reflejar si la matrícula escolar de ese nivel y departamento crece o cae:

| Nivel Educativo                         | Variación 2026→2031 (Nacional) | Variación 2026→2031 (Ejemplo: La Paz) | Cómo se aplica en el modelo              |
| :-------------------------------------- | :----------------------------: | :-----------------------------------: | :--------------------------------------- |
| **Educación Inicial**                   |            `-4,49%`            |     `-4,73%` (`66.835 → 63.675`)      | Especialidad de Inicial                  |
| **Educación Primaria**                  |            `-9,17%`            |    `-9,92%` (`325.726 → 293.412`)     | Especialidad de Primaria                 |
| **Educación Secundaria**                |            `-2,13%`            |    `-2,85%` (`307.183 → 298.440`)     | Especialidades de Secundaria             |
| **Técnica Tecnológica (BTH)**           |            `-2,13%`            |               `-2,85%`                | Usa la proyección de Secundaria          |
| **Educación Especial / Promedio Depto** |            `-6,80%`            |    `-7,91%` (`699.744 → 644.383`)     | Usa el promedio general del departamento |

> **Ejemplo real — ¿De dónde salen los `+2.000` docentes de brecha en La Paz (2031)?**
> Con los parámetros base del simulador (`20%` Jubilación, `10%` Prejubilación, `30%` No Pertinentes Baja/Sin, `82%` Titulación por Radicación Real al `2031`):
> 1. **Déficit SIE (Aula) = Déficit base + BTH absorbido:** La base en aulas de La Paz es `2.305` ítems. Al sumar el porcentaje de absorción BTH configurado (`70%` = `+154` ítems $\rightarrow$ **`2.459`**; con `85%` = `+187` ítems $\rightarrow$ **`2.492`**), se obtiene el **Déficit Aula (SIE)** mostrado en pantalla y en el Acta PDF.
> 2. **Reemplazo docente:** `1.415` por jubilación + `261` por prejubilación + `946` por sustitución de no pertinentes = **`2.622`**.
> 3. **Subtotal antes del ajuste demográfico:** `2.459 + 2.622` = **`5.081` docentes**.
> 4. **Ajuste demográfico promedio por nivel (INE + ARIMA):** Al multiplicar cada especialidad por el porcentaje de su nivel (`-4,73%` Inicial, `-9,92%` Primaria, `-2,85%` Secundaria/Técnica, `-7,91%` Especial — equivalente a un ajuste ponderado de **`-4,45%`**), la Demanda Bruta baja de `5.081` a **`4.855` docentes**.
> 5. **Cruce contra Oferta ESFM y suma de déficit:** Al restar los egresados ESFM proyectados (2027–2031) en cada especialidad y sumar únicamente las especialidades que quedan con saldo positivo (`brecha > 0`), el departamento obtiene **`+2.000` docentes de brecha** (`79 paralelos` al 2031).

#### Cómo se compara contra los futuros maestros (Oferta):
Frente a esa necesidad, ponemos a los **Egresados Titulados ESFM** (ajustables de `50%` a `100%` de titulación y por año de corte `2027` a `2031`), eligiendo con un clic si queremos evaluarlos según:
- **1. Ejercicio Docente (Radicación Real):** Dónde terminan trabajando realmente.
- **2. Lugar de Egreso (Sede Física):** Dónde está ubicada la ESFM que los forma.

#### El resultado: Brecha Neta y Plazas
- Si el resultado es **positivo (`+`, rojo)**: **Faltan maestros.** Con el control deslizante de **Estudiantes por Plaza (`30` o `35` por paralelo)**, el sistema traduce automáticamente cuántos paralelos hay que abrir (ej.: si faltan `150` maestros y cada paralelo tiene `30` estudiantes, dice **`Necesita abrir 5 plazas`**).
- Si el resultado es **negativo o cero (`−` / `0`, verde)**: **Oferta Cubierta.** Ya hay suficientes maestros en camino; no conviene abrir cupos.
- Todo lo que mueves se guarda automáticamente en **Supabase** y puedes descargar un **Informe PDF** o abrir el **Resumen Departamental** para ver jubilaciones y ARIMA año por año.

---

### 4.3 `Admisión ESFM` (`04 · Matrícula ESFM` y `05 · Convocatorias ESFM`)

Una vez que el Balance Predictivo dice *"en este departamento faltan tantas plazas en esta especialidad"*, estos dos módulos resuelven **dónde y cómo habilitarlas**.

#### `04 · Matrícula Histórica ESFM (2022–2026)`
Permite explorar, departamento por departamento y ESFM por ESFM, cuántos jóvenes cursaron `1°`, `2°`, `3°`, `4°` y `5° Año` en cada una de las 22 especialidades, tanto en tablas desplegables como en gráficos.

#### `05 · Convocatorias ESFM y Habilitación de Plazas (2022–2026 → 2027)`
Es el módulo de **cierre operativo y emisión de Actas**:

1. **Cuenta cuántas veces se abrió cada especialidad (sin engañarse):**
   - Solo mira a los ingresantes de **`1° Año`** entre 2022 y 2026, para no contar dos veces al mismo grupo cuando pasa de curso.
   - Ignora grupos menores a **10 estudiantes** (rezagados o convalidaciones que no fueron una convocatoria real).
   - Ordena las especialidades de **mayor a menor frecuencia** (`5 veces` hasta `1 vez`), con opción de ocultar los años `2022–2026` para ver solo el resumen.
2. **Reparte automáticamente las plazas entre las ESFM:**
   - Lee la configuración guardada en Balance Predictivo y distribuye las plazas necesarias de cada departamento entre las ESFM que históricamente abrieron esa especialidad (dando más peso a las que la abrieron más veces y más recientemente).
   - Permite ajustar manualmente **`-` / `+`** las plazas en cualquier especialidad (incluso en las cubiertas) y agregar nuevas especialidades a cualquier ESFM.
3. **Resuelve especialidades faltantes con "Cajas Movibles":**
   - Si un departamento necesita una especialidad que ninguna ESFM abrió en los últimos 5 años, aparece abajo como una **caja movible** que puedes **arrastrar y soltar** sobre la ESFM donde quieras habilitarla por primera vez.
4. **Compara contra lo que pidieron los departamentos (`Req. Depto 2027`):**
   - Muestra cuántos estudiantes pidió cada departamento en `REQUERIMIENTO DEPARTAMENTAL.xlsx` (incluyendo el reparto proporcional de *Técnica Tecnológica General* en Cochabamba, La Paz y Santa Cruz) frente a la **Brecha Depto**, alertando al instante si están pidiendo de más o de menos.
5. **Genera el Acta Oficial en PDF:**
   - Con un clic en **Acta PDF**, descarga un documento formal con el membrete del **Ministerio de Educación** (`fondo_doc.jpg`), mostrando exactamente qué porcentajes de jubilación, prejubilados, BTH y titulación se configuraron (y a cuántos docentes/ítems equivalen en ese departamento), las plazas asignadas por ESFM y el espacio para firmas.

---

## 5. Otros Módulos de Apoyo Territorial

- **`03 · Resumen Departamental`:** Muestra en dos tablas limpias cuántos maestros se jubilan/prejubilan por departamento y cuánto crece o cae la población escolar cada año (`2027–2031`) por nivel educativo.
- **`06 · UIE / SIE UE`:** Permite revisar el déficit de horas y de ítems (de 88 horas) de las `16.273` Unidades Educativas por materia y especialidad.
- **`07 · Cartografía Oficial`:** Mapa interactivo de Bolivia con más de `16.200` colegios georreferenciados, agrupados por colores según la gravedad de su déficit de pertinencia o jubilaciones, y con ficha individual al hacer clic en cualquier establecimiento.
