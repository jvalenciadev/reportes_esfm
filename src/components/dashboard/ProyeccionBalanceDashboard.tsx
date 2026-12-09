'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Layers,
  MapPin,
  RotateCcw,
  Save,
  Sparkles,
  TrendingDown,
  TrendingUp,
  ClipboardCheck,
  FileText,
  X,
} from 'lucide-react';
import {
  exportPlanGestionExcel,
  exportPlanGestionPdf,
  formatCriteriosDetallePdf,
} from '@/lib/exportPlanGestionPdf';
import { AnioCorteEsfm, BalanceSimConfig } from '@/lib/balanceConfig';
import {
  BALANCE_SERIES_ANIOS,
  buildBalanceNecesidadExcelPayload,
  DepartamentoNecesidadSeries,
  EspecialidadBalanceCompleta,
  NecesidadAnualRow,
} from '@/lib/balanceNecesidadSeries';
import type {
  AsignacionPlazasAnual,
  CriterioEstado,
  EsfmCriteriosEval,
  NecesidadSnapshotRow,
  PlanAnioKey,
  PlanPlazasMap,
} from '@/app/api/plan-plazas/route';
import techoEsfmData from '@/data/techo_presupuestario_esfm.json';

const PLAN_STORAGE_KEY = 'esfm_plan_plazas_2027_2031_v1';
const PLAN_META_STORAGE_KEY = 'esfm_plan_meta_2027_2031_v1';
const PLAN_YEARS: readonly PlanAnioKey[] = ['2027', '2028', '2029', '2030', '2031'];

type RowColorKey = 'default' | 'emerald' | 'amber' | 'sky' | 'purple' | 'rose';

interface EspMetaEntry {
  esfm?: string;
  esfms?: string[];
  color?: RowColorKey;
  evaluaciones?: Record<string, EsfmCriteriosEval>;
}

const CRITERIOS_ASIGNACION: ReadonlyArray<{ key: string; label: string }> = [
  { key: '1', label: 'Continuidad de la oferta formativa' },
  { key: '2', label: 'Naturaleza institucional' },
  { key: '3', label: 'Equipamiento especializado' },
  { key: '4', label: 'Capacidad de infraestructura' },
  { key: '5', label: 'Techo de planillas y disponibilidad de ítems' },
];

const DEFAULT_CRITERIOS_EVAL: EsfmCriteriosEval = {
  '1': 'cumple',
  '2': 'cumple',
  '3': 'cumple',
  '4': 'cumple',
  '5': 'cumple',
};

function summarizeEval(ev?: EsfmCriteriosEval): {
  hasEval: boolean;
  cumple: number;
  aplicables: number;
  label: string;
  tooltip: string;
} {
  if (!ev) {
    return {
      hasEval: false,
      cumple: 0,
      aplicables: 5,
      label: 'Sin eval.',
      tooltip: 'Haz clic para evaluar los 5 criterios',
    };
  }
  let cumple = 0;
  let aplicables = 0;
  const parts: string[] = [];
  for (const c of CRITERIOS_ASIGNACION) {
    const st = ev[c.key] ?? 'no_aplica';
    if (st !== 'no_aplica') aplicables += 1;
    if (st === 'cumple') cumple += 1;
    const txt =
      st === 'cumple'
        ? 'Cumple'
        : st === 'no_cumple'
          ? 'No cumple'
          : st === 'pendiente'
            ? 'Pendiente'
            : 'No aplica';
    parts.push(`${c.key}. ${c.label}: ${txt}`);
  }
  return {
    hasEval: true,
    cumple,
    aplicables,
    label: aplicables > 0 ? `${cumple}/${aplicables}` : 'N/A',
    tooltip: parts.join('\n'),
  };
}

interface EvalModalState {
  depto: string;
  especialidadId: number;
  especialidadNombre: string;
  esfmName: string;
  isNew: boolean;
  criterios: EsfmCriteriosEval;
}

const ROW_COLOR_OPTIONS: ReadonlyArray<{
  key: RowColorKey;
  label: string;
  dotClass: string;
  cellClass: string;
}> = [
    {
      key: 'default',
      label: 'Sin color',
      dotClass: 'bg-slate-300 dark:bg-slate-600 border-slate-500',
      cellClass: 'bg-white dark:bg-slate-900',
    },
    {
      key: 'emerald',
      label: 'Verde (Cubierto / OK)',
      dotClass: 'bg-emerald-500 border-emerald-700',
      cellClass: 'bg-emerald-200 dark:bg-emerald-900',
    },
    {
      key: 'amber',
      label: 'Ámbar (En evaluación)',
      dotClass: 'bg-amber-500 border-amber-700',
      cellClass: 'bg-amber-200 dark:bg-amber-900',
    },
    {
      key: 'sky',
      label: 'Azul (Prioritario)',
      dotClass: 'bg-sky-500 border-sky-700',
      cellClass: 'bg-sky-200 dark:bg-sky-900',
    },
    {
      key: 'purple',
      label: 'Morado (Nueva / Especial)',
      dotClass: 'bg-purple-500 border-purple-700',
      cellClass: 'bg-purple-200 dark:bg-purple-900',
    },
    {
      key: 'rose',
      label: 'Rojo (Déficit crítico)',
      dotClass: 'bg-rose-500 border-rose-700',
      cellClass: 'bg-rose-200 dark:bg-rose-900',
    },
  ];

const ROW_COLOR_MAP: Record<RowColorKey, string> = Object.fromEntries(
  ROW_COLOR_OPTIONS.map((o) => [o.key, o.cellClass])
) as Record<RowColorKey, string>;

const ESFMS_POR_DEPTO: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  const keys = Object.keys(
    (techoEsfmData as { por_esfm_key?: Record<string, unknown> }).por_esfm_key ?? {}
  );
  for (const k of keys) {
    const [dep, esfm] = k.split('__');
    if (!dep || !esfm) continue;
    const depNorm = dep === 'POTOSÍ' ? 'POTOSI' : dep;
    if (!map[depNorm]) map[depNorm] = [];
    map[depNorm].push(esfm);
  }
  for (const dep of Object.keys(map)) {
    map[dep].sort((a, b) => a.localeCompare(b, 'es'));
  }
  return map;
})();

interface TechoEsfmInfo {
  techo: number;
  cubierta: number;
  libre: number;
}

const TECHO_POR_ESFM_MAP: Record<string, TechoEsfmInfo> = (() => {
  const out: Record<string, TechoEsfmInfo> = {};
  const raw = (techoEsfmData as { por_esfm_key?: Record<string, TechoEsfmInfo> }).por_esfm_key ?? {};
  for (const [k, v] of Object.entries(raw)) {
    const [dep, esfm] = k.split('__');
    if (!dep || !esfm) continue;
    const depNorm = dep === 'POTOSÍ' ? 'POTOSI' : dep;
    out[`${depNorm}__${esfm}`] = v;
  }
  return out;
})();

function normalizeDeptoTechoKey(depto: string, esfmName: string): string {
  if (esfmName.includes(' · ')) {
    const [dPart, ...rest] = esfmName.split(' · ');
    const dNorm = dPart === 'POTOSÍ' ? 'POTOSI' : dPart;
    return `${dNorm}__${rest.join(' · ')}`;
  }
  const dNorm = depto === 'POTOSÍ' ? 'POTOSI' : depto;
  return `${dNorm}__${esfmName}`;
}

interface ProyeccionBalanceDashboardProps {
  especialidadesRaw: EspecialidadBalanceCompleta[];
  departamentosList: string[];
  config: BalanceSimConfig;
  selectedDepto?: string;
  onSelectDepto?: (depto: string) => void;
  selectedNivel?: string;
  searchQuery?: string;
  defaultViewMode?: 'departamentos' | 'especialidades';
  onExportExcel?: () => void;
  exportingExcel?: boolean;
  title?: string;
  subtitle?: string;
}

type NivelFilter = 'TODOS' | 'INICIAL' | 'PRIMARIA' | 'SECUNDARIA' | 'TECNICA' | 'ESPECIAL';

const NIVEL_PILLS: Array<{ id: NivelFilter; label: string }> = [
  { id: 'TODOS', label: 'Todos los niveles' },
  { id: 'INICIAL', label: 'Inicial' },
  { id: 'PRIMARIA', label: 'Primaria' },
  { id: 'SECUNDARIA', label: 'Secundaria' },
  { id: 'TECNICA', label: 'Técnica BTH' },
  { id: 'ESPECIAL', label: 'Especial' },
];

