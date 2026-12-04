import { getNivelEspecialidad } from '@/lib/constants/especialidadNiveles';
import { computeDistribucionExactaEgresados } from '@/lib/egresadosAllocation';
import { getVariacionDemograficaPct, NivelDemografico } from '@/lib/demografiaProyeccion';

export type AnioCorteEsfm = 2027 | 2028 | 2029 | 2030 | 2031;

export interface BalanceSimConfig {
  tasaJubilacion: number;
  tasaPrejubilacion: number;
  tasaReemplazoNoPert: number;
  reemplazarMedia: boolean;
  factorTit: number;
  pctAbsorcionBth: number;
  tipoAsignacionEgresados: 'radicacion' | 'local';
  aplicarArima: boolean;
  anioCorte: AnioCorteEsfm;
  cupoPorPlaza: number;
  minEstudiantesParalelo: number;
}

export const DEFAULT_BALANCE_CONFIG: BalanceSimConfig = {
  tasaJubilacion: 20,
  tasaPrejubilacion: 10,
  tasaReemplazoNoPert: 30,
  reemplazarMedia: false,
  factorTit: 82,
  pctAbsorcionBth: 70,
  tipoAsignacionEgresados: 'radicacion',
  aplicarArima: true,
  anioCorte: 2031,
  cupoPorPlaza: 30,
  minEstudiantesParalelo: 10,
};

export const BALANCE_CONFIG_STORAGE_KEY = 'esfm_balance_config_v1';

