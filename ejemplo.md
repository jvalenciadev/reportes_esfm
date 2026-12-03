# Cómo se Calcula la Proyección **Consenso Híbrido (INE + ARIMA)** en el Sistema ESFM (2027–2031)

Este documento explica paso a paso —con los **datos reales de Bolivia** presentes en [`src/data/matricula_proyeccion.json`](src/data/matricula_proyeccion.json) y [`src/lib/demografiaProyeccion.ts`](src/lib/demografiaProyeccion.ts)— cómo se construye la proyección demográfica usada en el **Dashboard Ejecutivo**, **Resumen Departamental** y **Balance Predictivo 2031**.

El **Consenso Híbrido** combina dos enfoques complementarios en partes iguales:

$$\text{Consenso Híbrido}_t = 0.50 \times \text{Modelo Planificado (INE × Cobertura)}_t + 0.50 \times \text{Inercia ARIMA(1,1,0)}_t$$

---

## Parte A: Componente 1 — Inercia Estadística `ARIMA(1,1,0)`

### Paso 1: Hacer la serie estacionaria ($d = 1$)

La matrícula escolar real (`matricula_real`) tiene una tendencia cambiante (creció hasta 2023 y comenzó a descender desde 2024). Para quitar el nivel absoluto y trabajar con el ritmo anual de cambio, restamos a cada gestión el valor del año anterior ($\Delta Y_t = Y_t - Y_{t-1}$):

| Gestión ($t$) | Matrícula Real ($Y_t$) | Diferencia Anual ($\Delta Y_t = Y_t - Y_{t-1}$) |
| :--- | :---: | :--- |
| **2021** | `2.929.471` | — |
| **2022** | `2.945.072` | $2.945.072 - 2.929.471 = \mathbf{+15.601}$ |
| **2023** | `2.951.164` | $2.951.164 - 2.945.072 = \mathbf{+6.092}$ |
| **2024** | `2.940.515` | $2.940.515 - 2.951.164 = \mathbf{-10.649}$ |
| **2025** | `2.898.901` | $2.898.901 - 2.940.515 = \mathbf{-41.614}$ |
| **2026** | `2.815.162` | $2.815.162 - 2.898.901 = \mathbf{-83.739}$ |

La serie de cambios anuales es: `+15.601`, `+6.092`, `-10.649`, `-41.614`, `-83.739`.

---

### Paso 2: Cómo se estima el parámetro autorregresivo ($\phi_1$) a mano vs. Software ($p = 1$)

Observa el patrón de los cambios: cuando un año cae con fuerza (`-41.614` en 2025), el siguiente sigue cayendo (`-83.739` en 2026). Eso significa que hay **inercia / continuidad** (no rebote), por lo que $\phi_1$ será **positivo**.

#### Cálculo a mano por Mínimos Cuadrados Ordinarios (OLS) sobre 2022–2026

1. **Promedio ($\mu$) de los 5 cambios:**
   $$\mu = \frac{15.601 + 6.092 - 10.649 - 41.614 - 83.739}{5} = \frac{-114.309}{5} = \mathbf{-22.861{,}8}$$

2. **Pares de comparación ($\Delta Y_{t-1}$ vs. $\Delta Y_t$):**

| Transición | Cambio previo ($\Delta Y_{t-1}$) | Cambio actual ($\Delta Y_t$) | Desv. previa ($x_t = \Delta Y_{t-1} - \mu$) | Desv. actual ($y_t = \Delta Y_t - \mu$) | Producto ($x_t \cdot y_t$) | Cuadrado ($x_t^2$) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 2022 $\rightarrow$ 2023 | `+15.601` | `+6.092` | `+38.462,8` | `+28.953,8` | `+1.113.644.219` | `1.479.386.984` |
| 2023 $\rightarrow$ 2024 | `+6.092` | `-10.649` | `+28.953,8` | `+12.212,8` | `+353.606.969` | `838.322.534` |
| 2024 $\rightarrow$ 2025 | `-10.649` | `-41.614` | `+12.212,8` | `-18.752,2` | `-229.016.868` | `149.152.484` |
| 2025 $\rightarrow$ 2026 | `-41.614` | `-83.739` | `-18.752,2` | `-60.877,2` | `+1.141.581.430` | `351.645.005` |
| **Totales ($\sum$)** | — | — | — | — | **`+2.379.815.750`** | **`2.818.507.007`** |

3. **Pendiente ($\phi_1$):**
   $$\phi_1 = \frac{\sum (x_t \cdot y_t)}{\sum x_t^2} = \frac{2.379.815.750}{2.818.507.007} \approx \mathbf{+0{,}8444}$$