const NIVEL_ACCENT: Record<string, string> = {
  INICIAL: 'border-l-4 border-l-pink-500 bg-pink-50/40 dark:bg-pink-950/20',
  PRIMARIA: 'border-l-4 border-l-blue-500 bg-blue-50/40 dark:bg-blue-950/20',
  SECUNDARIA: 'border-l-4 border-l-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20',
  TECNICA: 'border-l-4 border-l-amber-500 bg-amber-50/40 dark:bg-amber-950/20',
  ESPECIAL: 'border-l-4 border-l-purple-500 bg-purple-50/40 dark:bg-purple-950/20',
};

function sumDeptYears(
  dept: DepartamentoNecesidadSeries,
  nivelFilter: string,
  searchQuery: string
): Record<AnioCorteEsfm, NecesidadAnualRow> {
  const result = {} as Record<AnioCorteEsfm, NecesidadAnualRow>;
  const q = searchQuery.trim().toLowerCase();

  for (const anio of BALANCE_SERIES_ANIOS) {
    result[anio] = { anio, necesidadBrutaArima: 0, egresados: 0, necesidadNeta: 0 };
  }

  for (const esp of dept.especialidades) {
    if (nivelFilter !== 'TODOS' && esp.nivelCodigo !== nivelFilter) continue;
    if (q && !esp.nombre.toLowerCase().includes(q)) continue;
    for (const anio of BALANCE_SERIES_ANIOS) {
      const r = esp.porAnio[anio];
      result[anio].necesidadBrutaArima += r.necesidadBrutaArima;
      result[anio].egresados += r.egresados;
      if (r.necesidadNeta > 0) {
        result[anio].necesidadNeta += r.necesidadNeta;
      }
    }
  }
  return result;
}