const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export function loadBalanceConfig(): BalanceSimConfig {
  if (typeof window === 'undefined') return DEFAULT_BALANCE_CONFIG;
  try {
    const raw = window.localStorage.getItem(BALANCE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_BALANCE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BalanceSimConfig>;
    const anio = Number(parsed.anioCorte);
    const anioCorte: AnioCorteEsfm =
      anio === 2027 || anio === 2028 || anio === 2029 || anio === 2030 || anio === 2031
        ? anio
        : DEFAULT_BALANCE_CONFIG.anioCorte;

    return {
      tasaJubilacion: clampInt(parsed.tasaJubilacion, 0, 100, DEFAULT_BALANCE_CONFIG.tasaJubilacion),
      tasaPrejubilacion: clampInt(parsed.tasaPrejubilacion, 0, 100, DEFAULT_BALANCE_CONFIG.tasaPrejubilacion),
      tasaReemplazoNoPert: clampInt(parsed.tasaReemplazoNoPert, 0, 100, DEFAULT_BALANCE_CONFIG.tasaReemplazoNoPert),
      reemplazarMedia: typeof parsed.reemplazarMedia === 'boolean' ? parsed.reemplazarMedia : DEFAULT_BALANCE_CONFIG.reemplazarMedia,
      factorTit: clampInt(parsed.factorTit, 50, 100, DEFAULT_BALANCE_CONFIG.factorTit),
      pctAbsorcionBth: clampInt(parsed.pctAbsorcionBth, 0, 100, DEFAULT_BALANCE_CONFIG.pctAbsorcionBth),
      tipoAsignacionEgresados: parsed.tipoAsignacionEgresados === 'local' ? 'local' : 'radicacion',
      aplicarArima: typeof parsed.aplicarArima === 'boolean' ? parsed.aplicarArima : DEFAULT_BALANCE_CONFIG.aplicarArima,
      anioCorte,
      cupoPorPlaza: clampInt(parsed.cupoPorPlaza, 10, 60, DEFAULT_BALANCE_CONFIG.cupoPorPlaza),
      minEstudiantesParalelo: clampInt(parsed.minEstudiantesParalelo, 1, 30, DEFAULT_BALANCE_CONFIG.minEstudiantesParalelo),
    };
  } catch {
    return DEFAULT_BALANCE_CONFIG;
  }
}

export function saveBalanceConfig(cfg: BalanceSimConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BALANCE_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

export const MIN_ESTUDIANTES_PARALELO = 10;

export function calcPlazasAbrir(
  brecha: number,
  cupo: number,
  minEstudiantes: number = MIN_ESTUDIANTES_PARALELO
): number {
  const minReq = Math.max(1, Math.round(minEstudiantes));
  if (brecha < minReq || cupo <= 0) return 0;
  const completos = Math.floor(brecha / cupo);
  const resto = brecha % cupo;
  return completos + (resto >= minReq ? 1 : 0);
}

export interface MetricasEspMin {
  deficit_materia: number;
  items_bth_bolsa?: number;
  jubilacion: number;
  prejubilacion: number;
  egresados_2027_2031: number;
  egresados_local?: number;
  egresados_radicacion_real?: number;
  media_a: number;
  baja_n: number;
  sin_pert: number;
}

export interface EspecialidadBalanceMin {
  especialidad_id: number;
  nombre: string;
  nacional: MetricasEspMin;
  por_departamento: Record<string, MetricasEspMin>;
}

const BTH_SPECIALTY_IDS = new Set([7, 13, 14, 15, 16, 18, 21, 22]);

export interface BalanceDeptoEspItem {
  departamento: string;
  especialidad: string;
  especialidadId: number;
  deficitSie: number;
  itemsBthAbsorbidos: number;
  jubEfectiva: number;
  prejubEfectiva: number;
  noPertAjustados: number;
  demandaTotal: number;
  egresados: number;
  brechaNeta: number;
  plazasRequeridas: number;
}

export function calcularBalanceDeptoEspecialidad(
  especialidades: EspecialidadBalanceMin[],
  departamentos: string[],
  config: BalanceSimConfig,
  distribucionPrecalc?: ReturnType<typeof computeDistribucionExactaEgresados> | null
): Record<string, BalanceDeptoEspItem> {
  const distribucion =
    distribucionPrecalc ?? computeDistribucionExactaEgresados(config.factorTit, especialidades, config.anioCorte);
  const result: Record<string, BalanceDeptoEspItem> = {};

  for (const esp of especialidades) {
    const esBth = BTH_SPECIALTY_IDS.has(esp.especialidad_id);
    const nivelEsp = getNivelEspecialidad(esp.especialidad_id, esp.nombre).nivelCodigo as NivelDemografico;

    for (const depto of departamentos) {
      const m = esp.por_departamento[depto];
      if (!m) continue;

      const itemsBthAbsorbidos = esBth ? Math.round((m.items_bth_bolsa || 0) * (config.pctAbsorcionBth / 100)) : 0;
      const deficitAjustado = m.deficit_materia + itemsBthAbsorbidos;
      const jubEfectiva = Math.round((m.jubilacion || 0) * (config.tasaJubilacion / 100));
      const prejubEfectiva = Math.round((m.prejubilacion || 0) * (config.tasaPrejubilacion / 100));
      const universoNoPert = config.reemplazarMedia ? m.media_a + m.baja_n + m.sin_pert : m.baja_n + m.sin_pert;
      const noPertAjustados = Math.round(universoNoPert * (config.tasaReemplazoNoPert / 100));

      const egrRadicacion = distribucion.porEspecialidadYDeptoRadicacion[esp.especialidad_id]?.[depto] ?? 0;
      const egrLocal = distribucion.porEspecialidadYDeptoLocal[esp.especialidad_id]?.[depto] ?? 0;
      const egresados = config.tipoAsignacionEgresados === 'local' ? egrLocal : egrRadicacion;

      const tasaArima = config.aplicarArima
        ? getVariacionDemograficaPct(depto, config.anioCorte, 'hibrido', nivelEsp)
        : 0;
      const subtotalNecesidad = deficitAjustado + jubEfectiva + prejubEfectiva + noPertAjustados;
      const demandaTotal = Math.round(subtotalNecesidad * (1 + tasaArima / 100));
      const brechaNeta = demandaTotal - egresados;
      const plazasRequeridas = calcPlazasAbrir(
        brechaNeta,
        config.cupoPorPlaza,
        config.minEstudiantesParalelo
      );

      result[`${depto}__${esp.nombre}`] = {
        departamento: depto,
        especialidad: esp.nombre,
        especialidadId: esp.especialidad_id,
        deficitSie: m.deficit_materia,
        itemsBthAbsorbidos,
        jubEfectiva,
        prejubEfectiva,
        noPertAjustados,
        demandaTotal,
        egresados,
        brechaNeta,
        plazasRequeridas,
      };
    }
  }

  return result;
}

export interface HamiltonPlazaCandidate {
  key: string;
  peso: number;
  recencia: number;
  volumen: number;
  label: string;
}

/**
 * Reparte exactamente `totalPlazas` entre los candidatos usando el método de Hamilton (cuota + mayores restos).
 * Desempate determinístico: mayor resto -> mayor peso -> año más reciente -> mayor volumen histórico -> alfabético.
 */
export function repartirPlazasHamilton(
  totalPlazas: number,
  candidates: HamiltonPlazaCandidate[]
): Record<string, number> {
  const out: Record<string, number> = {};
  candidates.forEach((c) => {
    out[c.key] = 0;
  });

  if (totalPlazas <= 0 || candidates.length === 0) return out;

  const totalPeso = candidates.reduce((acc, c) => acc + Math.max(0, c.peso), 0);
  if (totalPeso <= 0) return out;

  const quotas = candidates.map((c) => {
    const exact = (totalPlazas * Math.max(0, c.peso)) / totalPeso;
    const base = Math.floor(exact);
    return {
      ...c,
      base,
      rem: exact - base,
    };
  });

  let assigned = 0;
  for (const q of quotas) {
    out[q.key] = q.base;
    assigned += q.base;
  }

  const remaining = totalPlazas - assigned;
  if (remaining > 0) {
    quotas.sort(
      (a, b) =>
        b.rem - a.rem ||
        b.peso - a.peso ||
        b.recencia - a.recencia ||
        b.volumen - a.volumen ||
        a.label.localeCompare(b.label)
    );
    for (let i = 0; i < remaining && i < quotas.length; i++) {
      out[quotas[i].key] += 1;
    }
  }

  return out;
}