#### Significado del signo de $\phi_1$

| Signo de $\phi_1$ | Comportamiento histórico | Efecto en la proyección |
| :--- | :--- | :--- |
| **Positivo** (ej. $+0{,}84$ / $+0{,}93$) | Los cambios tienen **inercia** (un año de caída anticipa más caída). | **Continuidad amortiguada**: la caída continúa, pero desacelerándose año a año. |
| **Negativo** (ej. $-0{,}80$) | Los datos **alternan** (sube, baja, sube, baja). | **Rebote / compensación**: un valor bajo empuja al siguiente hacia arriba. |
| **Cercano a $0$** | Ruido aleatorio sin memoria del año anterior. | **Tendencia promedio** pura. |

> **Nota sobre el ajuste completo (2011–2026) por Máxima Verosimilitud (MLE):**
> Al estimar `ARIMA(1,1,0)` sobre toda la serie histórica 2011–2026 sin deriva constante (`trend='n'`), el modelo estima $\phi_1 \approx \mathbf{+0{,}9298}$ ($\Delta \hat{Y}_t = 0{,}9298 \cdot \Delta Y_{t-1}$). Eso garantiza estabilidad ($|\phi_1| < 1$): la caída se amortigua gradualmente en lugar de volverse explosiva.

---

### Paso 3: Proyección ARIMA(1,1,0) para 2026, 2027 y 2028 (valores reales del sistema)

El modelo `ARIMA(1,1,0)` se ajustó sobre la serie histórica consolidada **2011–2025**, donde el último cambio observado fue `2024 → 2025`:

$$\Delta Y_{2025} = 2.898.901 - 2.940.515 = \mathbf{-41.614}$$

A partir de ese valor, cada año multiplica el cambio del año previo por $\phi_1 \approx 0{,}92983$:

1. **Pronóstico ARIMA 2026 (punto de arranque de la curva ARIMA):**
   - Cambio proyectado: $\Delta \hat{Y}_{2026} = 0{,}92983 \times (-41.614) = \mathbf{-38.694}$
   - Nivel 2026: $\hat{Y}_{2026}^{\text{ARIMA}} = 2.898.901 - 38.694 = \mathbf{2.860.207}$

2. **Pronóstico ARIMA 2027 (de donde sale el `-35.980`):**
   - Cambio proyectado usando $\Delta \hat{Y}_{2026} = -38.694$:
     $$\Delta \hat{Y}_{2027} = 0{,}92983 \times (-38.694) = \mathbf{-35.980}$$
   - Nivel 2027: $\hat{Y}_{2027}^{\text{ARIMA}} = 2.860.207 - 35.980 = \mathbf{2.824.227}$

3. **Pronóstico ARIMA 2028:**
   - Cambio proyectado usando $\Delta \hat{Y}_{2027} = -35.980$:
     $$\Delta \hat{Y}_{2028} = 0{,}92983 \times (-35.980) = \mathbf{-33.455}$$
   - Nivel 2028: $\hat{Y}_{2028}^{\text{ARIMA}} = 2.824.227 - 33.455 = \mathbf{2.790.772}$

Si seguimos hasta 2031:
- **2029**: `2.759.665` ($\Delta = -31.107$)
- **2030**: `2.730.739` ($\Delta = -28.926$)
- **2031**: `2.703.844` ($\Delta = -26.895$)

---

## Parte B: Componente 2 — Modelo Planificado (`Población INE × Tasa de Cobertura SIE`)

El segundo componente usa la proyección poblacional oficial del **Censo / INE** en edad escolar (`modelo_1_ine`) multiplicada por la **Tasa de Cobertura** proyectada (`tasa_cob_pct`).

### ¿Cómo se proyectó la Tasa de Cobertura (`tasa_cob_pct`)?

Exactamente igual: con un modelo **`ARIMA(1,1,0)` amortiguado** sobre la serie histórica de cobertura **2012–2024** (`77,00% → 87,69%`), para que la cobertura siga subiendo pero **desacelerándose suavemente** (sin superar nunca el `100%`):

1. **Diferenciación ($d=1$) de la cobertura histórica reciente:**
   - 2022 $\rightarrow$ 2023: $87{,}01\% - 86{,}25\% = \mathbf{+0{,}76\ pp}$
   - 2023 $\rightarrow$ 2024: $87{,}69\% - 87{,}01\% = \mathbf{+0{,}68\ pp}$