export function ProyeccionBalanceDashboard({
  especialidadesRaw,
  departamentosList,
  config,
  selectedDepto,
  onSelectDepto,
  selectedNivel,
  searchQuery = '',
  defaultViewMode = 'departamentos',
  onExportExcel,
  exportingExcel = false,
  title = 'Dashboard de Proyección Multianual (2027–2031)',
  subtitle = 'Evolución anual de Necesidad Bruta ARIMA, Egresados acumulados y Necesidad Neta por departamento y especialidad',
}: ProyeccionBalanceDashboardProps) {
  const [localDepto, setLocalDepto] = useState<string>('TODOS');
  const [localNivel, setLocalNivel] = useState<string>('TODOS');
  const [viewMode, setViewMode] = useState<'departamentos' | 'especialidades' | 'plazas'>(defaultViewMode);
  const [hoveredYear, setHoveredYear] = useState<AnioCorteEsfm | null>(null);
  const [planPlazas, setPlanPlazas] = useState<PlanPlazasMap>({});
  const [planSync, setPlanSync] = useState<{
    status: 'idle' | 'saving' | 'saved' | 'error';
    time?: string;
    error?: string;
  }>({ status: 'idle' });
  const [necesidadesSavedAt, setNecesidadesSavedAt] = useState<string | null>(null);
  const [espMetaMap, setEspMetaMap] = useState<Record<string, EspMetaEntry>>({});
  const [evalModal, setEvalModal] = useState<EvalModalState | null>(null);
  const [exportYear, setExportYear] = useState<PlanAnioKey>('2027');
  const saveTimerRef = useRef<number | null>(null);

  const usosTechoPorEsfm = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [metaKey, meta] of Object.entries(espMetaMap)) {
      const depto = metaKey.split('__')[0] ?? '';
      const list: string[] = Array.isArray(meta.esfms)
        ? meta.esfms
        : meta.esfm
          ? [meta.esfm]
          : [];
      for (const esfmName of list) {
        if (meta.evaluaciones?.[esfmName]?.['5'] === 'cumple') {
          const tKey = normalizeDeptoTechoKey(depto, esfmName);
          counts[tKey] = (counts[tKey] ?? 0) + 1;
        }
      }
    }
    return counts;
  }, [espMetaMap]);

  const getEsfmTechoInfo = useCallback(
    (depto: string, esfmName: string) => {
      const tKey = normalizeDeptoTechoKey(depto, esfmName);
      const base = TECHO_POR_ESFM_MAP[tKey];
      if (!base) return null;
      const usados = usosTechoPorEsfm[tKey] ?? 0;
      return {
        techo: base.techo,
        cubierta: base.cubierta,
        libreBase: base.libre,
        usados,
        libreRestante: base.libre - usados,
      };
    },
    [usosTechoPorEsfm]
  );
  const planPlazasRef = useRef<PlanPlazasMap>({});

  useEffect(() => {
    planPlazasRef.current = planPlazas;
  }, [planPlazas]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PLAN_META_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, EspMetaEntry>;
        if (parsed && typeof parsed === 'object') setEspMetaMap(parsed);
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const activeDepto = selectedDepto ?? localDepto;
  const setActiveDepto = (d: string) => {
    if (onSelectDepto) onSelectDepto(d);
    else setLocalDepto(d);
  };

  const activeNivel = selectedNivel ?? localNivel;

  // Cargar plan de apertura de plazas (2027-2031) desde Supabase (con fallback a localStorage)
  useEffect(() => {
    const loadCached = (): PlanPlazasMap | null => {
      try {
        const cached = window.localStorage.getItem(PLAN_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as PlanPlazasMap;
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch {
        // ignore localStorage errors
      }
      return null;
    };

    fetch('/api/plan-plazas', { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        if (res?.ok && res.planPlazas && Object.keys(res.planPlazas).length > 0) {
          setPlanPlazas(res.planPlazas);
          try {
            window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(res.planPlazas));
          } catch {
            // ignore
          }
        } else {
          const cached = loadCached();
          if (cached) setPlanPlazas(cached);
        }
        if (res?.ok && res.espMeta && Object.keys(res.espMeta).length > 0) {
          setEspMetaMap(res.espMeta as Record<string, EspMetaEntry>);
          try {
            window.localStorage.setItem(PLAN_META_STORAGE_KEY, JSON.stringify(res.espMeta));
          } catch {
            // ignore
          }
        }
        if (res?.necesidadesSavedAt) {
          setNecesidadesSavedAt(res.necesidadesSavedAt);
        }
        if (res?.updatedAt) {
          setPlanSync({
            status: 'saved',
            time: new Date(res.updatedAt).toLocaleTimeString('es-BO', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          });
        }
      })
      .catch(() => {
        const cached = loadCached();
        if (cached) setPlanPlazas(cached);
      });
  }, []);

  const payload = useMemo(() => {
    if (!especialidadesRaw.length || !departamentosList.length) return null;
    return buildBalanceNecesidadExcelPayload(especialidadesRaw, departamentosList, config);
  }, [especialidadesRaw, departamentosList, config]);

  const deptSummaries = useMemo(() => {
    if (!payload) return [];
    return payload.departamentos
      .map((dept) => ({
        departamento: dept.departamento,
        etiqueta: dept.etiqueta,
        totales: sumDeptYears(dept, activeNivel, searchQuery),
      }))
      .sort((a, b) => b.totales[2031].necesidadNeta - a.totales[2031].necesidadNeta);
  }, [payload, activeNivel, searchQuery]);

  const nacionalSummary = useMemo(() => {
    if (!payload) return null;
    return {
      departamento: 'TODOS',
      etiqueta: 'NACIONAL (BOLIVIA)',
      totales: sumDeptYears(payload.nacional, activeNivel, searchQuery),
    };
  }, [payload, activeNivel, searchQuery]);

  const activeTerritorySeries = useMemo(() => {
    if (!payload) return null;
    if (activeDepto === 'TODOS' || activeDepto === 'NACIONAL') {
      return payload.nacional;
    }
    return payload.departamentos.find((d) => d.departamento === activeDepto) ?? payload.nacional;
  }, [payload, activeDepto]);

  const activeTerritoryTotals = useMemo(() => {
    if (!activeTerritorySeries) return null;
    return sumDeptYears(activeTerritorySeries, activeNivel, searchQuery);
  }, [activeTerritorySeries, activeNivel, searchQuery]);

  const filteredEspecialidades = useMemo(() => {
    if (!activeTerritorySeries) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeTerritorySeries.especialidades.filter((esp) => {
      if (activeNivel !== 'TODOS' && esp.nivelCodigo !== activeNivel) return false;
      if (q && !esp.nombre.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeTerritorySeries, activeNivel, searchQuery]);

  const topDeficit2031 = useMemo(() => {
    return [...filteredEspecialidades]
      .sort((a, b) => b.porAnio[2031].necesidadNeta - a.porAnio[2031].necesidadNeta)
      .slice(0, 6);
  }, [filteredEspecialidades]);

  const buildNecesidadesSnapshot = useCallback((): NecesidadSnapshotRow[] => {
    if (!payload) return [];
    const rows: NecesidadSnapshotRow[] = [];
    for (const dept of payload.departamentos) {
      for (const esp of dept.especialidades) {
        rows.push({
          departamento: dept.departamento,
          especialidadId: esp.especialidadId,
          especialidadNombre: esp.nombre,
          necesidadNeta2031: esp.porAnio[2031].necesidadNeta,
          bruta2027: esp.porAnio[2027].necesidadBrutaArima,
          egresados2027: esp.porAnio[2027].egresados,
          neta2027: esp.porAnio[2027].necesidadNeta,
          bruta2028: esp.porAnio[2028].necesidadBrutaArima,
          egresados2028: esp.porAnio[2028].egresados,
          neta2028: esp.porAnio[2028].necesidadNeta,
          bruta2029: esp.porAnio[2029].necesidadBrutaArima,
          egresados2029: esp.porAnio[2029].egresados,
          neta2029: esp.porAnio[2029].necesidadNeta,
          bruta2030: esp.porAnio[2030].necesidadBrutaArima,
          egresados2030: esp.porAnio[2030].egresados,
          neta2030: esp.porAnio[2030].necesidadNeta,
          bruta2031: esp.porAnio[2031].necesidadBrutaArima,
          egresados2031: esp.porAnio[2031].egresados,
          neta2031: esp.porAnio[2031].necesidadNeta,
        });
      }
    }
    return rows;
  }, [payload]);

  const persistPlanToDb = useCallback(
    async (
      nextPlan: PlanPlazasMap,
      includeNecesidades: boolean,
      nextMeta?: Record<string, EspMetaEntry>
    ) => {
      setPlanSync({ status: 'saving' });
      try {
        const bodyPayload: Record<string, unknown> = {
          planPlazas: nextPlan,
          espMeta: nextMeta ?? espMetaMap,
        };
        if (includeNecesidades) {
          bodyPayload.necesidadesSnapshot = buildNecesidadesSnapshot();
          bodyPayload.config = config;
        }
        const res = await fetch('/api/plan-plazas', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        const data = await res.json();
        if (!data?.ok) {
          throw new Error(data?.error || 'Error guardando en Supabase');
        }
        const nowStr = new Date().toLocaleTimeString('es-BO', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setPlanSync({ status: 'saved', time: nowStr });
        if (includeNecesidades) {
          setNecesidadesSavedAt(data.updatedAt || new Date().toISOString());
        }
      } catch (err) {
        setPlanSync({
          status: 'error',
          error: err instanceof Error ? err.message : 'Error de red',
        });
      }
    },
    [buildNecesidadesSnapshot, config, espMetaMap]
  );

  const updateEspMeta = useCallback(
    (depto: string, especialidadId: number, patch: Partial<EspMetaEntry>) => {
      const key = `${depto}__${especialidadId}`;
      setEspMetaMap((prev) => {
        const next: Record<string, EspMetaEntry> = {
          ...prev,
          [key]: { ...prev[key], ...patch },
        };
        try {
          window.localStorage.setItem(PLAN_META_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore localStorage errors
        }
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          void persistPlanToDb(planPlazasRef.current, false, next);
        }, 700);
        return next;
      });
    },
    [persistPlanToDb]
  );

  const scheduleAutoSave = useCallback(
    (nextPlan: PlanPlazasMap) => {
      try {
        window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(nextPlan));
      } catch {
        // ignore
      }
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persistPlanToDb(nextPlan, false);
      }, 650);
    },
    [persistPlanToDb]
  );

  const handlePlazaInputChange = useCallback(
    (depto: string, espId: number, yr: PlanAnioKey, rawVal: string) => {
      const parsed = rawVal === '' ? 0 : Math.max(0, Math.round(Number(rawVal) || 0));
      setPlanPlazas((prev) => {
        const deptoMap = prev[depto] ?? {};
        const currentRow: AsignacionPlazasAnual = deptoMap[String(espId)] ?? {
          '2027': 0,
          '2028': 0,
          '2029': 0,
          '2030': 0,
          '2031': 0,
        };
        const nextPlan: PlanPlazasMap = {
          ...prev,
          [depto]: {
            ...deptoMap,
            [String(espId)]: {
              ...currentRow,
              [yr]: parsed,
            },
          },
        };
        scheduleAutoSave(nextPlan);
        return nextPlan;
      });
    },
    [scheduleAutoSave]
  );

  const handleAutoDistributeDepto = useCallback(
    (depto: string) => {
      if (!payload || depto === 'TODOS' || depto === 'NACIONAL') return;
      const deptSeries = payload.departamentos.find((d) => d.departamento === depto);
      if (!deptSeries) return;

      setPlanPlazas((prev) => {
        const nextDept: Record<string, AsignacionPlazasAnual> = { ...(prev[depto] ?? {}) };
        for (const esp of deptSeries.especialidades) {
          const need = esp.porAnio[2031].necesidadNeta;
          if (need <= 0) {
            nextDept[String(esp.especialidadId)] = {
              '2027': 0,
              '2028': 0,
              '2029': 0,
              '2030': 0,
              '2031': 0,
            };
          } else {
            const base = Math.floor(need / 5);
            const rem = need % 5;
            nextDept[String(esp.especialidadId)] = {
              '2027': base + (rem > 0 ? 1 : 0),
              '2028': base + (rem > 1 ? 1 : 0),
              '2029': base + (rem > 2 ? 1 : 0),
              '2030': base + (rem > 3 ? 1 : 0),
              '2031': base,
            };
          }
        }
        const nextPlan: PlanPlazasMap = { ...prev, [depto]: nextDept };
        scheduleAutoSave(nextPlan);
        return nextPlan;
      });
    },
    [payload, scheduleAutoSave]
  );

  const handleClearDeptoPlazas = useCallback(
    (depto: string) => {
      if (depto === 'TODOS' || depto === 'NACIONAL') return;
      setPlanPlazas((prev) => {
        const nextPlan: PlanPlazasMap = { ...prev, [depto]: {} };
        scheduleAutoSave(nextPlan);
        return nextPlan;
      });
    },
    [scheduleAutoSave]
  );

  const getEspPlazaRow = useCallback(
    (espId: number): AsignacionPlazasAnual => {
      if (!payload) return { '2027': 0, '2028': 0, '2029': 0, '2030': 0, '2031': 0 };
      if (activeDepto === 'TODOS' || activeDepto === 'NACIONAL') {
        const sum: AsignacionPlazasAnual = { '2027': 0, '2028': 0, '2029': 0, '2030': 0, '2031': 0 };
        for (const dep of payload.departamentos) {
          const r = planPlazas[dep.departamento]?.[String(espId)];
          if (!r) continue;
          for (const yr of PLAN_YEARS) sum[yr] += r[yr] ?? 0;
        }
        return sum;
      }
      return (
        planPlazas[activeDepto]?.[String(espId)] ?? {
          '2027': 0,
          '2028': 0,
          '2029': 0,
          '2030': 0,
          '2031': 0,
        }
      );
    },
    [payload, activeDepto, planPlazas]
  );

  if (!payload || !activeTerritoryTotals || !nacionalSummary) {
    return null;
  }

  const fmt = (n: number) => n.toLocaleString('es-BO');

  const maxChartVal = Math.max(
    1,
    ...BALANCE_SERIES_ANIOS.flatMap((yr) => [
      activeTerritoryTotals[yr].necesidadBrutaArima,
      activeTerritoryTotals[yr].egresados,
      Math.max(0, activeTerritoryTotals[yr].necesidadNeta),
    ])
  );

  const maxDeptAbs = Math.max(
    1,
    ...deptSummaries.map((d) => Math.max(d.totales[2031].necesidadBrutaArima, d.totales[2031].egresados))
  );

  const net2027 = activeTerritoryTotals[2027].necesidadNeta;
  const net2031 = activeTerritoryTotals[2031].necesidadNeta;
  const deltaNet = net2031 - net2027;
  const cobertura2031Pct =
    activeTerritoryTotals[2031].necesidadBrutaArima > 0
      ? (activeTerritoryTotals[2031].egresados / activeTerritoryTotals[2031].necesidadBrutaArima) * 100
      : 0;

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Cabecera Institucional del Dashboard */}
      <div className="p-5 sm:p-6 bg-[#0f2942] text-white border-b-2 border-[#c9a751]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#c9a751]/20 border border-[#c9a751]/50 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-[#f1d07c]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  {title}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#c9a751] text-[#0f172a]">
                  {activeTerritorySeries?.etiqueta}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switcher de Vista */}
            <div className="inline-flex flex-wrap rounded-xl bg-slate-900/80 p-1 border border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('departamentos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'departamentos'
                  ? 'bg-[#c9a751] text-[#0f172a] shadow-xs'
                  : 'text-slate-300 hover:text-white'
                  }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>General por Departamento</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('especialidades')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'especialidades'
                  ? 'bg-[#c9a751] text-[#0f172a] shadow-xs'
                  : 'text-slate-300 hover:text-white'
                  }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Detalle Especialidades ({activeDepto === 'TODOS' ? 'Nacional' : activeDepto})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('plazas')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'plazas'
                  ? 'bg-[#c9a751] text-[#0f172a] shadow-xs'
                  : 'text-slate-300 hover:text-white'
                  }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Apertura Plazas (5 Años)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => persistPlanToDb(planPlazas, true)}
              disabled={planSync.status === 'saving'}
              title="Guardar en Supabase las necesidades 2027-2031 y la asignación quinquenal de plazas"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white shadow-xs transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{planSync.status === 'saving' ? 'Guardando BD...' : 'Guardar en BD'}</span>
            </button>

            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                disabled={exportingExcel}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white shadow-xs transition-all cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingExcel ? 'Generando...' : 'Excel 2027–2031'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de Filtros Rápidos Territorio y Nivel cuando se controla desde el componente */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#f1d07c] mr-1">
              <MapPin className="w-3 h-3" />
              Territorio:
            </span>
            <button
              type="button"
              onClick={() => setActiveDepto('TODOS')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${activeDepto === 'TODOS' || activeDepto === 'NACIONAL'
                ? 'bg-white text-[#0f2942] shadow-xs'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
            >
              NACIONAL
            </button>
            {payload.departamentos.map((dep) => (
              <button
                key={dep.departamento}
                type="button"
                onClick={() => setActiveDepto(dep.departamento)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${activeDepto === dep.departamento
                  ? 'bg-white text-[#0f2942] shadow-xs'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
              >
                {dep.etiqueta}
              </button>
            ))}
          </div>

          {!selectedNivel && (
            <div className="flex flex-wrap items-center gap-1">
              {NIVEL_PILLS.map((niv) => (
                <button
                  key={niv.id}
                  type="button"
                  onClick={() => setLocalNivel(niv.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${activeNivel === niv.id
                    ? 'bg-[#c9a751] text-[#0f172a]'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                >
                  {niv.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPIs Resumen de Trayectoria 2027 -> 2031 */}
      <div className="p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl p-4 bg-sky-50/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-700">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-900 dark:text-sky-200">
              Necesidad Bruta ARIMA (2027 → 2031)
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-sky-950 dark:text-white tabular-nums">
                {fmt(activeTerritoryTotals[2031].necesidadBrutaArima)}
              </span>
              <span className="text-[11px] font-bold text-sky-800 dark:text-sky-300 tabular-nums">
                (2027: {fmt(activeTerritoryTotals[2027].necesidadBrutaArima)})
              </span>
            </div>
            <p className="text-[10px] text-sky-800 dark:text-sky-200/90 mt-1">
              Demanda proyectada ajustada con consenso demográfico ARIMA
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Egresados Acumulados ESFM (2027–2031)
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-amber-950 dark:text-amber-100 tabular-nums">
                {fmt(activeTerritoryTotals[2031].egresados)}
              </span>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                (2027: {fmt(activeTerritoryTotals[2027].egresados)})
              </span>
            </div>
            <p className="text-[10px] text-amber-800 dark:text-amber-300/80 mt-1">
              Titulación {config.factorTit}% ·{' '}
              {config.tipoAsignacionEgresados === 'radicacion' ? 'Radicación Real' : 'Sede Física'}
            </p>
          </div>

          <div
            className={`rounded-2xl p-4 border ${net2031 > 0
              ? 'bg-orange-50/90 dark:bg-orange-950/30 border-orange-300 dark:border-orange-800/70'
              : 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800/70'
              }`}
          >
            <span
              className={`text-[10px] font-black uppercase tracking-wider ${net2031 > 0 ? 'text-orange-900 dark:text-orange-300' : 'text-emerald-900 dark:text-emerald-300'
                }`}
            >
              Necesidad Neta Proyectada 2031
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span
                className={`text-xl font-black tabular-nums ${net2031 > 0 ? 'text-[#c55a11] dark:text-orange-300' : 'text-emerald-800 dark:text-emerald-200'
                  }`}
              >
                {net2031 > 0 ? `+${fmt(net2031)}` : fmt(net2031)}
              </span>
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 tabular-nums">
                (2027: {net2027 > 0 ? `+${fmt(net2027)}` : fmt(net2027)})
              </span>
            </div>
            <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-1 inline-flex items-center gap-1">
              {deltaNet <= 0 ? (
                <>
                  <TrendingDown className="w-3 h-3 text-emerald-600" />
                  <span>Brecha se reduce en {fmt(Math.abs(deltaNet))} hacia 2031</span>
                </>
              ) : (
                <>
                  <TrendingUp className="w-3 h-3 text-rose-600" />
                  <span>Brecha aumenta en +{fmt(deltaNet)} hacia 2031</span>
                </>
              )}
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Cobertura por Egresados al 2031
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                {cobertura2031Pct.toFixed(1)}%
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                de la demanda bruta
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 mt-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-600 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, cobertura2031Pct))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Gráficos Visuales de Proyección 2027-2031 y Comparativa por Departamento */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Gráfico 1: Evolución Anual 2027-2031 */}
          <div className="xl:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-sky-600" />
                  <span>Trayectoria Anual 2027–2031 · {activeTerritorySeries?.etiqueta}</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Comparativa año por año: Necesidad Bruta ARIMA vs Oferta Egresados vs Necesidad Neta
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-sky-800 dark:text-sky-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Bruta ARIMA
                </span>
                <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> Egresados
                </span>
                <span className="inline-flex items-center gap-1 text-[#c55a11] dark:text-orange-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#c55a11]" /> Neta
                </span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2.5 sm:gap-4 items-end h-56 pt-6 pb-2 border-b border-slate-200 dark:border-slate-800">
              {BALANCE_SERIES_ANIOS.map((yr) => {
                const row = activeTerritoryTotals[yr];
                const hBruta = Math.max(4, Math.round((row.necesidadBrutaArima / maxChartVal) * 100));
                const hEgr = Math.max(4, Math.round((row.egresados / maxChartVal) * 100));
                const hNeta = Math.max(4, Math.round((Math.abs(row.necesidadNeta) / maxChartVal) * 100));
                const isHovered = hoveredYear === yr;

                return (
                  <div
                    key={yr}
                    onMouseEnter={() => setHoveredYear(yr)}
                    onMouseLeave={() => setHoveredYear(null)}
                    className={`flex flex-col items-center h-full justify-end rounded-xl px-1 transition-colors ${isHovered ? 'bg-slate-200/50 dark:bg-slate-800/50' : ''
                      }`}
                  >
                    <div className="flex items-end justify-center gap-1 sm:gap-1.5 w-full h-44">
                      {/* Barra Bruta */}
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[26px]">
                        <span className="text-[9px] font-bold text-sky-800 dark:text-sky-300 tabular-nums mb-0.5">
                          {fmt(row.necesidadBrutaArima)}
                        </span>
                        <div
                          className="w-full rounded-t-md bg-sky-500 dark:bg-sky-500/90 transition-all duration-300"
                          style={{ height: `${hBruta}%` }}
                          title={`Necesidad Bruta ARIMA ${yr}: ${fmt(row.necesidadBrutaArima)}`}
                        />
                      </div>

                      {/* Barra Egresados */}
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[26px]">
                        <span className="text-[9px] font-bold text-amber-800 dark:text-amber-300 tabular-nums mb-0.5">
                          {fmt(row.egresados)}
                        </span>
                        <div
                          className="w-full rounded-t-md bg-amber-400 dark:bg-amber-400/90 transition-all duration-300"
                          style={{ height: `${hEgr}%` }}
                          title={`Egresados acumulados ${yr}: ${fmt(row.egresados)}`}
                        />
                      </div>

                      {/* Barra Neta */}
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[26px]">
                        <span
                          className={`text-[9px] font-black tabular-nums mb-0.5 ${row.necesidadNeta > 0
                            ? 'text-[#c55a11] dark:text-orange-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                            }`}
                        >
                          {fmt(row.necesidadNeta)}
                        </span>
                        <div
                          className={`w-full rounded-t-md transition-all duration-300 ${row.necesidadNeta > 0
                            ? 'bg-[#c55a11] dark:bg-orange-500'
                            : 'bg-emerald-500 dark:bg-emerald-400'
                            }`}
                          style={{ height: `${hNeta}%` }}
                          title={`Necesidad Neta ${yr}: ${fmt(row.necesidadNeta)}`}
                        />
                      </div>
                    </div>
                    <span className="mt-2 text-xs font-black text-slate-800 dark:text-slate-200 tabular-nums">
                      {yr}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Gráfico 2: Ranking Departamental Horizonte 2031 */}
          <div className="xl:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#b58f2e]" />
                  <span>Proyección General por Departamento · Horizonte 2031</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Clic en cualquier departamento para ver su desglose de especialidades 2027–2031
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {deptSummaries.map((d) => {
                const y31 = d.totales[2031];
                const wBruta = Math.max(2, (y31.necesidadBrutaArima / maxDeptAbs) * 100);
                const wEgr = Math.max(2, (y31.egresados / maxDeptAbs) * 100);
                const isSelected = activeDepto === d.departamento;

                return (
                  <button
                    key={d.departamento}
                    type="button"
                    onClick={() => {
                      setActiveDepto(d.departamento);
                      setViewMode('especialidades');
                    }}
                    className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer ${isSelected
                      ? 'bg-amber-50/90 dark:bg-amber-950/30 border-[#c9a751] ring-1 ring-[#c9a751]/50'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                  >
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-black text-slate-900 dark:text-white">{d.etiqueta}</span>
                      <div className="flex items-center gap-2.5 tabular-nums">
                        <span className="text-sky-700 dark:text-sky-300 font-semibold">
                          Bruta: <strong>{fmt(y31.necesidadBrutaArima)}</strong>
                        </span>
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">
                          Egr.: <strong>{fmt(y31.egresados)}</strong>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-black ${y31.necesidadNeta > 0
                            ? 'bg-orange-100 text-orange-950 dark:bg-orange-700 dark:text-white'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                        >
                          Neta: {y31.necesidadNeta > 0 ? `+${fmt(y31.necesidadNeta)}` : fmt(y31.necesidadNeta)}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${wBruta}%` }}
                        />
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${wEgr}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Vista 1: Tabla General por Departamento (2027-2031) */}
        {viewMode === 'departamentos' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
                  Proyección General por Departamento (2027–2031)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Haz clic en cualquier departamento para abrir la matriz detallada de sus 22 especialidades
                </p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                9 Departamentos + Total Nacional
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-amber-100/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-black uppercase text-[10px]">
                    <th
                      rowSpan={2}
                      className="py-2.5 px-3 text-left border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 min-w-[140px] sticky left-0 z-10"
                    >
                      Departamento
                    </th>
                    {BALANCE_SERIES_ANIOS.map((yr) => (
                      <th
                        key={yr}
                        colSpan={3}
                        className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700"
                      >
                        Proyección {yr}
                      </th>
                    ))}
                  </tr>
                  <tr className="text-[9px] font-black uppercase tracking-tight">
                    {BALANCE_SERIES_ANIOS.map((yr) => (
                      <React.Fragment key={yr}>
                        <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-sky-100 dark:bg-sky-900 text-sky-950 dark:text-white">
                          Bruta ARIMA
                        </th>
                        <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200">
                          Egresados
                        </th>
                        <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-pink-100 dark:bg-pink-950/60 text-pink-950 dark:text-pink-200">
                          Neta {yr}
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {deptSummaries.map((dep) => {
                    const isSelected = activeDepto === dep.departamento;
                    return (
                      <tr
                        key={dep.departamento}
                        onClick={() => {
                          setActiveDepto(dep.departamento);
                          setViewMode('especialidades');
                        }}
                        className={`cursor-pointer transition-colors ${isSelected
                          ? 'ring-2 ring-inset ring-[#c9a751]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                      >
                        <td className="py-2 px-3 font-black text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 sticky left-0 z-10">
                          {dep.etiqueta}
                        </td>
                        {BALANCE_SERIES_ANIOS.map((yr) => {
                          const c = dep.totales[yr];
                          return (
                            <React.Fragment key={yr}>
                              <td className="py-2 px-2 text-right tabular-nums border border-slate-200 dark:border-slate-700 bg-sky-50/80 dark:bg-sky-950/70 text-slate-900 dark:text-sky-50 font-semibold">
                                {fmt(c.necesidadBrutaArima)}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums border border-slate-200 dark:border-slate-700 bg-amber-50/70 dark:bg-amber-950/20 text-slate-900 dark:text-amber-100">
                                {fmt(c.egresados)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right tabular-nums font-black border border-slate-200 dark:border-slate-700 ${yr === 2031
                                  ? c.necesidadNeta > 0
                                    ? 'bg-orange-100 text-orange-950 dark:bg-orange-700 dark:text-white'
                                    : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                                  : c.necesidadNeta > 0
                                    ? 'bg-pink-50/80 dark:bg-pink-950/25 text-pink-900 dark:text-pink-200'
                                    : 'bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                                  }`}
                              >
                                {fmt(c.necesidadNeta)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-black text-xs">
                    <td className="py-2.5 px-3 border border-slate-700 sticky left-0 z-10 bg-slate-900">
                      TOTAL NACIONAL
                    </td>
                    {BALANCE_SERIES_ANIOS.map((yr) => {
                      const c = nacionalSummary.totales[yr];
                      return (
                        <React.Fragment key={yr}>
                          <td className="py-2.5 px-2 text-right tabular-nums border border-slate-700 text-sky-200">
                            {fmt(c.necesidadBrutaArima)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums border border-slate-700 text-amber-200">
                            {fmt(c.egresados)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums border border-slate-700 text-[#f1d07c]">
                            {fmt(c.necesidadNeta)}
                          </td>
                        </React.Fragment>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Vista 2: Matriz Coloreada por Especialidad (2027-2031) igual al Excel */}
        {viewMode === 'especialidades' && (
          <div className="space-y-4">
            {/* Top 6 Especialidades con Mayor Déficit Neto en 2031 */}
            {topDeficit2031.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {topDeficit2031.map((esp) => {
                  const y31 = esp.porAnio[2031];
                  return (
                    <div
                      key={esp.especialidadId}
                      className="rounded-xl p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="text-[9px] font-black uppercase text-slate-500 dark:text-slate-400">
                          {esp.nivelNombre}
                        </span>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate" title={esp.nombre}>
                          {esp.nombre}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          Bruta 2031: <strong>{fmt(y31.necesidadBrutaArima)}</strong> · Egr.:{' '}
                          <strong>{fmt(y31.egresados)}</strong>
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-lg text-xs font-black tabular-nums shrink-0 ${y31.necesidadNeta > 0
                          ? 'bg-orange-100 text-orange-950 dark:bg-orange-700 dark:text-white'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                      >
                        {y31.necesidadNeta > 0 ? `+${fmt(y31.necesidadNeta)}` : fmt(y31.necesidadNeta)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="rounded-2xl border border-slate-300 dark:border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="py-2.5 px-3 text-left font-black text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 min-w-[260px] sticky left-0 z-10"
                      >
                        ESPECIALIDAD OFICIAL (SEP)
                      </th>
                      <th
                        colSpan={15}
                        className="py-2 px-3 text-center font-black text-xs uppercase tracking-wider bg-amber-100/90 dark:bg-slate-800 text-slate-900 dark:text-[#f1d07c] border border-slate-300 dark:border-slate-700"
                      >
                        {activeTerritorySeries?.etiqueta} · PROYECCIÓN 2027–2031
                      </th>
                    </tr>
                    <tr className="text-[9px] font-black uppercase leading-tight">
                      {BALANCE_SERIES_ANIOS.map((yr) => (
                        <React.Fragment key={yr}>
                          <th className="py-1.5 px-1.5 text-center border border-slate-300 dark:border-slate-700 bg-sky-100 dark:bg-sky-900 text-sky-950 dark:text-white min-w-[72px]">
                            NECESIDAD BRUTA ARIMA
                          </th>
                          <th className="py-1.5 px-1.5 text-center border border-slate-300 dark:border-slate-700 bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200 min-w-[66px]">
                            EGRESADOS {yr}
                          </th>
                          <th className="py-1.5 px-1.5 text-center border border-slate-300 dark:border-slate-700 bg-pink-100 dark:bg-pink-950/60 text-pink-950 dark:text-pink-200 min-w-[70px]">
                            NECESIDAD NETA {yr}
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEspecialidades.map((esp) => (
                      <tr key={esp.especialidadId} className="hover:brightness-95 transition-all">
                        <td
                          className={`py-1.5 px-3 font-bold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 sticky left-0 z-10 bg-white dark:bg-slate-900 ${NIVEL_ACCENT[esp.nivelCodigo] ?? ''
                            }`}
                        >
                          <span className="block truncate max-w-[260px]" title={esp.nombre}>
                            {esp.nombre}
                          </span>
                        </td>
                        {BALANCE_SERIES_ANIOS.map((yr) => {
                          const cell = esp.porAnio[yr];
                          return (
                            <React.Fragment key={yr}>
                              <td className="py-1.5 px-2 text-center tabular-nums border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950/70 text-slate-900 dark:text-sky-50 font-semibold">
                                {fmt(cell.necesidadBrutaArima)}
                              </td>
                              <td className="py-1.5 px-2 text-center tabular-nums border border-slate-200 dark:border-slate-700 bg-amber-50 dark:bg-amber-950/20 text-slate-900 dark:text-amber-100">
                                {fmt(cell.egresados)}
                              </td>
                              <td
                                className={`py-1.5 px-2 text-center tabular-nums font-black border border-slate-200 dark:border-slate-700 ${yr === 2031
                                  ? cell.necesidadNeta > 0
                                    ? 'bg-orange-100 text-orange-950 dark:bg-orange-700 dark:text-white'
                                    : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                                  : cell.necesidadNeta > 0
                                    ? 'bg-pink-50 dark:bg-pink-950/25 text-pink-900 dark:text-pink-200'
                                    : 'bg-emerald-50 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                                  }`}
                              >
                                {fmt(cell.necesidadNeta)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-black text-xs">
                      <td className="py-2.5 px-3 border border-slate-700 sticky left-0 z-10 bg-slate-900">
                        TOTAL {activeTerritorySeries?.etiqueta}
                      </td>
                      {BALANCE_SERIES_ANIOS.map((yr) => {
                        const c = activeTerritoryTotals[yr];
                        return (
                          <React.Fragment key={yr}>
                            <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-sky-200">
                              {fmt(c.necesidadBrutaArima)}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-amber-200">
                              {fmt(c.egresados)}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-[#f1d07c]">
                              {fmt(c.necesidadNeta)}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Vista 3: Apertura de Plazas en 5 años (2027-2031) editable y persistente en Supabase */}
        {viewMode === 'plazas' && (
          <div className="space-y-4">
            <div className="rounded-2xl p-4 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Plan Quinquenal de Apertura de Plazas (2027–2031) · {activeTerritorySeries?.etiqueta}
                  </h3>
                  {planSync.status === 'saved' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      Guardado en Supabase {planSync.time ? `(${planSync.time})` : ''}
                    </span>
                  )}
                  {planSync.status === 'saving' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                      Guardando en Supabase...
                    </span>
                  )}
                  {planSync.status === 'error' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      Error BD: {planSync.error}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeDepto === 'TODOS' || activeDepto === 'NACIONAL'
                    ? 'Vista consolidada nacional (suma de los 9 departamentos). Selecciona un departamento arriba (ej. ORURO) para llenar o editar las plazas por año.'
                    : 'Ingresa la cantidad de plazas a cubrir por año (2027–2031) para cada especialidad. Los cambios se guardan automáticamente en la base de datos.'}
                </p>
                {necesidadesSavedAt && (
                  <p className="text-[10px] text-indigo-700 dark:text-indigo-300 font-semibold mt-0.5">
                    Última carga de necesidades a BD:{' '}
                    {new Date(necesidadesSavedAt).toLocaleString('es-BO')}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeDepto !== 'TODOS' && activeDepto !== 'NACIONAL' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAutoDistributeDepto(activeDepto)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 transition-all cursor-pointer"
                      title="Reparte equitativamente en 5 años las necesidades netas positivas de 2031"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                      <span>Distribuir Auto (5 años)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearDeptoPlazas(activeDepto)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-all cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Limpiar Depto</span>
                    </button>
                  </>
                )}
                {(() => {
                  const buildPlanExportRows = () => {
                    const isNac = activeDepto === 'TODOS' || activeDepto === 'NACIONAL';
                    const q = searchQuery.trim().toLowerCase();
                    const deptList = isNac
                      ? [...(payload?.departamentos ?? [])].sort((a, b) =>
                          a.departamento.localeCompare(b.departamento, 'es')
                        )
                      : payload?.departamentos.filter((d) => d.departamento === activeDepto) ?? [];

                    const out: Array<{
                      departamento: string;
                      especialidad: string;
                      necesidadNeta2031: number;
                      plazasAnio: number;
                      esfms: Array<{
                        esfmName: string;
                        puntaje: string;
                        detalleCriterios: string;
                        criteriosValores: [string, string, string, string, string];
                      }>;
                    }> = [];

                    for (const dept of deptList) {
                      const sortedEsps = [...dept.especialidades]
                        .filter((esp) => {
                          if (activeNivel !== 'TODOS' && esp.nivelCodigo !== activeNivel) return false;
                          if (q && !esp.nombre.toLowerCase().includes(q)) return false;
                          return true;
                        })
                        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

                      for (const esp of sortedEsps) {
                        const plazasAnio =
                          planPlazas[dept.departamento]?.[String(esp.especialidadId)]?.[exportYear] ?? 0;
                        if (plazasAnio <= 0) continue;

                        const meta = espMetaMap[`${dept.departamento}__${esp.especialidadId}`];
                        const list: string[] = Array.isArray(meta?.esfms)
                          ? meta.esfms
                          : meta?.esfm
                            ? [meta.esfm]
                            : [];
                        const esfmEntries = list.map((esfmName) => {
                          const fmtCrit = formatCriteriosDetallePdf(meta?.evaluaciones?.[esfmName]);
                          return {
                            esfmName,
                            puntaje: fmtCrit.puntaje,
                            detalleCriterios: fmtCrit.detalle,
                            criteriosValores: fmtCrit.criteriosValores,
                          };
                        });

                        out.push({
                          departamento: dept.etiqueta || dept.departamento,
                          especialidad: esp.nombre,
                          necesidadNeta2031: esp.porAnio[2031].necesidadNeta,
                          plazasAnio,
                          esfms: esfmEntries,
                        });
                      }
                    }

                    return out;
                  };

                  const buildCentralizadorData = () => {
                    const isNac = activeDepto === 'TODOS' || activeDepto === 'NACIONAL';
                    const q = searchQuery.trim().toLowerCase();
                    const deptList = isNac
                      ? [...(payload?.departamentos ?? [])].sort((a, b) =>
                          a.departamento.localeCompare(b.departamento, 'es')
                        )
                      : payload?.departamentos.filter((d) => d.departamento === activeDepto) ?? [];

                    const departamentos = deptList.map((d) => ({
                      key: d.departamento,
                      label: d.etiqueta || d.departamento,
                    }));

                    const baseEsps = [...(activeTerritorySeries?.especialidades ?? [])]
                      .filter((esp) => {
                        if (activeNivel !== 'TODOS' && esp.nivelCodigo !== activeNivel) return false;
                        if (q && !esp.nombre.toLowerCase().includes(q)) return false;
                        return true;
                      });

                    const rows = baseEsps.map((esp) => {
                      const porDepto: Record<string, number> = {};
                      let totalAsignado = 0;
                      for (const d of deptList) {
                        const val =
                          planPlazas[d.departamento]?.[String(esp.especialidadId)]?.[exportYear] ?? 0;
                        porDepto[d.departamento] = val;
                        totalAsignado += val;
                      }
                      const demandaBruta2031 = esp.porAnio[2031].necesidadBrutaArima;
                      const egresados2031 = esp.porAnio[2031].egresados;
                      const necesidadNeta2031 = esp.porAnio[2031].necesidadNeta;
                      const saldo = necesidadNeta2031 > 0 ? necesidadNeta2031 - totalAsignado : 0;
                      return {
                        especialidad: esp.nombre,
                        demandaBruta2031,
                        egresados2031,
                        necesidadNeta2031,
                        porDepto,
                        totalAsignado,
                        saldo,
                      };
                    });

                    const egresadosLabel =
                      config.tipoAsignacionEgresados === 'local'
                        ? '2. LUGAR DE EGRESO (SEDE FÍSICA)'
                        : '1. EJERCICIO DOCENTE (RETORNO A DEPTO)';

                    return { departamentos, egresadosLabel, rows };
                  };

                  return (
                    <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
                      <select
                        value={exportYear}
                        onChange={(e) => setExportYear(e.target.value as PlanAnioKey)}
                        className="px-2 py-1.5 text-xs font-black bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border-r border-slate-300 dark:border-slate-700 focus:outline-none cursor-pointer"
                        aria-label="Año de gestión a exportar"
                      >
                        {PLAN_YEARS.map((yr) => (
                          <option key={yr} value={yr} className="text-slate-900 bg-white">
                            {yr}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          exportPlanGestionPdf({
                            anio: exportYear,
                            territorioEtiqueta: activeTerritorySeries?.etiqueta ?? activeDepto,
                            cupoPorPlaza: config.cupoPorPlaza,
                            rows: buildPlanExportRows(),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black bg-rose-600 hover:bg-rose-700 text-white transition-all cursor-pointer"
                        title={`Descargar PDF de Admisión ${exportYear}`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>PDF {exportYear}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportPlanGestionExcel({
                            anio: exportYear,
                            territorioEtiqueta: activeTerritorySeries?.etiqueta ?? activeDepto,
                            cupoPorPlaza: config.cupoPorPlaza,
                            rows: buildPlanExportRows(),
                            centralizador: buildCentralizadorData(),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer"
                        title={`Descargar Excel Centralizador + Criterios de Admisión ${exportYear}`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Excel {exportYear}</span>
                      </button>
                    </div>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => persistPlanToDb(planPlazas, true)}
                  disabled={planSync.status === 'saving'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#0f2942] hover:bg-[#1a3a5c] disabled:opacity-60 text-white border border-[#c9a751] shadow-xs transition-all cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5 text-[#f1d07c]" />
                  <span>Cargar Necesidades y Plan a BD</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-300 dark:border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="py-2.5 px-3 text-left font-black text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 min-w-[250px] sticky left-0 z-10"
                      >
                        ESPECIALIDAD OFICIAL (SEP)
                      </th>
                      <th
                        rowSpan={2}
                        className="py-2.5 px-2.5 text-left font-black text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 min-w-[235px]"
                      >
                        ESFM A ASIGNAR
                      </th>
                      <th className="py-2 px-2 text-center font-black uppercase text-[10px] bg-amber-100 dark:bg-slate-800 text-slate-900 dark:text-[#f1d07c] border border-slate-300 dark:border-slate-700">
                        {activeTerritorySeries?.etiqueta} · APERTURA PLAZAS
                      </th>
                      {PLAN_YEARS.map((yr) => (
                        <th
                          key={yr}
                          className="py-2 px-2 text-center font-black text-xs bg-amber-100 dark:bg-slate-800 text-slate-900 dark:text-[#f1d07c] border border-slate-300 dark:border-slate-700"
                        >
                          {yr}
                        </th>
                      ))}
                      <th
                        colSpan={2}
                        className="py-2 px-2 text-center font-black uppercase text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700"
                      >
                        BALANCE COBERTURA 2031
                      </th>
                    </tr>
                    <tr className="text-[9.5px] font-black uppercase">
                      <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-amber-100 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 min-w-[96px]">
                        NECESIDAD NETA
                      </th>
                      {PLAN_YEARS.map((yr) => (
                        <th
                          key={yr}
                          className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 min-w-[88px]"
                        >
                          ASIGNACIÓN PLAZAS
                        </th>
                      ))}
                      <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-indigo-100 dark:bg-indigo-950/70 text-indigo-950 dark:text-indigo-200 min-w-[88px]">
                        TOTAL ASIGNADO
                      </th>
                      <th className="py-1.5 px-2 text-center border border-slate-300 dark:border-slate-700 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-200 min-w-[96px]">
                        SALDO PENDIENTE
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEspecialidades.map((esp) => {
                      const need2031 = esp.porAnio[2031].necesidadNeta;
                      const alloc = getEspPlazaRow(esp.especialidadId);
                      const totalAsignado = PLAN_YEARS.reduce((s, yr) => s + (alloc[yr] ?? 0), 0);
                      const saldo = need2031 > 0 ? need2031 - totalAsignado : 0;
                      const esEditable = activeDepto !== 'TODOS' && activeDepto !== 'NACIONAL';
                      const metaKey = `${activeDepto}__${esp.especialidadId}`;
                      const meta = espMetaMap[metaKey] ?? {};
                      const selectedEsfms: string[] = Array.isArray(meta.esfms)
                        ? meta.esfms
                        : meta.esfm
                          ? [meta.esfm]
                          : [];
                      const rowColor: RowColorKey = meta.color ?? 'default';
                      const rowBgClass = ROW_COLOR_MAP[rowColor];
                      const esfmOptions =
                        activeDepto === 'TODOS' || activeDepto === 'NACIONAL'
                          ? Object.entries(ESFMS_POR_DEPTO).flatMap(([d, list]) =>
                            list.map((name) => `${d} · ${name}`)
                          )
                          : ESFMS_POR_DEPTO[activeDepto === 'POTOSÍ' ? 'POTOSI' : activeDepto] ?? [];
                      const availableEsfms = esfmOptions.filter((name) => !selectedEsfms.includes(name));

                      return (
                        <tr key={esp.especialidadId} className={`hover:brightness-95 dark:hover:brightness-110 transition-colors ${rowBgClass}`}>
                          <td
                            className={`py-1.5 px-3 font-bold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 sticky left-0 z-10 ${rowBgClass} ${NIVEL_ACCENT[esp.nivelCodigo] ?? ''
                              }`}
                          >
                            <div className="flex flex-col gap-1">
                              <span className="block truncate max-w-[260px]" title={esp.nombre}>
                                {esp.nombre}
                              </span>
                              <div className="flex items-center gap-1" title="Cambiar color de especialidad">
                                {ROW_COLOR_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => updateEspMeta(activeDepto, esp.especialidadId, { color: opt.key })}
                                    className={`w-3.5 h-3.5 rounded-full border cursor-pointer transition-transform ${opt.dotClass} ${rowColor === opt.key ? 'ring-2 ring-[#0f2942] dark:ring-white scale-110' : 'opacity-75 hover:opacity-100'
                                      }`}
                                    title={opt.label}
                                    aria-label={`Color ${opt.label} para ${esp.nombre}`}
                                  />
                                ))}
                              </div>
                            </div>
                          </td>
                          <td className={`p-1.5 border border-slate-200 dark:border-slate-700 align-top min-w-[235px] ${rowBgClass}`}>
                            <div className="flex flex-col gap-1">
                              {selectedEsfms.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {selectedEsfms.map((esfmName) => {
                                    const evalObj = meta.evaluaciones?.[esfmName];
                                    const summary = summarizeEval(evalObj);
                                    const ratio = summary.aplicables > 0 ? summary.cumple / summary.aplicables : 1;
                                    const scoreClass = !summary.hasEval
                                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                      : ratio >= 0.8
                                        ? 'bg-emerald-600 text-white'
                                        : ratio >= 0.5
                                          ? 'bg-amber-500 text-slate-950'
                                          : 'bg-rose-600 text-white';
                                    return (
                                      <span
                                        key={esfmName}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-600 text-[10px] font-bold text-slate-800 dark:text-slate-100 max-w-[230px]"
                                      >
                                        <span className="truncate" title={esfmName}>{esfmName}</span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEvalModal({
                                              depto: activeDepto,
                                              especialidadId: esp.especialidadId,
                                              especialidadNombre: esp.nombre,
                                              esfmName,
                                              isNew: false,
                                              criterios: evalObj ? { ...evalObj } : { ...DEFAULT_CRITERIOS_EVAL },
                                            })
                                          }
                                          className={`px-1.5 py-0.2 rounded text-[9.5px] font-black cursor-pointer shrink-0 hover:opacity-90 ${scoreClass}`}
                                          title={`${summary.tooltip}\n(Clic para ver detalle / editar)`}
                                        >
                                          {summary.label}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextEvals = { ...(meta.evaluaciones ?? {}) };
                                            delete nextEvals[esfmName];
                                            updateEspMeta(activeDepto, esp.especialidadId, {
                                              esfms: selectedEsfms.filter((x) => x !== esfmName),
                                              esfm: undefined,
                                              evaluaciones: nextEvals,
                                            });
                                          }}
                                          className="text-rose-600 dark:text-rose-400 hover:text-rose-800 font-black cursor-pointer shrink-0 leading-none"
                                          aria-label={`Quitar ${esfmName}`}
                                          title="Quitar ESFM"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              <select
                                value=""
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val || selectedEsfms.includes(val)) return;
                                  setEvalModal({
                                    depto: activeDepto,
                                    especialidadId: esp.especialidadId,
                                    especialidadNombre: esp.nombre,
                                    esfmName: val,
                                    isNew: true,
                                    criterios: { ...DEFAULT_CRITERIOS_EVAL },
                                  });
                                }}
                                className="w-full max-w-[225px] text-[11px] font-semibold py-1 px-2 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c9a751] cursor-pointer"
                                aria-label={`Agregar ESFM a asignar para ${esp.nombre}`}
                              >
                                <option value="">
                                  {selectedEsfms.length > 0 ? '+ Agregar otra ESFM...' : '— Asignar ESFM (evaluar)...'}
                                </option>
                                {availableEsfms.map((esfmName) => {
                                  const tInfo = getEsfmTechoInfo(activeDepto, esfmName);
                                  return (
                                    <option key={esfmName} value={esfmName}>
                                      {tInfo ? `${esfmName} (Libre: ${tInfo.libreRestante})` : esfmName}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          </td>
                          <td
                            className={`py-1.5 px-2 text-center tabular-nums font-black border border-slate-200 dark:border-slate-700 ${rowColor !== 'default'
                              ? `${rowBgClass} text-slate-900 dark:text-white`
                              : need2031 > 0
                                ? 'bg-amber-50 dark:bg-amber-950/80 text-slate-900 dark:text-amber-100'
                                : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-100'
                              }`}
                          >
                            {fmt(need2031)}
                          </td>

                          {PLAN_YEARS.map((yr) => (
                            <td
                              key={yr}
                              className={`p-1 text-center border border-slate-200 dark:border-slate-700 ${rowColor !== 'default' ? rowBgClass : 'bg-white dark:bg-slate-900'
                                }`}
                            >
                              {esEditable ? (
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={alloc[yr] === 0 ? '' : alloc[yr]}
                                  placeholder="0"
                                  onChange={(e) =>
                                    handlePlazaInputChange(
                                      activeDepto,
                                      esp.especialidadId,
                                      yr,
                                      e.target.value
                                    )
                                  }
                                  className="w-full text-center font-bold tabular-nums text-xs py-1 px-1.5 rounded-md bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#c9a751]"
                                  aria-label={`${esp.nombre} ${yr}`}
                                />
                              ) : (
                                <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                                  {fmt(alloc[yr])}
                                </span>
                              )}
                            </td>
                          ))}

                          <td
                            className={`py-1.5 px-2 text-center tabular-nums font-black border border-slate-200 dark:border-slate-700 ${rowColor !== 'default'
                              ? `${rowBgClass} text-slate-900 dark:text-white`
                              : 'bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-950 dark:text-white'
                              }`}
                          >
                            {fmt(totalAsignado)}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-center tabular-nums font-black border border-slate-200 dark:border-slate-700 ${rowColor !== 'default'
                              ? `${rowBgClass} ${need2031 <= 0 || saldo <= 0 ? 'text-emerald-950 dark:text-white' : 'text-[#9a3412] dark:text-amber-100'}`
                              : need2031 <= 0 || saldo <= 0
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/80 dark:text-emerald-100'
                                : 'bg-orange-100 text-[#c55a11] dark:bg-orange-950/80 dark:text-orange-200'
                              }`}
                          >
                            {need2031 <= 0
                              ? 'Cubierto'
                              : saldo <= 0
                                ? `Cubierto (${fmt(Math.abs(saldo))} ext.)`
                                : `Faltan ${fmt(saldo)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    {(() => {
                      const totNeed = filteredEspecialidades.reduce(
                        (s, e) => s + e.porAnio[2031].necesidadNeta,
                        0
                      );
                      const totNeedPos = filteredEspecialidades.reduce(
                        (s, e) => s + Math.max(0, e.porAnio[2031].necesidadNeta),
                        0
                      );
                      const totYears: AsignacionPlazasAnual = {
                        '2027': 0,
                        '2028': 0,
                        '2029': 0,
                        '2030': 0,
                        '2031': 0,
                      };
                      for (const esp of filteredEspecialidades) {
                        const r = getEspPlazaRow(esp.especialidadId);
                        for (const yr of PLAN_YEARS) totYears[yr] += r[yr] ?? 0;
                      }
                      const totAsig = PLAN_YEARS.reduce((s, yr) => s + totYears[yr], 0);
                      const totSaldo = Math.max(0, totNeedPos - totAsig);

                      return (
                        <tr className="bg-slate-900 text-white font-black text-xs">
                          <td colSpan={2} className="py-2.5 px-3 border border-slate-700 sticky left-0 z-10 bg-slate-900">
                            TOTAL {activeTerritorySeries?.etiqueta}
                          </td>
                          <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-amber-200">
                            {fmt(totNeedPos)}
                          </td>
                          {PLAN_YEARS.map((yr) => (
                            <td
                              key={yr}
                              className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-pink-200"
                            >
                              {fmt(totYears[yr])}
                            </td>
                          ))}
                          <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-indigo-200">
                            {fmt(totAsig)}
                          </td>
                          <td className="py-2.5 px-2 text-center tabular-nums border border-slate-700 text-[#f1d07c]">
                            {totSaldo === 0 ? 'Cubierto' : `Faltan ${fmt(totSaldo)}`}
                          </td>
                        </tr>
                      );
                    })()}
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {evalModal && (() => {
        const modalSummary = summarizeEval(evalModal.criterios);
        const modalKey = `${evalModal.depto}__${evalModal.especialidadId}`;
        const existingMeta = espMetaMap[modalKey] ?? {};
        const existingEsfms: string[] = Array.isArray(existingMeta.esfms)
          ? existingMeta.esfms
          : existingMeta.esfm
            ? [existingMeta.esfm]
            : [];

        const handleConfirmEval = () => {
          const nextEsfms = existingEsfms.includes(evalModal.esfmName)
            ? existingEsfms
            : [...existingEsfms, evalModal.esfmName];
          const nextEvals = {
            ...(existingMeta.evaluaciones ?? {}),
            [evalModal.esfmName]: evalModal.criterios,
          };
          updateEspMeta(evalModal.depto, evalModal.especialidadId, {
            esfms: nextEsfms,
            esfm: undefined,
            evaluaciones: nextEvals,
          });
          setEvalModal(null);
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3"
            role="dialog"
            aria-modal="true"
            aria-labelledby="eval-modal-title"
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#0f2942] text-white flex items-start justify-between gap-2 border-b-2 border-[#c9a751]">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-[#f1d07c]">
                    <ClipboardCheck className="w-3 h-3 shrink-0" />
                    <span>Evaluación · {evalModal.depto}</span>
                  </div>
                  <h3 id="eval-modal-title" className="text-xs font-black truncate mt-0.5">
                    {evalModal.esfmName}
                  </h3>
                  <p className="text-[10px] text-slate-300 truncate">{evalModal.especialidadNombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEvalModal(null)}
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                  aria-label="Cerrar evaluación"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 space-y-2">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Cumplimiento:
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${modalSummary.aplicables > 0 && modalSummary.cumple / modalSummary.aplicables >= 0.8
                        ? 'bg-emerald-600 text-white'
                        : modalSummary.aplicables > 0 && modalSummary.cumple / modalSummary.aplicables >= 0.5
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-rose-600 text-white'
                      }`}
                  >
                    {modalSummary.label} cumplen
                  </span>
                </div>

                <div className="space-y-1.5">
                  {CRITERIOS_ASIGNACION.map((crit) => {
                    const currentState = evalModal.criterios[crit.key] ?? 'no_aplica';
                    const opts: Array<{ val: CriterioEstado; label: string; activeCls: string }> = [
                      {
                        val: 'cumple',
                        label: 'Cumple',
                        activeCls: 'bg-emerald-600 text-white border-emerald-700 shadow-xs',
                      },
                      {
                        val: 'no_cumple',
                        label: 'No cumple',
                        activeCls: 'bg-rose-600 text-white border-rose-700 shadow-xs',
                      },
                      {
                        val: 'pendiente',
                        label: 'Pendiente',
                        activeCls: 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs',
                      },
                      {
                        val: 'no_aplica',
                        label: 'No aplica',
                        activeCls: 'bg-slate-800 text-white border-slate-950 dark:bg-slate-200 dark:text-slate-950 dark:border-white shadow-xs',
                      },
                    ];

                    return (
                      <div
                        key={crit.key}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight">
                            {crit.key}. {crit.label}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {opts.map((o) => {
                              const active = currentState === o.val;
                              return (
                                <button
                                  key={o.val}
                                  type="button"
                                  onClick={() =>
                                    setEvalModal((prev) =>
                                      prev
                                        ? {
                                          ...prev,
                                          criterios: { ...prev.criterios, [crit.key]: o.val },
                                        }
                                        : null
                                    )
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${active
                                      ? o.activeCls
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                  {o.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        {crit.key === '5' && (() => {
                          const tInfo = getEsfmTechoInfo(evalModal.depto, evalModal.esfmName);
                          if (!tInfo) return null;
                          const prevWasCumple =
                            !evalModal.isNew &&
                            existingMeta.evaluaciones?.[evalModal.esfmName]?.['5'] === 'cumple';
                          const usadosSinActual = Math.max(0, tInfo.usados - (prevWasCumple ? 1 : 0));
                          const descActual = currentState === 'cumple' ? 1 : 0;
                          const libreDespues = tInfo.libreBase - usadosSinActual - descActual;
                          return (
                            <div
                              className={`flex flex-wrap items-center justify-between gap-1 px-2 py-1 rounded text-[10px] font-bold border ${
                                libreDespues <= 0
                                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                              }`}
                            >
                              <span>
                                Techo: {tInfo.techo} · Ocup.: {tInfo.cubierta} · Libre base: {tInfo.libreBase}
                                {usadosSinActual > 0 ? ` (-${usadosSinActual} asig.)` : ''}
                              </span>
                              <span className="font-black">
                                Libre restante: {libreDespues} {descActual === 1 ? '(-1)' : '(sin desc.)'}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEvalModal(null)}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEval}
                  className="px-3.5 py-1.5 rounded-lg text-[11px] font-black bg-[#0f2942] hover:bg-[#173b5e] text-white cursor-pointer shadow-xs"
                >
                  {evalModal.isNew ? 'Confirmar' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