2. **Parámetro autorregresivo ($\phi_1 \approx +0{,}90$):** cada año gana aproximadamente el **90%** de lo que ganó el año anterior ($\Delta C_t \approx 0{,}90 \cdot \Delta C_{t-1}$):
   - **2025:** $+0{,}62\text{ pp} \rightarrow 87{,}69\% + 0{,}62\% = \mathbf{88{,}31\%}$
   - **2026:** $+0{,}54\text{ pp} \rightarrow 88{,}31\% + 0{,}54\% = \mathbf{88{,}85\%}$
   - **2027:** $0{,}54 \times 0{,}90 \approx +0{,}49\text{ pp} \rightarrow 88{,}85\% + 0{,}49\% = \mathbf{89{,}34\%}$
   - **2028:** $0{,}49 \times 0{,}90 \approx +0{,}44\text{ pp} \rightarrow 89{,}34\% + 0{,}44\% = \mathbf{89{,}78\%}$
   - **2029–2031:** $+0{,}39\text{ pp} \rightarrow \mathbf{90{,}17\%}$, $+0{,}35\text{ pp} \rightarrow \mathbf{90{,}52\%}$, $+0{,}31\text{ pp} \rightarrow \mathbf{90{,}83\%}$.

Luego se multiplica la población INE proyectada por esa cobertura (`modelo_1_ine × tasa_cob_pct`):

| Año | Población Escolar INE (`modelo_1_ine`) | Tasa de Cobertura (`tasa_cob_pct`) | Modelo Planificado (`modelo_2_cobertura`) |
| :---: | :---: | :---: | :---: |
| **2026 (Base)** | `3.160.110` | `88,85%` | `2.815.162` |
| **2027** | `3.118.079` | `89,34%` | `2.785.692` |
| **2028** | `3.063.005` | `89,78%` | `2.749.966` |
| **2029** | `2.983.843` | `90,17%` | `2.690.531` |
| **2030** | `2.893.355` | `90,52%` | `2.619.065` |
| **2031** | `2.800.534` | `90,83%` | `2.543.725` |

---

## Parte C: Ensamble Final — **Consenso Híbrido (INE + ARIMA)**

Promediamos 50% Planificado + 50% ARIMA para obtener el **Consenso Híbrido**:

| Año | 50% Planificado (`M2`) | 50% Inercia (`ARIMA`) | **Consenso Híbrido (`modelo_consenso`)** | Variación Acumulada vs. 2026 |
| :---: | :---: | :---: | :---: | :---: |
| **2026 (Base)** | `2.815.162` | `2.860.207` | **`2.815.162`** | `0,00%` |
| **2027** | `2.785.692` | `2.824.227` | $\frac{2.785.692 + 2.824.227}{2} = \mathbf{2.804.960}$ | **`-0,36%`** |
| **2028** | `2.749.966` | `2.790.772` | $\frac{2.749.966 + 2.790.772}{2} = \mathbf{2.770.369}$ | **`-1,59%`** |
| **2029** | `2.690.531` | `2.759.665` | $\frac{2.690.531 + 2.759.665}{2} = \mathbf{2.725.098}$ | **`-3,20%`** |
| **2030** | `2.619.065` | `2.730.739` | $\frac{2.619.065 + 2.730.739}{2} = \mathbf{2.674.902}$ | **`-4,98%`** |
| **2031** | `2.543.725` | `2.703.844` | $\frac{2.543.725 + 2.703.844}{2} = \mathbf{2.623.784}$ | **`-6,80%`** |

### Cómo se aplica en la app ([`demografiaProyeccion.ts`](src/lib/demografiaProyeccion.ts))

1. **Calibración Hamilton por departamento y nivel:** Los 9 departamentos se prorratean con el método de Hamilton (cuota + mayores restos) para que su suma por año sea **exactamente igual** al total nacional tanto en `Inicial`, `Primaria` y `Secundaria` como en el consolidado.
2. **Factor en Balance Predictivo (`getVariacionDemograficaPct`):** Se calcula la variación acumulada desde la base 2026 hasta el año de corte elegido (`2027`–`2031`):
   $$\text{Variación \%} = \frac{\text{Consenso}_{\text{añoCorte}} - \text{Base}_{2026}}{\text{Base}_{2026}} \times 100$$
   Por ejemplo, a nivel nacional al **2031**, $\frac{2.623.784 - 2.815.162}{2.815.162} \times 100 = \mathbf{-6{,}80\%}$, mientras que en departamentos con crecimiento positivo (como Santa Cruz o Pando) o niveles en expansión (Inicial) el porcentaje es positivo (`+`).
