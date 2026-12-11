'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Filter,
  GraduationCap,
  GripVertical,
  Layers,
  MapPin,
  PlusCircle,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import {
  getNivelEspecialidad,
  NIVEL_META,
  NIVEL_ORDER,
  NivelEspecialidad,
} from '@/lib/constants/esfmNiveles';
import { getVariacionDemograficaPct } from '@/lib/demografiaProyeccion';
import {
  BalanceDeptoEspItem,
  BalanceSimConfig,
  calcularBalanceDeptoEspecialidad,
  DEFAULT_BALANCE_CONFIG,
  EspecialidadBalanceMin,
  loadBalanceConfig,
  repartirPlazasHamilton,
} from '@/lib/balanceConfig';
import { ActaDepartamentoInput, exportActaDepartamentoPdf } from '@/lib/exportActaDepartamentoPdf';
import { DbSyncState, fetchRemoteConfig, saveRemoteConvocatoriasState } from '@/lib/configSync';
import requerimientoDeptoData from '@/data/requerimiento_departamental_2027.json';
import techoPresupuestarioData from '@/data/techo_presupuestario_esfm.json';

const TECHO_ESFM_MAP = techoPresupuestarioData.por_esfm_key as Record<
  string,
  { techo: number; cubierta: number; libre: number }
>;

const TECHO_DEPTO_MAP = (() => {
  const map: Record<string, { techo: number; cubierta: number; libre: number }> = {};
  for (const r of techoPresupuestarioData.registros as Array<{
    departamento: string;
    techo: number;
    cubierta: number;
    libre: number;
  }>) {
    if (!map[r.departamento]) {
      map[r.departamento] = { techo: 0, cubierta: 0, libre: 0 };
    }
    map[r.departamento].techo += r.techo;
    map[r.departamento].cubierta += r.cubierta;
    map[r.departamento].libre += r.libre;
  }
  return map;
})();

const REQ_POR_DEPTO_ESP = requerimientoDeptoData.por_depto_especialidad as Record<
  string,
  Record<string, number>
>;
const REQ_OTROS_POR_DEPTO = requerimientoDeptoData.otros_por_depto as Record<
  string,
  Array<{ especialidad: string; total: number }>
>;

interface RegistroInscrito {
  d: string; // Departamento
  e: string; // ESFM / UA
  g: number; // Gestión (2022-2026)
  a: number; // Año que cursa (1-5)
  s: string; // Especialidad
  c: number; // Cantidad de estudiantes
}

interface InscritosDataset {
  fuente: string;
  total_registros: number;
  gestiones: number[];
  anios: number[];
  departamentos: string[];
  registros: RegistroInscrito[];
}

const GESTIONES = [2022, 2023, 2024, 2025, 2026] as const;
type GestionAnio = (typeof GESTIONES)[number];

interface ConvocatoriaEspRow {
  departamento: string;
  esfm: string;
  especialidad: string;
  nivel: NivelEspecialidad;
  porGestion: Record<GestionAnio, number>;
  convocatoriasCount: number;
  totalAdmitidos: number;
  excluidosCount: number;
  esNuevaHabilitacion?: boolean;
}

interface EsfmConvGroup {
  esfm: string;
  especialidades: ConvocatoriaEspRow[];
  totalConvocatorias: number;
  totalAdmitidos: number;
}

interface DeptoConvGroup {
  departamento: string;
  esfms: EsfmConvGroup[];
  totalConvocatorias: number;
  totalEspecialidades: number;
  totalAdmitidos: number;
}

const CONVOCATORIA_BADGE: Record<number, string> = {
  5: 'bg-emerald-600 text-white border-emerald-700',
  4: 'bg-blue-600 text-white border-blue-700',
  3: 'bg-indigo-600 text-white border-indigo-700',
  2: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-[#c9a751] dark:border-[#c9a751]/40',
  1: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const NUEVAS_HAB_STORAGE_KEY = 'esfm_nuevas_habilitaciones_v1';
const EXTRA_HAB_STORAGE_KEY = 'esfm_habilitaciones_extra_v1';
const MANUAL_PLAZAS_STORAGE_KEY = 'esfm_manual_plazas_v1';
const MIN_EST_STORAGE_KEY = 'esfm_conv_min_estudiantes_v1';
const MOSTRAR_ANIOS_STORAGE_KEY = 'esfm_conv_mostrar_anios_v1';

const getRowKey = (r: Pick<ConvocatoriaEspRow, 'departamento' | 'esfm' | 'especialidad'>) =>
  `${r.departamento}__${r.esfm}__${r.especialidad}`;

interface BalanceDemandaPayload {
  departamentos: string[];
  especialidades: EspecialidadBalanceMin[];
}

interface ConvocatoriasEsfmViewProps {
  balanceConfig?: BalanceSimConfig;
  onOpenBalance?: () => void;
}

export function ConvocatoriasEsfmView({
  balanceConfig: propConfig,
  onOpenBalance,
}: ConvocatoriasEsfmViewProps = {}) {
  const [dataset, setDataset] = useState<InscritosDataset | null>(null);
  const [balanceData, setBalanceData] = useState<BalanceDemandaPayload | null>(null);
  const [localConfig, setLocalConfig] = useState<BalanceSimConfig>(DEFAULT_BALANCE_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDepto, setSelectedDepto] = useState<string>('TODOS');
  const [selectedEsfm, setSelectedEsfm] = useState<string>('TODAS');
  const [selectedNivel, setSelectedNivel] = useState<'TODOS' | NivelEspecialidad>('TODOS');
  const [selectedEspecialidad, setSelectedEspecialidad] = useState<string>('TODAS');
  const [filterConvCount, setFilterConvCount] = useState<number | 'TODAS'>('TODAS');
  const [minEstudiantes, setMinEstudiantes] = useState<number>(10);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'jerarquia' | 'ranking' | 'resumen_depto'>('jerarquia');
  const [mostrarAnios, setMostrarAnios] = useState<boolean>(true);
  const [expandedDeptos, setExpandedDeptos] = useState<Set<string>>(new Set());
  const [expandedEsfms, setExpandedEsfms] = useState<Set<string>>(new Set());
  const [manualPlazas, setManualPlazas] = useState<Record<string, number>>({});
  const [limitesPorDepto, setLimitesPorDepto] = useState<Record<string, number>>({});
  const [nuevasHabilitaciones, setNuevasHabilitaciones] = useState<Record<string, string>>({});
  const [habilitacionesExtra, setHabilitacionesExtra] = useState<string[]>([]);
  const [nuevasHydrated, setNuevasHydrated] = useState<boolean>(false);
  const [convSyncState, setConvSyncState] = useState<DbSyncState>({ status: 'idle' });
  const skipNextRemoteConvSaveRef = useRef<boolean>(false);
  const [draggingMissing, setDraggingMissing] = useState<{ departamento: string; especialidad: string } | null>(null);
  const [dragOverEsfmKey, setDragOverEsfmKey] = useState<string | null>(null);
  const [showReqModal, setShowReqModal] = useState<boolean>(false);

  const cfg = propConfig ?? localConfig;

  useEffect(() => {
    if (!propConfig) {
      setLocalConfig(loadBalanceConfig());
    }
  }, [propConfig]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NUEVAS_HAB_STORAGE_KEY);
      if (raw) setNuevasHabilitaciones(JSON.parse(raw) as Record<string, string>);
      const rawExtra = window.localStorage.getItem(EXTRA_HAB_STORAGE_KEY);
      if (rawExtra) setHabilitacionesExtra(JSON.parse(rawExtra) as string[]);
      const rawManual = window.localStorage.getItem(MANUAL_PLAZAS_STORAGE_KEY);
      if (rawManual) setManualPlazas(JSON.parse(rawManual) as Record<string, number>);
      const rawLimites = window.localStorage.getItem('esfm_limites_depto_v1');
      if (rawLimites) setLimitesPorDepto(JSON.parse(rawLimites) as Record<string, number>);
      const rawMin = window.localStorage.getItem(MIN_EST_STORAGE_KEY);
      if (rawMin) {
        const parsedMin = Number(rawMin);
        if (Number.isFinite(parsedMin) && parsedMin >= 1 && parsedMin <= 40) {
          setMinEstudiantes(Math.round(parsedMin));
        }
      }
      const rawAnios = window.localStorage.getItem(MOSTRAR_ANIOS_STORAGE_KEY);
      if (rawAnios === 'false' || rawAnios === 'true') {
        setMostrarAnios(rawAnios === 'true');
      }
    } catch {
      // ignore
    }
    setNuevasHydrated(true);

    fetchRemoteConfig().then((res) => {
      const st = res.data?.convocatorias_state;
      if (!res.ok || !st || typeof st !== 'object' || Object.keys(st).length === 0) return;
      skipNextRemoteConvSaveRef.current = true;
      if (st.nuevasHabilitaciones && typeof st.nuevasHabilitaciones === 'object') {
        setNuevasHabilitaciones(st.nuevasHabilitaciones);
      }
      if (Array.isArray(st.habilitacionesExtra)) {
        setHabilitacionesExtra(st.habilitacionesExtra);
      }
      if (st.manualPlazas && typeof st.manualPlazas === 'object') {
        setManualPlazas(st.manualPlazas);
      }
      if (st.limitesPorDepto && typeof st.limitesPorDepto === 'object') {
        setLimitesPorDepto(st.limitesPorDepto);
      }
      if (typeof st.minEstudiantes === 'number' && st.minEstudiantes >= 1 && st.minEstudiantes <= 40) {
        setMinEstudiantes(Math.round(st.minEstudiantes));
      }
      if (typeof st.mostrarAnios === 'boolean') {
        setMostrarAnios(st.mostrarAnios);
      }
    });
  }, []);

  useEffect(() => {
    if (!nuevasHydrated) return;
    try {
      window.localStorage.setItem(NUEVAS_HAB_STORAGE_KEY, JSON.stringify(nuevasHabilitaciones));
      window.localStorage.setItem(EXTRA_HAB_STORAGE_KEY, JSON.stringify(habilitacionesExtra));
      window.localStorage.setItem(MANUAL_PLAZAS_STORAGE_KEY, JSON.stringify(manualPlazas));
      window.localStorage.setItem('esfm_limites_depto_v1', JSON.stringify(limitesPorDepto));
      window.localStorage.setItem(MIN_EST_STORAGE_KEY, String(minEstudiantes));
      window.localStorage.setItem(MOSTRAR_ANIOS_STORAGE_KEY, String(mostrarAnios));
    } catch {
      // ignore
    }

    if (skipNextRemoteConvSaveRef.current) {
      skipNextRemoteConvSaveRef.current = false;
      return;
    }

    setConvSyncState({ status: 'saving' });
    const timer = window.setTimeout(async () => {
      const res = await saveRemoteConvocatoriasState({
        nuevasHabilitaciones,
        habilitacionesExtra,
        manualPlazas,
        limitesPorDepto,
        minEstudiantes,
        mostrarAnios,
      });
      if (res.ok) {
        setConvSyncState({
          status: 'saved',
          time: new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        });
      } else {
        setConvSyncState({ status: 'error', error: res.error || 'Error al guardar en BD' });
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [nuevasHabilitaciones, habilitacionesExtra, manualPlazas, limitesPorDepto, minEstudiantes, mostrarAnios, nuevasHydrated]);

  useEffect(() => {
    Promise.all([
      fetch('/api/inscritos-esfm').then((res) => {
        if (!res.ok) throw new Error('Error al cargar matrícula ESFM');
        return res.json() as Promise<InscritosDataset>;
      }),
      fetch('/api/balance-demanda').then((res) => {
        if (!res.ok) throw new Error('Error al cargar balance predictivo');
        return res.json() as Promise<BalanceDemandaPayload>;
      }),
    ])
      .then(([insData, balData]) => {
        setDataset(insData);
        setBalanceData(balData);
        setExpandedDeptos(new Set(insData.departamentos));
        const allEsfmKeys = new Set<string>();
        insData.registros.forEach((r) => {
          if (r.a === 1) allEsfmKeys.add(`${r.d}__${r.e}`);
        });
        setExpandedEsfms(allEsfmKeys);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Error desconocido');
        setLoading(false);
      });
  }, []);

  const fmt = (n: number) => n.toLocaleString('es-BO');

  // Construcción base de 1° Año (ingresos por convocatoria 2022-2026)
  const baseRows = useMemo((): { rows: ConvocatoriaEspRow[]; totalExcluidosGlobal: number } => {
    if (!dataset) return { rows: [], totalExcluidosGlobal: 0 };

    const map = new Map<
      string,
      {
        departamento: string;
        esfm: string;
        especialidad: string;
        porGestion: Record<GestionAnio, number>;
      }
    >();

    for (const r of dataset.registros) {
      if (r.a !== 1) continue;
      if (r.g < 2022 || r.g > 2026) continue;
      const key = `${r.d}__${r.e}__${r.s}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          departamento: r.d,
          esfm: r.e,
          especialidad: r.s,
          porGestion: { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 },
        };
        map.set(key, entry);
      }
      entry.porGestion[r.g as GestionAnio] += r.c;
    }

    const rows: ConvocatoriaEspRow[] = [];
    let totalExcluidosGlobal = 0;

    for (const item of map.values()) {
      let convocatoriasCount = 0;
      let totalAdmitidos = 0;
      let excluidosCount = 0;

      for (const g of GESTIONES) {
        const cant = item.porGestion[g];
        if (cant >= minEstudiantes) {
          convocatoriasCount += 1;
          totalAdmitidos += cant;
        } else if (cant > 0) {
          excluidosCount += 1;
          totalExcluidosGlobal += 1;
        }
      }

      if (convocatoriasCount === 0) continue;

      rows.push({
        departamento: item.departamento,
        esfm: item.esfm,
        especialidad: item.especialidad,
        nivel: getNivelEspecialidad(item.especialidad),
        porGestion: item.porGestion,
        convocatoriasCount,
        totalAdmitidos,
        excluidosCount,
      });
    }

    for (const [deptoEspKey, targetEsfm] of Object.entries(nuevasHabilitaciones)) {
      const [departamento, especialidad] = deptoEspKey.split('__');
      if (!departamento || !especialidad || !targetEsfm) continue;
      const alreadyExists = rows.some(
        (r) => r.departamento === departamento && r.esfm === targetEsfm && r.especialidad === especialidad
      );
      if (alreadyExists) continue;
      rows.push({
        departamento,
        esfm: targetEsfm,
        especialidad,
        nivel: getNivelEspecialidad(especialidad),
        porGestion: { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 },
        convocatoriasCount: 0,
        totalAdmitidos: 0,
        excluidosCount: 0,
        esNuevaHabilitacion: true,
      });
    }

    for (const fullKey of habilitacionesExtra) {
      const [departamento, targetEsfm, especialidad] = fullKey.split('__');
      if (!departamento || !targetEsfm || !especialidad) continue;
      const alreadyExists = rows.some(
        (r) => r.departamento === departamento && r.esfm === targetEsfm && r.especialidad === especialidad
      );
      if (alreadyExists) continue;
      rows.push({
        departamento,
        esfm: targetEsfm,
        especialidad,
        nivel: getNivelEspecialidad(especialidad),
        porGestion: { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 },
        convocatoriasCount: 0,
        totalAdmitidos: 0,
        excluidosCount: 0,
        esNuevaHabilitacion: true,
      });
    }

    rows.sort(
      (a, b) =>
        b.convocatoriasCount - a.convocatoriasCount ||
        b.totalAdmitidos - a.totalAdmitidos ||
        a.departamento.localeCompare(b.departamento) ||
        a.esfm.localeCompare(b.esfm) ||
        a.especialidad.localeCompare(b.especialidad)
    );

    return { rows, totalExcluidosGlobal };
  }, [dataset, minEstudiantes, nuevasHabilitaciones, habilitacionesExtra]);

  const esfmsDisponibles = useMemo(() => {
    const set = new Set<string>();
    baseRows.rows.forEach((r) => {
      if (selectedDepto === 'TODOS' || r.departamento === selectedDepto) {
        set.add(r.esfm);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [baseRows.rows, selectedDepto]);

  const especialidadesDisponibles = useMemo(() => {
    const set = new Set<string>();
    baseRows.rows.forEach((r) => {
      if (selectedDepto !== 'TODOS' && r.departamento !== selectedDepto) return;
      if (selectedEsfm !== 'TODAS' && r.esfm !== selectedEsfm) return;
      if (selectedNivel !== 'TODOS' && r.nivel !== selectedNivel) return;
      set.add(r.especialidad);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [baseRows.rows, selectedDepto, selectedEsfm, selectedNivel]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseRows.rows.filter((r) => {
      if (selectedDepto !== 'TODOS' && r.departamento !== selectedDepto) return false;
      if (selectedEsfm !== 'TODAS' && r.esfm !== selectedEsfm) return false;
      if (selectedNivel !== 'TODOS' && r.nivel !== selectedNivel) return false;
      if (selectedEspecialidad !== 'TODAS' && r.especialidad !== selectedEspecialidad) return false;
      if (filterConvCount !== 'TODAS' && r.convocatoriasCount !== filterConvCount) return false;
      if (q) {
        const hit =
          r.especialidad.toLowerCase().includes(q) ||
          r.esfm.toLowerCase().includes(q) ||
          r.departamento.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [baseRows.rows, selectedDepto, selectedEsfm, selectedNivel, selectedEspecialidad, filterConvCount, searchQuery]);

  const groupedByDepto = useMemo((): DeptoConvGroup[] => {
    const deptoMap = new Map<string, Map<string, ConvocatoriaEspRow[]>>();

    for (const r of filteredRows) {
      let esfmMap = deptoMap.get(r.departamento);
      if (!esfmMap) {
        esfmMap = new Map();
        deptoMap.set(r.departamento, esfmMap);
      }
      const list = esfmMap.get(r.esfm) ?? [];
      list.push(r);
      esfmMap.set(r.esfm, list);
    }

    const result: DeptoConvGroup[] = [];
    for (const [departamento, esfmMap] of deptoMap.entries()) {
      const esfms: EsfmConvGroup[] = [];
      let deptoConv = 0;
      let deptoAdmitidos = 0;
      let deptoEsp = 0;

      for (const [esfm, especialidades] of esfmMap.entries()) {
        especialidades.sort(
          (a, b) =>
            b.convocatoriasCount - a.convocatoriasCount ||
            b.totalAdmitidos - a.totalAdmitidos ||
            a.especialidad.localeCompare(b.especialidad)
        );
        const totalConvocatorias = especialidades.reduce((acc, x) => acc + x.convocatoriasCount, 0);
        const totalAdmitidos = especialidades.reduce((acc, x) => acc + x.totalAdmitidos, 0);
        deptoConv += totalConvocatorias;
        deptoAdmitidos += totalAdmitidos;
        deptoEsp += especialidades.length;
        esfms.push({ esfm, especialidades, totalConvocatorias, totalAdmitidos });
      }

      esfms.sort((a, b) => b.totalConvocatorias - a.totalConvocatorias || a.esfm.localeCompare(b.esfm));
      result.push({
        departamento,
        esfms,
        totalConvocatorias: deptoConv,
        totalEspecialidades: deptoEsp,
        totalAdmitidos: deptoAdmitidos,
      });
    }

    result.sort((a, b) => b.totalConvocatorias - a.totalConvocatorias || a.departamento.localeCompare(b.departamento));
    return result;
  }, [filteredRows]);

  const balanceMap = useMemo((): Record<string, BalanceDeptoEspItem> => {
    if (!balanceData) return {};
    return calcularBalanceDeptoEspecialidad(balanceData.especialidades, balanceData.departamentos, cfg);
  }, [balanceData, cfg]);

  // Reparto automático Hamilton de plazas departamentales por ESFM (sin alterar automáticamente por límite)
  const { plazasAutoMap, sinEsfmPorDepto } = useMemo(() => {
    const autoMap: Record<string, number> = {};
    const byDeptoEsp = new Map<string, ConvocatoriaEspRow[]>();

    for (const r of baseRows.rows) {
      const k = `${r.departamento}__${r.especialidad}`;
      const list = byDeptoEsp.get(k) ?? [];
      list.push(r);
      byDeptoEsp.set(k, list);
    }

    for (const [deptoEspKey, esfmRows] of byDeptoEsp.entries()) {
      const bal = balanceMap[deptoEspKey];
      const plazasReq = bal?.plazasRequeridas ?? 0;
      if (plazasReq <= 0) {
        esfmRows.forEach((r) => {
          autoMap[getRowKey(r)] = 0;
        });
        continue;
      }

      const dist = repartirPlazasHamilton(
        plazasReq,
        esfmRows.map((r) => {
          let recencia = 0;
          for (const g of GESTIONES) {
            if (r.porGestion[g] >= minEstudiantes) recencia = g;
          }
          return {
            key: getRowKey(r),
            peso: r.esNuevaHabilitacion ? 1 : r.convocatoriasCount,
            recencia,
            volumen: r.totalAdmitidos,
            label: r.esfm,
          };
        })
      );

      for (const r of esfmRows) {
        const rk = getRowKey(r);
        autoMap[rk] = dist[rk] ?? 0;
      }
    }

    const missingByDepto: Record<string, BalanceDeptoEspItem[]> = {};
    for (const [deptoEspKey, item] of Object.entries(balanceMap)) {
      if (item.plazasRequeridas <= 0) continue;
      if (!byDeptoEsp.has(deptoEspKey)) {
        const list = missingByDepto[item.departamento] ?? [];
        list.push(item);
        missingByDepto[item.departamento] = list;
      }
    }

    return { plazasAutoMap: autoMap, sinEsfmPorDepto: missingByDepto };
  }, [baseRows.rows, balanceMap, minEstudiantes]);

  const getPlazasAsignadas = (rowKey: string): number => manualPlazas[rowKey] ?? 0;

  const adjustManualPlazas = (rowKey: string, delta: number) => {
    const depto = rowKey.split('__')[0] ?? '';
    const hasLimite = depto in limitesPorDepto;
    const limite = hasLimite ? limitesPorDepto[depto] : Infinity;

    setManualPlazas((prev) => {
      const current = prev[rowKey] ?? 0;
      if (delta > 0 && hasLimite) {
        let totalDeptoActual = 0;
        for (const r of baseRows.rows) {
          if (r.departamento !== depto) continue;
          totalDeptoActual += prev[getRowKey(r)] ?? 0;
        }
        if (totalDeptoActual + delta > limite) {
          return prev;
        }
      }
      if (delta > 0 && hasLimite) {
        let totalDeptoActual = 0;
        for (const r of baseRows.rows) {
          if (r.departamento !== depto) continue;
          totalDeptoActual += prev[getRowKey(r)] ?? 0;
        }
        if (totalDeptoActual + delta > limite) {
          return prev;
        }
      }
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[rowKey];
        return copy;
      }
      return { ...prev, [rowKey]: next };
    });
  };

  const kpis = useMemo(() => {
    let totalConvocatorias = 0;
    let continuas5 = 0;
    let totalPlazasAsignadas = 0;
    const esfmSet = new Set<string>();
    const deptoEspReqSet = new Map<string, number>();

    for (const r of filteredRows) {
      const rk = getRowKey(r);
      totalConvocatorias += r.convocatoriasCount;
      if (r.convocatoriasCount === 5) continuas5 += 1;
      esfmSet.add(`${r.departamento}__${r.esfm}`);
      totalPlazasAsignadas += getPlazasAsignadas(rk);

      const deKey = `${r.departamento}__${r.especialidad}`;
      if (!deptoEspReqSet.has(deKey)) {
        deptoEspReqSet.set(deKey, balanceMap[deKey]?.plazasRequeridas ?? 0);
      }
    }

    let totalPlazasRequeridas = 0;
    for (const v of deptoEspReqSet.values()) totalPlazasRequeridas += v;

    // Sumar también las plazas pendientes (sin ESFM habilitada en el depto) que coincidan con los filtros activos
    const q = searchQuery.trim().toLowerCase();
    for (const [depto, items] of Object.entries(sinEsfmPorDepto)) {
      if (selectedDepto !== 'TODOS' && depto !== selectedDepto) continue;
      for (const item of items) {
        if (selectedNivel !== 'TODOS' && getNivelEspecialidad(item.especialidad) !== selectedNivel) continue;
        if (selectedEspecialidad !== 'TODAS' && item.especialidad !== selectedEspecialidad) continue;
        if (q && !item.especialidad.toLowerCase().includes(q) && !depto.toLowerCase().includes(q)) continue;
        const deKey = `${depto}__${item.especialidad}`;
        if (!deptoEspReqSet.has(deKey)) {
          totalPlazasRequeridas += item.plazasRequeridas;
        }
      }
    }

    return {
      totalConvocatorias,
      continuas5,
      especialidadesCount: filteredRows.length,
      esfmsCount: esfmSet.size,
      totalPlazasRequeridas,
      totalPlazasAsignadas,
    };
  }, [filteredRows, balanceMap, plazasAutoMap, manualPlazas, sinEsfmPorDepto, selectedDepto, selectedNivel, selectedEspecialidad, searchQuery]);

  const resumenDeptoNivel = useMemo(() => {
    interface DeptoNivelEntry {
      departamento: string;
      niveles: Record<NivelEspecialidad, number>;
      sinEsfmNiveles: Record<NivelEspecialidad, number>;
      totalAsignado: number;
      totalSinEsfm: number;
      total: number;
    }

    const emptyNiveles = (): Record<NivelEspecialidad, number> => ({
      INICIAL: 0,
      PRIMARIA: 0,
      SECUNDARIA: 0,
      TECNICA: 0,
      ESPECIAL: 0,
    });

    const deptoMap = new Map<string, DeptoNivelEntry>();
    const ensureEntry = (depto: string): DeptoNivelEntry => {
      let entry = deptoMap.get(depto);
      if (!entry) {
        entry = {
          departamento: depto,
          niveles: emptyNiveles(),
          sinEsfmNiveles: emptyNiveles(),
          totalAsignado: 0,
          totalSinEsfm: 0,
          total: 0,
        };
        deptoMap.set(depto, entry);
      }
      return entry;
    };

    for (const r of filteredRows) {
      const plazas = getPlazasAsignadas(getRowKey(r));
      const entry = ensureEntry(r.departamento);
      entry.niveles[r.nivel] += plazas;
      entry.totalAsignado += plazas;
      entry.total += plazas;
    }

    const sinEsfmLista: Array<BalanceDeptoEspItem & { nivel: NivelEspecialidad }> = [];
    const q = searchQuery.trim().toLowerCase();
    for (const [depto, items] of Object.entries(sinEsfmPorDepto)) {
      if (selectedDepto !== 'TODOS' && depto !== selectedDepto) continue;
      for (const item of items) {
        const nv = getNivelEspecialidad(item.especialidad);
        if (selectedNivel !== 'TODOS' && nv !== selectedNivel) continue;
        if (selectedEspecialidad !== 'TODAS' && item.especialidad !== selectedEspecialidad) continue;
        if (q && !item.especialidad.toLowerCase().includes(q) && !depto.toLowerCase().includes(q)) continue;
        const entry = ensureEntry(depto);
        entry.sinEsfmNiveles[nv] += item.plazasRequeridas;
        entry.totalSinEsfm += item.plazasRequeridas;
        entry.total += item.plazasRequeridas;
        sinEsfmLista.push({ ...item, nivel: nv });
      }
    }

    const rows = Array.from(deptoMap.values()).sort((a, b) =>
      a.departamento.localeCompare(b.departamento, 'es')
    );

    const totales = {
      asignado: emptyNiveles(),
      sinEsfm: emptyNiveles(),
      totalNiveles: emptyNiveles(),
      totalAsignado: 0,
      totalSinEsfm: 0,
      total: 0,
    };

    for (const row of rows) {
      for (const nv of NIVEL_ORDER) {
        totales.asignado[nv] += row.niveles[nv];
        totales.sinEsfm[nv] += row.sinEsfmNiveles[nv];
        totales.totalNiveles[nv] += row.niveles[nv] + row.sinEsfmNiveles[nv];
      }
      totales.totalAsignado += row.totalAsignado;
      totales.totalSinEsfm += row.totalSinEsfm;
      totales.total += row.total;
    }

    sinEsfmLista.sort((a, b) => b.plazasRequeridas - a.plazasRequeridas || a.departamento.localeCompare(b.departamento, 'es'));

    return { rows, totales, sinEsfmLista };
  }, [filteredRows, plazasAutoMap, manualPlazas, sinEsfmPorDepto, selectedDepto, selectedNivel, selectedEspecialidad, searchQuery]);

  const asignarNuevaHabilitacion = (departamento: string, especialidad: string, esfm: string) => {
    if (!esfm) return;
    setNuevasHabilitaciones((prev) => ({
      ...prev,
      [`${departamento}__${especialidad}`]: esfm,
    }));
    setExpandedDeptos((prev) => new Set(prev).add(departamento));
    setExpandedEsfms((prev) => new Set(prev).add(`${departamento}__${esfm}`));
  };

  const quitarNuevaHabilitacion = (departamento: string, especialidad: string, esfm?: string) => {
    setNuevasHabilitaciones((prev) => {
      const next = { ...prev };
      delete next[`${departamento}__${especialidad}`];
      return next;
    });
    if (esfm) {
      const extraKey = `${departamento}__${esfm}__${especialidad}`;
      setHabilitacionesExtra((prev) => prev.filter((k) => k !== extraKey));
    }
  };

  const agregarEspecialidadEsfm = (departamento: string, esfm: string, especialidad: string) => {
    if (!especialidad) return;
    const key = `${departamento}__${esfm}__${especialidad}`;
    setHabilitacionesExtra((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setExpandedDeptos((prev) => new Set(prev).add(departamento));
    setExpandedEsfms((prev) => new Set(prev).add(`${departamento}__${esfm}`));
  };

  const todasEspecialidadesOficiales = useMemo(() => {
    if (!balanceData?.especialidades) return [];
    return balanceData.especialidades.map((e) => e.nombre).sort((a, b) => a.localeCompare(b));
  }, [balanceData]);

  const getReqDeptoEst = (departamento: string, especialidad: string): number | null => {
    const deptoMap = REQ_POR_DEPTO_ESP[departamento];
    if (!deptoMap) return null;
    return deptoMap[especialidad] ?? 0;
  };

  const renderReqDeptoCell = (departamento: string, especialidad: string, brecha: number) => {
    const req = getReqDeptoEst(departamento, especialidad);
    if (req === null) {
      return <span className="text-[10px] text-slate-400 dark:text-slate-600">Sin Excel</span>;
    }
    if (req === 0) {
      return <span className="text-[10px] text-slate-400 dark:text-slate-600">0 pl.</span>;
    }
    return (
      <span className="inline-flex flex-col items-center">
        <span className="font-black text-indigo-700 dark:text-indigo-300">{fmt(req)} pl.</span>
      </span>
    );
  };

  const renderPlazasControl = (rowKey: string, plazasAsig: number, isManual: boolean) => (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => adjustManualPlazas(rowKey, -1)}
        className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-black cursor-pointer"
        aria-label="Disminuir paralelo"
      >
        -
      </button>
      <span
        className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums border ${plazasAsig > 0
          ? 'bg-rose-600 text-white border-rose-700'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
          }`}
      >
        {plazasAsig} {plazasAsig === 1 ? 'paralelo' : 'paralelos'}
      </span>
      <button
        type="button"
        onClick={() => adjustManualPlazas(rowKey, 1)}
        className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-black cursor-pointer"
        aria-label="Aumentar paralelo"
      >
        +
      </button>
      {isManual && (
        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400" title="Ajuste manual">
          M
        </span>
      )}
    </div>
  );

  const handleExportActaPdf = (targetDeptos?: DeptoConvGroup[]) => {
    const lista = targetDeptos ?? groupedByDepto;
    const payload: ActaDepartamentoInput[] = lista.map((depto) => {
      let totDeficitSie = 0;
      let totJub = 0;
      let totPrejub = 0;
      let totNoPert = 0;
      let totBth = 0;
      let totEgresados = 0;
      let brechaDocentes = 0;
      let totalRequerido2031 = 0;

      for (const item of Object.values(balanceMap)) {
        if (item.departamento !== depto.departamento) continue;
        totDeficitSie += item.deficitSie;
        totJub += item.jubEfectiva;
        totPrejub += item.prejubEfectiva;
        totNoPert += item.noPertAjustados;
        totBth += item.itemsBthAbsorbidos;
        totEgresados += item.egresados;
        if (item.brechaNeta > 0) {
          brechaDocentes += item.brechaNeta;
          totalRequerido2031 += item.plazasRequeridas;
        }
      }

      const esfmsPayload = depto.esfms.map((ef) => {
        const especialidades = ef.especialidades.map((esp) => {
          const rk = getRowKey(esp);
          const bal = balanceMap[`${esp.departamento}__${esp.especialidad}`];
          return {
            esfm: ef.esfm,
            especialidad: esp.especialidad,
            nivelLabel: NIVEL_META[esp.nivel].shortLabel,
            convocatoriasCount: esp.convocatoriasCount,
            esNuevaHabilitacion: esp.esNuevaHabilitacion,
            brechaNeta: bal?.brechaNeta ?? 0,
            plazasRequeridasDepto: bal?.plazasRequeridas ?? 0,
            plazasAsignadas: getPlazasAsignadas(rk),
          };
        });
        const totalPlazas = especialidades.reduce((acc, x) => acc + x.plazasAsignadas, 0);
        const esfmKey = `${depto.departamento}__${ef.esfm}`;
        return {
          esfm: ef.esfm,
          totalPlazas,
          techoInfo: TECHO_ESFM_MAP[esfmKey] ?? null,
          especialidades,
        };
      });

      const totalAsignado2027 = esfmsPayload.reduce((acc, x) => acc + x.totalPlazas, 0);
      const limite2027 = depto.departamento in limitesPorDepto ? limitesPorDepto[depto.departamento] : null;
      const faltantesSiguientes = Math.max(0, totalRequerido2031 - totalAsignado2027);

      const reqDeptoMap = REQ_POR_DEPTO_ESP[depto.departamento];
      const espsEnEsfmSet = new Set(
        depto.esfms.flatMap((ef) => ef.especialidades.map((sp) => sp.especialidad))
      );
      const totalExcel = reqDeptoMap
        ? Object.values(reqDeptoMap).reduce((a, b) => a + b, 0)
        : 0;
      const enEsfm = reqDeptoMap
        ? Array.from(espsEnEsfmSet).reduce((acc, espName) => acc + (reqDeptoMap[espName] ?? 0), 0)
        : 0;
      const fueraDeEsfm = reqDeptoMap
        ? Object.entries(reqDeptoMap)
          .filter(([espName, val]) => val > 0 && !espsEnEsfmSet.has(espName))
          .sort((a, b) => b[1] - a[1])
          .map(([especialidad, plazas]) => ({ especialidad, plazas }))
        : [];

      return {
        departamento: depto.departamento,
        totalesBalance: {
          totDeficitSie,
          totJub,
          totPrejub,
          totNoPert,
          totBth,
          totEgresados,
          arimaPorNivel: {
            inicial: getVariacionDemograficaPct(depto.departamento, cfg.anioCorte, 'hibrido', 'INICIAL'),
            primaria: getVariacionDemograficaPct(depto.departamento, cfg.anioCorte, 'hibrido', 'PRIMARIA'),
            secundaria: getVariacionDemograficaPct(depto.departamento, cfg.anioCorte, 'hibrido', 'SECUNDARIA'),
            promedio: getVariacionDemograficaPct(depto.departamento, cfg.anioCorte, 'hibrido', 'TODOS'),
          },
        },
        esfms: esfmsPayload,
        pendientesSinEsfm: sinEsfmPorDepto[depto.departamento] ?? [],
        resumenLimite: {
          brechaDocentes,
          totalRequerido2031,
          limite2027,
          faltantesSiguientes,
          techoDepto: TECHO_DEPTO_MAP[depto.departamento] ?? null,
        },
        reqDepto2027: reqDeptoMap
          ? {
            totalExcel,
            enEsfm,
            fueraDeEsfm,
            otros: REQ_OTROS_POR_DEPTO[depto.departamento] ?? [],
          }
          : undefined,
      };
    });

    void exportActaDepartamentoPdf({
      departamentos: payload,
      config: cfg,
      minEstudiantes,
    });
  };

  const toggleDepto = (depto: string) => {
    setExpandedDeptos((prev) => {
      const next = new Set(prev);
      if (next.has(depto)) next.delete(depto);
      else next.add(depto);
      return next;
    });
  };

  const toggleEsfm = (key: string) => {
    setExpandedEsfms((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedDeptos(new Set(groupedByDepto.map((d) => d.departamento)));
    const keys = new Set<string>();
    groupedByDepto.forEach((d) => d.esfms.forEach((e) => keys.add(`${d.departamento}__${e.esfm}`)));
    setExpandedEsfms(keys);
  };

  const expandSoloEsfms = () => {
    setExpandedDeptos(new Set(groupedByDepto.map((d) => d.departamento)));
    setExpandedEsfms(new Set());
  };

  const collapseAll = () => {
    setExpandedDeptos(new Set());
    setExpandedEsfms(new Set());
  };

  const handleExportCsv = () => {
    const rowsToExport = filteredRows;

    const header = [
      'Departamento',
      'ESFM_UA',
      'Nivel',
      'Especialidad',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
      'Convocatorias_Habilitadas',
      'Brecha_Neta_Depto',
      'Req_Depto_2027_Est',
      'Plazas_Requeridas_Depto',
      'Plazas_Asignadas_ESFM',
    ].join(';');

    const lines = rowsToExport.map((r) => {
      const rk = getRowKey(r);
      const bal = balanceMap[`${r.departamento}__${r.especialidad}`];
      const reqEst = getReqDeptoEst(r.departamento, r.especialidad);
      return [
        `"${r.departamento}"`,
        `"${r.esfm}"`,
        `"${NIVEL_META[r.nivel].shortLabel}"`,
        `"${r.especialidad}"`,
        r.porGestion[2022] >= minEstudiantes ? 'Sí' : 'No',
        r.porGestion[2023] >= minEstudiantes ? 'Sí' : 'No',
        r.porGestion[2024] >= minEstudiantes ? 'Sí' : 'No',
        r.porGestion[2025] >= minEstudiantes ? 'Sí' : 'No',
        r.porGestion[2026] >= minEstudiantes ? 'Sí' : 'No',
        r.convocatoriasCount,
        bal?.brechaNeta ?? 0,
        reqEst ?? '',
        bal?.plazasRequeridas ?? 0,
        getPlazasAsignadas(rk),
      ].join(';');
    });

    const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `convocatorias_esfm_2022_2026_min${minEstudiantes}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-80 gap-3 text-slate-500">
        <div className="w-8 h-8 border-3 border-[#0f2942] border-t-[#c9a751] rounded-full animate-spin" />
        <span className="text-sm font-semibold">Analizando convocatorias ESFM 2022–2026...</span>
      </div>
    );
  }

  if (error || !dataset) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-sm">
        Error al cargar datos de convocatorias: {error}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Cabecera Institucional */}
      <div className="bg-[#0f2942] bg-linear-to-r from-[#0f2942] via-[#173b5e] to-[#0f2942] rounded-3xl p-6 text-white shadow-xl border border-[#c9a751]/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#c9a751]/20 border border-[#c9a751]/40 text-[#f3dfb0] text-[11px] font-black uppercase tracking-wider">
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Frecuencia de Apertura · Gestiones 2022–2026</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Convocatorias Habilitadas por ESFM y Especialidad (2022–2026)
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-3xl leading-relaxed">
              Contabiliza cuántas veces se habilitó cada especialidad por gestión (1° Año ≥ {minEstudiantes} est.), ordenado de mayor a menor frecuencia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={() => setShowReqModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-400/50 font-black text-xs shadow-md transition-all cursor-pointer"
              title="Ver tabla de Requerimiento Departamental Solicitado (Excel 2027)"
            >
              <Table2 className="w-4 h-4 text-indigo-100" />
              <span>REQUERIMIENTO DEPARTAMENTO SOLICITADO</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportActaPdf()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0f2942] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white border border-slate-200 dark:border-slate-600 font-black text-xs shadow-md transition-all cursor-pointer"
              title="Generar Acta Oficial por Departamento en PDF"
            >
              <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Acta por Depto (PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#c9a751] hover:bg-[#d8b761] text-[#0f172a] font-black text-xs shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV ({fmt(filteredRows.length)})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Banner de Configuración Guardada de Balance Predictivo */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 border border-[#e5d4a4] dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#faf5e8] dark:bg-amber-950/50 text-[#937527] dark:text-[#c9a751] font-black border border-[#e5d4a4] dark:border-[#c9a751]/40">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Configuración Balance Predictivo Guardada</span>
          </span>
          <span className="text-slate-600 dark:text-slate-300 font-semibold">
            Jub: <strong>{cfg.tasaJubilacion}%</strong> · Prejub: <strong>{cfg.tasaPrejubilacion}%</strong> · No Pert:{' '}
            <strong>{cfg.tasaReemplazoNoPert}%</strong> · BTH: <strong>{cfg.pctAbsorcionBth}%</strong> · Tit:{' '}
            <strong>{cfg.factorTit}%</strong> ({cfg.tipoAsignacionEgresados === 'local' ? 'Sede Física' : 'Radicación'}) ·
            Corte: <strong>{cfg.anioCorte}</strong> · Cupo: <strong>{cfg.cupoPorPlaza} plazas/paralelo</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setManualPlazas({ ...plazasAutoMap })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-sky-50 dark:bg-sky-950/50 text-[#0f2942] dark:text-sky-200 border border-sky-300 dark:border-sky-800 hover:bg-sky-100 cursor-pointer"
            title="Opcional: rellenar manualmente con el reparto sugerido de Hamilton"
          >
            <Scale className="w-3.5 h-3.5 text-sky-600" />
            <span>Auto-llenar Hamilton</span>
          </button>
          {Object.keys(manualPlazas).length > 0 && (
            <button
              type="button"
              onClick={() => setManualPlazas({})}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar a 0</span>
            </button>
          )}
          {onOpenBalance && (
            <button
              type="button"
              onClick={onOpenBalance}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black bg-[#0f2942] hover:bg-[#173b5e] text-white cursor-pointer transition-colors"
            >
              <Scale className="w-3.5 h-3.5 text-[#c9a751]" />
              <span>Ajustar en Balance Predictivo</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px] font-black uppercase">
            <span>Convocatorias Habilitadas</span>
            <CalendarCheck className="w-4 h-4 text-[#0f2942] dark:text-[#c9a751]" />
          </div>
          <p className="text-2xl font-black text-[#0f2942] dark:text-white mt-1 tabular-nums">
            {fmt(kpis.totalConvocatorias)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            En {fmt(kpis.esfmsCount)} ESFM/UA · {fmt(kpis.especialidadesCount)} especialidades
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-rose-200 dark:border-rose-900/60 shadow-xs">
          <div className="flex items-center justify-between text-rose-700 dark:text-rose-400 text-[11px] font-black uppercase">
            <span>Paralelos a Habilitar (Balance)</span>
            <Scale className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
            {fmt(kpis.totalPlazasAsignadas)}{' '}
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              / {fmt(kpis.totalPlazasRequeridas)} req.
            </span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {fmt(kpis.totalPlazasAsignadas * cfg.cupoPorPlaza)} plazas · Hamilton a {cfg.cupoPorPlaza} pl./paralelo
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-emerald-200 dark:border-emerald-900/60 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 text-[11px] font-black uppercase">
            <span>Apertura Continua (5/5)</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {fmt(kpis.continuas5)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Abiertas todos los años (2022 a 2026)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-amber-200 dark:border-amber-900/60 shadow-xs">
          <div className="flex items-center justify-between text-amber-800 dark:text-amber-400 text-[11px] font-black uppercase">
            <span>Registros &lt; {minEstudiantes} Excluidos</span>
            <Filter className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
            {fmt(baseRows.totalExcluidosGlobal)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {minEstudiantes > 1
              ? `Casos de 1–${minEstudiantes - 1} est. en 1° Año no contados`
              : 'Sin exclusiones por umbral mínimo'}
          </p>
        </div>
      </div>

      {/* Panel de Filtros */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ESFM o especialidad..."
                className="w-56 sm:w-64 pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#c9a751]/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Departamento */}
            <select
              value={selectedDepto}
              onChange={(e) => {
                setSelectedDepto(e.target.value);
                setSelectedEsfm('TODAS');
              }}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="TODOS">Todos los Departamentos</option>
              {dataset.departamentos.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            {/* ESFM */}
            <select
              value={selectedEsfm}
              onChange={(e) => {
                setSelectedEsfm(e.target.value);
                setSelectedEspecialidad('TODAS');
              }}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer max-w-[240px]"
            >
              <option value="TODAS">Todas las ESFM / UA ({esfmsDisponibles.length})</option>
              {esfmsDisponibles.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>

            {/* Especialidad */}
            <select
              value={selectedEspecialidad}
              onChange={(e) => setSelectedEspecialidad(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer max-w-[260px]"
            >
              <option value="TODAS">Todas las Especialidades ({especialidadesDisponibles.length})</option>
              {especialidadesDisponibles.map((esp) => (
                <option key={esp} value={esp}>
                  {esp}
                </option>
              ))}
            </select>

            {/* Mínimo de estudiantes */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs">
              <span className="font-bold text-amber-900 dark:text-amber-300">Mín. convocatoria:</span>
              <input
                type="number"
                min={1}
                max={40}
                value={minEstudiantes}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) setMinEstudiantes(Math.min(40, Math.max(1, v)));
                }}
                className="w-12 text-center font-black text-amber-900 dark:text-amber-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-md py-0.5 text-xs"
              />
              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-400">est.</span>
            </div>
          </div>

          {/* Toggle Vista */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMostrarAnios((prev) => !prev)}
              className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${mostrarAnios
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              title="Mostrar u ocultar las columnas individuales 2022–2026"
            >
              {mostrarAnios ? 'Ocultar años 2022–2026' : 'Mostrar años 2022–2026'}
            </button>
            {viewMode === 'jerarquia' && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={collapseAll}
                  className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                  title="Ocultar todas las ESFM y especialidades (ver solo departamentos)"
                >
                  Solo Deptos
                </button>
                <button
                  type="button"
                  onClick={expandSoloEsfms}
                  className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-[#0f2942] dark:text-sky-200 border border-sky-200 dark:border-sky-800 cursor-pointer"
                  title="Mostrar ESFMs y ocultar todas las especialidades"
                >
                  Ver hasta ESFM
                </button>
                <button
                  type="button"
                  onClick={expandAll}
                  className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                  title="Expandir departamentos, ESFMs y especialidades"
                >
                  Expandir todo
                </button>
              </div>
            )}

            <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('jerarquia')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'jerarquia'
                  ? 'bg-[#0f2942] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Por ESFM</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ranking')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'ranking'
                  ? 'bg-[#0f2942] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Ranking General</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('resumen_depto')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'resumen_depto'
                  ? 'bg-[#0f2942] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Paralelos y Plazas por Depto</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filtros por Nivel y por Frecuencia de Convocatoria */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-slate-500 uppercase mr-1">Nivel:</span>
            <button
              type="button"
              onClick={() => setSelectedNivel('TODOS')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${selectedNivel === 'TODOS'
                ? 'bg-[#0f2942] text-white border-[#0f2942]'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
            >
              Todos
            </button>
            {NIVEL_ORDER.map((nv) => (
              <button
                key={nv}
                type="button"
                onClick={() => setSelectedNivel(nv)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${selectedNivel === nv
                  ? NIVEL_META[nv].pillActive
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
              >
                {NIVEL_META[nv].shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-slate-500 uppercase mr-1">Convocatorias:</span>
            {(['TODAS', 5, 4, 3, 2, 1] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setFilterConvCount(cnt)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-all cursor-pointer ${filterConvCount === cnt
                  ? 'bg-[#c9a751] text-[#0f172a] border-[#c9a751]'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
              >
                {cnt === 'TODAS' ? 'Todas' : `${cnt} ${cnt === 1 ? 'vez' : 'veces'}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contenido Principal */}
      {(viewMode === 'resumen_depto'
        ? resumenDeptoNivel.rows.length === 0
        : filteredRows.length === 0) ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800 text-slate-500">
          No se encontraron convocatorias con los filtros actuales.
        </div>
      ) : viewMode === 'resumen_depto' ? (
        /* Vista Consolidada: Paralelos y Plazas (Estudiantes) por Departamento y Nivel (incl. Sin ESFM) */
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0f2942] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#c9a751]" />
                <h2 className="text-sm font-black tracking-tight">
                  Consolidado de Paralelos y Plazas (Estudiantes) por Departamento y Nivel
                </h2>
              </div>
              <span className="text-[11px] text-[#f3dfb0] font-bold">
                1 paralelo = {cfg.cupoPorPlaza} plazas/estudiantes ({cfg.tipoAsignacionEgresados === 'local' ? 'Sede Física' : 'Radicación Real'})
              </span>
            </div>
            <div className="px-5 py-2.5 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Lectura:</strong> Incluye tanto los paralelos asignados en ESFM/UA como los requerimientos <strong>Sin ESFM en el departamento</strong>.
              </span>
              <span className="font-black">
                Asignado ESFM: {fmt(resumenDeptoNivel.totales.totalAsignado)} par. ({fmt(resumenDeptoNivel.totales.totalAsignado * cfg.cupoPorPlaza)} pl.) + Sin ESFM: {fmt(resumenDeptoNivel.totales.totalSinEsfm)} par. ({fmt(resumenDeptoNivel.totales.totalSinEsfm * cfg.cupoPorPlaza)} pl.) = Total: {fmt(resumenDeptoNivel.totales.total)} par. ({fmt(resumenDeptoNivel.totales.total * cfg.cupoPorPlaza)} pl.)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4 text-left font-black">Departamento</th>
                    {NIVEL_ORDER.map((nv) => (
                      <th key={nv} className="py-3 px-3 text-center font-black">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border ${NIVEL_META[nv].badge}`}>
                          <span className={`w-2 h-2 rounded-full ${NIVEL_META[nv].dot}`} />
                          {NIVEL_META[nv].shortLabel}
                        </span>
                      </th>
                    ))}
                    <th className="py-3 px-3 text-center font-black bg-[#0f2942] text-white">
                      Asignado ESFM
                    </th>
                    <th className="py-3 px-3 text-center font-black bg-amber-100 text-amber-950 border-x border-amber-300 dark:bg-amber-900 dark:text-amber-100 dark:border-amber-700">
                      Sin ESFM (No Asig.)
                    </th>
                    <th className="py-3 px-4 text-center font-black bg-emerald-100 text-emerald-950 border-r border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800">
                      Total Déficit ({cfg.cupoPorPlaza}/par.)
                    </th>
                    <th className="py-3 px-4 text-center font-black bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-amber-300">
                      Capacidad Disponible (Techo Libre)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {resumenDeptoNivel.rows.map((row) => {
                    const techoInfo = TECHO_DEPTO_MAP[row.departamento];
                    const diffTecho = techoInfo ? techoInfo.libre - row.totalAsignado : null;
                    return (
                      <tr
                        key={row.departamento}
                        className="bg-white even:bg-slate-50/70 dark:bg-slate-900 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3 px-4 font-black text-[#0f2942] dark:text-white">
                          {row.departamento}
                        </td>
                        {NIVEL_ORDER.map((nv) => {
                          const val = row.niveles[nv];
                          const sin = row.sinEsfmNiveles[nv];
                          const totCell = val + sin;
                          return (
                            <td key={nv} className="py-2.5 px-3 text-center tabular-nums">
                              <div
                                className={`font-black text-xs ${totCell > 0
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-300 dark:text-slate-600'
                                  }`}
                              >
                                {fmt(val)} <span className="text-[10px] font-semibold">par.</span>
                              </div>
                              {val > 0 && (
                                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                  {fmt(val * cfg.cupoPorPlaza)} pl.
                                </div>
                              )}
                              {sin > 0 && (
                                <div className="mt-0.5 inline-block px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[9px] font-black">
                                  +{fmt(sin)} sin ESFM ({fmt(sin * cfg.cupoPorPlaza)} pl.)
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-center tabular-nums bg-sky-50 dark:bg-slate-800/60 border-l border-sky-200 dark:border-slate-700">
                          <div className="font-black text-[#0f2942] dark:text-sky-200">{fmt(row.totalAsignado)} par.</div>
                          <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                            {fmt(row.totalAsignado * cfg.cupoPorPlaza)} pl.
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center tabular-nums bg-amber-50 dark:bg-amber-950/20 border-x border-amber-200 dark:border-amber-900/40">
                          {row.totalSinEsfm > 0 ? (
                            <>
                              <div className="font-black text-amber-900 dark:text-amber-300">{fmt(row.totalSinEsfm)} par.</div>
                              <div className="text-[10px] font-bold text-amber-800 dark:text-amber-400">
                                {fmt(row.totalSinEsfm * cfg.cupoPorPlaza)} pl.
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 font-bold">0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center tabular-nums bg-emerald-50 dark:bg-emerald-950/20 border-r border-emerald-200 dark:border-emerald-900/40">
                          <div className="font-black text-rose-700 dark:text-rose-400 text-sm">{fmt(row.total)} par.</div>
                          <div className="text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                            {fmt(row.total * cfg.cupoPorPlaza)} pl.
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-center tabular-nums bg-slate-50 dark:bg-slate-900">
                          {techoInfo ? (
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className="font-black text-[#0f2942] dark:text-amber-300 text-xs">
                                {fmt(techoInfo.libre)} par. libres
                              </span>
                              <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                Techo: {fmt(techoInfo.techo)} · Ocup.: {fmt(techoInfo.cubierta)}
                              </span>
                              {diffTecho !== null && (
                                <span className={`mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-black border ${diffTecho >= 0
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                  : 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                                  }`}>
                                  {diffTecho >= 0
                                    ? `✓ Dentro (quedan ${fmt(diffTecho)} par.)`
                                    : `⚠ Excede +${fmt(Math.abs(diffTecho))} par.`}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-[#0f2942] text-white font-black text-xs">
                  <tr>
                    <td className="py-3.5 px-4 uppercase tracking-wider">Total Nacional</td>
                    {NIVEL_ORDER.map((nv) => {
                      const totAsig = resumenDeptoNivel.totales.asignado[nv];
                      const totSin = resumenDeptoNivel.totales.sinEsfm[nv];
                      const totAll = resumenDeptoNivel.totales.totalNiveles[nv];
                      return (
                        <td key={nv} className="py-3 px-3 text-center tabular-nums">
                          <div className="text-white">{fmt(totAsig)} par.</div>
                          <div className="text-[10px] font-semibold text-slate-200">
                            {fmt(totAsig * cfg.cupoPorPlaza)} pl.
                          </div>
                          {totSin > 0 && (
                            <div className="text-[9px] font-black text-amber-300 mt-0.5">
                              +{fmt(totSin)} sin ESFM (Tot: {fmt(totAll)})
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-3 text-center tabular-nums bg-[#091b2d] text-white">
                      <div>{fmt(resumenDeptoNivel.totales.totalAsignado)} par.</div>
                      <div className="text-[10px] font-semibold text-sky-200">
                        {fmt(resumenDeptoNivel.totales.totalAsignado * cfg.cupoPorPlaza)} pl.
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center tabular-nums bg-amber-900 text-amber-100">
                      <div>{fmt(resumenDeptoNivel.totales.totalSinEsfm)} par.</div>
                      <div className="text-[10px] font-semibold text-amber-200">
                        {fmt(resumenDeptoNivel.totales.totalSinEsfm * cfg.cupoPorPlaza)} pl.
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center tabular-nums text-base bg-emerald-950 text-emerald-300">
                      <div>{fmt(resumenDeptoNivel.totales.total)} par.</div>
                      <div className="text-[11px] font-bold text-emerald-200">
                        {fmt(resumenDeptoNivel.totales.total * cfg.cupoPorPlaza)} pl.
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center tabular-nums bg-[#091b2d] text-white">
                      <div className="text-sm font-black text-amber-300">
                        {fmt(techoPresupuestarioData.total_libre_nacional)} libres
                      </div>
                      <div className="text-[10px] font-semibold text-slate-200">
                        {fmt(techoPresupuestarioData.total_techo_nacional)} − {fmt(techoPresupuestarioData.total_cubierta_registrada)} cub.
                      </div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {resumenDeptoNivel.sinEsfmLista.length > 0 && (
            <div className="bg-amber-50/80 dark:bg-amber-950/20 rounded-2xl border border-amber-300 dark:border-amber-800/60 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-black text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>
                    Detalle de Paralelos y Plazas sin ESFM habilitada en el Departamento ({fmt(resumenDeptoNivel.totales.totalSinEsfm)} par. / {fmt(resumenDeptoNivel.totales.totalSinEsfm * cfg.cupoPorPlaza)} pl.)
                  </span>
                </div>
                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  Puedes asignarlos en la vista &quot;Por ESFM&quot; con Cajas Movibles
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {resumenDeptoNivel.sinEsfmLista.map((item) => (
                  <div
                    key={`${item.departamento}__${item.especialidad}`}
                    className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-amber-200 dark:border-amber-800/50 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#0f2942] dark:text-white truncate">{item.departamento}</div>
                      <div className="text-slate-600 dark:text-slate-300 font-semibold truncate" title={item.especialidad}>
                        {item.especialidad}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-amber-700 dark:text-amber-300">{fmt(item.plazasRequeridas)} par.</div>
                      <div className="text-[10px] text-slate-500">{fmt(item.plazasRequeridas * cfg.cupoPorPlaza)} pl.</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : viewMode === 'ranking' ? (
        /* Vista Tabla Plana Ranking Descendente */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#0f2942] text-white uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3 text-left">#</th>
                  <th className="py-3 px-3 text-left">Departamento</th>
                  <th className="py-3 px-3 text-left">ESFM / UA</th>
                  <th className="py-3 px-3 text-left">Nivel</th>
                  <th className="py-3 px-3 text-left">Especialidad</th>
                  {mostrarAnios &&
                    GESTIONES.map((g) => (
                      <th key={g} className="py-3 px-2 text-center">
                        {g}
                      </th>
                    ))}
                  <th className="py-3 px-3 text-center bg-[#091b2d] text-[#f3dfb0]">Convocatorias</th>
                  <th className="py-3 px-3 text-center">Brecha Depto</th>
                  <th className="py-3 px-3 text-center bg-indigo-950 text-indigo-200">Req. Depto (2027)</th>
                  <th className="py-3 px-3 text-center bg-[#091b2d] text-amber-300">Paralelos a Habilitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map((r, idx) => {
                  const rowKey = getRowKey(r);
                  const bal = balanceMap[`${r.departamento}__${r.especialidad}`];
                  const brecha = bal?.brechaNeta ?? 0;
                  const plazasReq = bal?.plazasRequeridas ?? 0;
                  const plazasAsig = getPlazasAsignadas(rowKey);
                  const isManual = rowKey in manualPlazas;
                  return (
                    <tr
                      key={rowKey}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300">{r.departamento}</td>
                      <td className="py-2.5 px-3 font-bold text-[#0f2942] dark:text-sky-300">{r.esfm}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${NIVEL_META[r.nivel].badge}`}>
                          {NIVEL_META[r.nivel].shortLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{r.especialidad}</td>
                      {mostrarAnios &&
                        GESTIONES.map((g) => {
                          const valida = r.porGestion[g] >= minEstudiantes;
                          return (
                            <td key={g} className="py-2.5 px-2 text-center">
                              {valida ? (
                                <span
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                                  title={`Convocatoria habilitada en ${g}`}
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                </span>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-700 font-bold">—</span>
                              )}
                            </td>
                          );
                        })}
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black border ${CONVOCATORIA_BADGE[r.convocatoriasCount] ?? CONVOCATORIA_BADGE[1]
                            }`}
                        >
                          {r.convocatoriasCount} {r.convocatoriasCount === 1 ? 'vez' : 'veces'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {brecha > 0 ? (
                          <span className="inline-flex flex-col items-center">
                            <span className="font-black text-rose-700 dark:text-rose-400">+{fmt(brecha)}</span>
                            <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                              {plazasReq} {plazasReq === 1 ? 'paralelo' : 'paralelos'} depto
                            </span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">
                            Cubierta ({fmt(brecha)})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {renderReqDeptoCell(r.departamento, r.especialidad, brecha)}
                      </td>
                      <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        {renderPlazasControl(rowKey, plazasAsig, isManual)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Vista Jerárquica: Tabla Resumen Departamental + Límite 2027 -> ESFM -> Especialidades */
        <div className="space-y-4">
          {/* Cuadro Ejecutivo de Límite de Paralelos por Departamento */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#0f2942] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#c9a751]" />
                <h2 className="text-xs sm:text-sm font-black tracking-tight">
                  Control Departamental — Límite de Paralelos a Abrir 2027 y Saldo 2028–{cfg.anioCorte}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {Object.keys(limitesPorDepto).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLimitesPorDepto({})}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0f172a] font-black text-[11px] cursor-pointer transition-colors"
                  >
                    Quitar límites ({Object.keys(limitesPorDepto).length})
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-black">Departamento</th>
                    <th className="py-2.5 px-3 text-center font-black">Brecha Depto (2031)</th>
                    <th className="py-2.5 px-3 text-center font-black">Techo Depto (Libre)</th>
                    <th className="py-2.5 px-3 text-center font-black bg-sky-100 text-[#0f2942] dark:bg-slate-700 dark:text-white">
                      Límite Abrir 2027 (Par.)
                    </th>
                    <th className="py-2.5 px-3 text-center font-black">Asignado ESFM</th>
                    <th className="py-2.5 px-3 text-center font-black bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
                      Faltante 2028–{cfg.anioCorte}
                    </th>
                    <th className="py-2.5 px-3 text-center font-black">Acta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {groupedByDepto.map((depto) => {
                    let brechaDoc = 0;
                    let reqPar2031 = 0;
                    for (const item of Object.values(balanceMap)) {
                      if (item.departamento === depto.departamento && item.brechaNeta > 0) {
                        brechaDoc += item.brechaNeta;
                        reqPar2031 += item.plazasRequeridas;
                      }
                    }
                    const asignadoDepto = depto.esfms.reduce(
                      (acc, ef) => acc + ef.especialidades.reduce((a2, esp) => a2 + getPlazasAsignadas(getRowKey(esp)), 0),
                      0
                    );
                    const techoInfo = TECHO_DEPTO_MAP[depto.departamento];
                    const hasLim = depto.departamento in limitesPorDepto;
                    const limVal = hasLim ? limitesPorDepto[depto.departamento] : '';
                    const faltanteSig = Math.max(0, reqPar2031 - asignadoDepto);
                    const excedeLimite = hasLim && asignadoDepto > limitesPorDepto[depto.departamento];

                    return (
                      <tr key={depto.departamento} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2 px-3 font-black text-[#0f2942] dark:text-white">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedDeptos((prev) => new Set(prev).add(depto.departamento));
                            }}
                            className="hover:underline text-left cursor-pointer"
                            title="Expandir departamento abajo"
                          >
                            {depto.departamento}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-center tabular-nums">
                          <span className="font-black text-slate-900 dark:text-slate-100">{fmt(reqPar2031)} par.</span>
                          <span className="block text-[10px] text-slate-600 dark:text-slate-400">
                            +{fmt(brechaDoc)} doc. · {fmt(reqPar2031 * cfg.cupoPorPlaza)} pl.
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center tabular-nums">
                          {techoInfo ? (
                            <>
                              <span className="font-black text-emerald-800 dark:text-emerald-300">{fmt(techoInfo.libre)} libres</span>
                              <span className="block text-[10px] text-slate-600 dark:text-slate-400">
                                {fmt(techoInfo.techo)} − {fmt(techoInfo.cubierta)} ocup.
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-3 text-center bg-sky-50/70 dark:bg-slate-800/40">
                          <input
                            type="number"
                            min={0}
                            max={reqPar2031 || 200}
                            placeholder={String(reqPar2031)}
                            value={limVal}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              setLimitesPorDepto((prev) => {
                                const next = { ...prev };
                                if (raw === '') {
                                  delete next[depto.departamento];
                                } else {
                                  const num = Number(raw);
                                  if (Number.isFinite(num) && num >= 0) {
                                    next[depto.departamento] = Math.round(num);
                                  }
                                }
                                return next;
                              });
                            }}
                            className="w-20 text-center font-black text-[#0f2942] dark:text-sky-200 bg-white dark:bg-slate-800 border-2 border-sky-400 dark:border-sky-700 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f2942]"
                            aria-label={`Límite de paralelos para ${depto.departamento}`}
                          />
                        </td>
                        <td className="py-2 px-3 text-center tabular-nums">
                          <span className={`font-black ${excedeLimite ? 'text-rose-700 dark:text-rose-400' : 'text-[#0f2942] dark:text-white'}`}>
                            {fmt(asignadoDepto)} par.
                          </span>
                          <span className="block text-[10px] text-slate-600 dark:text-slate-400">
                            {fmt(asignadoDepto * cfg.cupoPorPlaza)} pl.
                          </span>
                          {hasLim && (
                            <span className={`mt-0.5 inline-block px-1.5 py-0.5 rounded text-[9px] font-black ${excedeLimite
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              }`}>
                              {excedeLimite
                                ? `Excede +${fmt(asignadoDepto - limitesPorDepto[depto.departamento])}`
                                : `Dentro (${fmt(asignadoDepto)}/${fmt(limitesPorDepto[depto.departamento])})`}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center tabular-nums bg-amber-50/60 dark:bg-amber-950/20">
                          <span className="font-black text-amber-900 dark:text-amber-300">{fmt(faltanteSig)} par.</span>
                          <span className="block text-[10px] text-amber-800 dark:text-amber-400">
                            {fmt(faltanteSig * cfg.cupoPorPlaza)} pl.
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleExportActaPdf([depto])}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0f2942] dark:text-white font-black text-[11px] cursor-pointer border border-slate-300 dark:border-slate-600"
                            title={`Descargar Acta PDF de ${depto.departamento}`}
                          >
                            <FileText className="w-3 h-3 text-rose-600" />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {groupedByDepto.map((depto) => {
            const isDeptoOpen = expandedDeptos.has(depto.departamento);
            let brechaDocDepto = 0;
            let reqPar2031Depto = 0;
            for (const item of Object.values(balanceMap)) {
              if (item.departamento === depto.departamento && item.brechaNeta > 0) {
                brechaDocDepto += item.brechaNeta;
                reqPar2031Depto += item.plazasRequeridas;
              }
            }
            const deptoPlazasAsig = depto.esfms.reduce(
              (acc, ef) => acc + ef.especialidades.reduce((a2, esp) => a2 + getPlazasAsignadas(getRowKey(esp)), 0),
              0
            );
            const missingInDepto = sinEsfmPorDepto[depto.departamento] ?? [];
            const reqDeptoMap = REQ_POR_DEPTO_ESP[depto.departamento];
            const totalReqDeptoEst = reqDeptoMap
              ? Object.values(reqDeptoMap).reduce((a, b) => a + b, 0)
              : null;
            const espsEnEsfmSet = new Set(
              depto.esfms.flatMap((ef) => ef.especialidades.map((sp) => sp.especialidad))
            );
            const reqEnEsfms = reqDeptoMap
              ? Array.from(espsEnEsfmSet).reduce((acc, espName) => acc + (reqDeptoMap[espName] ?? 0), 0)
              : null;
            const reqFueraDeEsfm = reqDeptoMap
              ? Object.entries(reqDeptoMap)
                .filter(([espName, val]) => val > 0 && !espsEnEsfmSet.has(espName))
                .sort((a, b) => b[1] - a[1])
              : [];
            return (
              <div
                key={depto.departamento}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
              >
                <div className="w-full px-5 py-3.5 bg-[#0f2942] text-white flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleDepto(depto.departamento)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    {isDeptoOpen ? <ChevronDown className="w-5 h-5 text-[#c9a751] shrink-0" /> : <ChevronRight className="w-5 h-5 text-[#c9a751] shrink-0" />}
                    <MapPin className="w-5 h-5 text-[#c9a751] shrink-0" />
                    <span className="font-black text-base sm:text-lg tracking-wide truncate">{depto.departamento}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold shrink-0">
                      {depto.esfms.length} ESFM/UA · {depto.totalEspecialidades} esp.
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-300/40 text-rose-100 text-xs font-black shrink-0"
                      title={`Brecha neta departamental al ${cfg.anioCorte}: +${fmt(brechaDocDepto)} docentes (${fmt(reqPar2031Depto)} paralelos / ${fmt(reqPar2031Depto * cfg.cupoPorPlaza)} plazas)`}
                    >
                      Brecha Depto: {brechaDocDepto > 0 ? `+${fmt(brechaDocDepto)}` : '0'} doc. ({fmt(reqPar2031Depto)} par.)
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExportActaPdf([depto])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 text-[#0f2942] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white border border-slate-200 dark:border-slate-600 font-black text-xs cursor-pointer transition-colors shadow-2xs"
                      title={`Imprimir Acta PDF de ${depto.departamento}`}
                    >
                      <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span>Acta PDF</span>
                    </button>
                    {reqEnEsfms !== null && (
                      <span
                        className="px-3 py-1 rounded-full bg-indigo-600 text-white font-black text-xs"
                        title={
                          reqFueraDeEsfm.length > 0
                            ? `En ESFM mostradas: ${fmt(reqEnEsfms)} pl. · Fuera de ESFM: ${reqFueraDeEsfm.map(([n, v]) => `${n} (${v})`).join(', ')}`
                            : 'Total solicitud departamental 2027 en Excel'
                        }
                      >
                        {reqFueraDeEsfm.length > 0
                          ? `Req. ESFM: ${fmt(reqEnEsfms)} pl. · Sin ESFM: ${fmt((totalReqDeptoEst ?? reqEnEsfms) - reqEnEsfms)} pl.`
                          : `Req. 2027: ${fmt(reqEnEsfms)} pl.`}
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-full bg-rose-600 text-white font-black text-xs">
                      {fmt(deptoPlazasAsig)} {deptoPlazasAsig === 1 ? 'paralelo' : 'paralelos'} ({fmt(deptoPlazasAsig * cfg.cupoPorPlaza)} plazas)
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#c9a751] text-[#0f172a] font-black text-xs">
                      {fmt(depto.totalConvocatorias)} convocatorias
                    </span>
                  </div>
                </div>

                {isDeptoOpen && (
                  <div className="p-3 space-y-3 bg-slate-50 dark:bg-slate-950/40">
                    {depto.esfms.map((esfmNode) => {
                      const esfmKey = `${depto.departamento}__${esfmNode.esfm}`;
                      const isEsfmOpen = expandedEsfms.has(esfmKey);
                      const esfmPlazasAsig = esfmNode.especialidades.reduce(
                        (acc, esp) => acc + getPlazasAsignadas(getRowKey(esp)),
                        0
                      );
                      const canDropHere = draggingMissing?.departamento === depto.departamento;
                      const isDragOver = dragOverEsfmKey === esfmKey && canDropHere;
                      const techoEsfm = TECHO_ESFM_MAP[esfmKey];
                      const techoExcedido = techoEsfm ? esfmPlazasAsig > techoEsfm.libre : false;
                      return (
                        <div
                          key={esfmKey}
                          onDragOver={(e) => {
                            if (canDropHere) {
                              e.preventDefault();
                              if (dragOverEsfmKey !== esfmKey) setDragOverEsfmKey(esfmKey);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverEsfmKey === esfmKey) setDragOverEsfmKey(null);
                          }}
                          onDrop={(e) => {
                            if (!canDropHere || !draggingMissing) return;
                            e.preventDefault();
                            asignarNuevaHabilitacion(
                              draggingMissing.departamento,
                              draggingMissing.especialidad,
                              esfmNode.esfm
                            );
                            setDraggingMissing(null);
                            setDragOverEsfmKey(null);
                          }}
                          className={`bg-white dark:bg-slate-900 rounded-xl border overflow-hidden shadow-2xs transition-all ${isDragOver
                            ? 'border-2 border-dashed border-[#c9a751] ring-2 ring-[#c9a751]/40 bg-[#faf5e8]/40 dark:bg-amber-950/20'
                            : canDropHere
                              ? 'border-dashed border-amber-400 dark:border-amber-700'
                              : 'border-slate-200 dark:border-slate-800'
                            }`}
                        >
                          <div className="w-full px-5 py-3 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleEsfm(esfmKey)}
                              className="flex items-center gap-2.5 cursor-pointer text-left flex-1 min-w-0"
                            >
                              {isEsfmOpen ? (
                                <ChevronDown className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" />
                              ) : (
                                <ChevronRight className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" />
                              )}
                              <Building2 className="w-5 h-5 text-[#0f2942] dark:text-[#c9a751] shrink-0" />
                              <span className="font-black text-sm sm:text-base text-[#0f2942] dark:text-white truncate">
                                {esfmNode.esfm}
                              </span>
                              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
                                ({esfmNode.especialidades.length} esp.)
                              </span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
                              {techoEsfm && (
                                <span
                                  className={`px-3 py-1 rounded-lg font-black border ${techoExcedido
                                    ? 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
                                    : 'bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                                    }`}
                                  title={`Techo presupuestario: ${techoEsfm.techo} · Cubierta actual: ${techoEsfm.cubierta} · Disponible libre: ${techoEsfm.libre}`}
                                >
                                  Techo: {fmt(techoEsfm.techo)} · Ocup.: {fmt(techoEsfm.cubierta)} · Libre: {fmt(techoEsfm.libre)}
                                </span>
                              )}
                              <span className="px-3 py-1 rounded-lg bg-rose-600 text-white font-black">
                                {fmt(esfmPlazasAsig)} {esfmPlazasAsig === 1 ? 'paralelo' : 'paralelos'} ({fmt(esfmPlazasAsig * cfg.cupoPorPlaza)} pl.)
                              </span>
                              <span className="px-3 py-1 rounded-lg bg-[#0f2942] text-white dark:text-[#f3dfb0] font-black">
                                {fmt(esfmNode.totalConvocatorias)} conv.
                              </span>
                            </div>
                          </div>

                          {isEsfmOpen && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-800/40 text-[10px] uppercase text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                                    <th className="py-2 px-3 text-left">Especialidad</th>
                                    <th className="py-2 px-2 text-left">Nivel</th>
                                    {mostrarAnios &&
                                      GESTIONES.map((g) => (
                                        <th key={g} className="py-2 px-2 text-center">
                                          {g}
                                        </th>
                                      ))}
                                    <th className="py-2 px-3 text-center">Convocatorias</th>
                                    <th className="py-2 px-3 text-center">Brecha Depto</th>
                                    <th className="py-2 px-3 text-center text-indigo-700 dark:text-indigo-300">Req. Depto (2027)</th>
                                    <th className="py-2 px-3 text-center">Paralelos ESFM</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {esfmNode.especialidades.map((esp) => {
                                    const rowKey = getRowKey(esp);
                                    const bal = balanceMap[`${esp.departamento}__${esp.especialidad}`];
                                    const brecha = bal?.brechaNeta ?? 0;
                                    const plazasReq = bal?.plazasRequeridas ?? 0;
                                    const plazasAsig = getPlazasAsignadas(rowKey);
                                    const isManual = rowKey in manualPlazas;
                                    return (
                                      <tr
                                        key={esp.especialidad}
                                        draggable={Boolean(esp.esNuevaHabilitacion)}
                                        onDragStart={() => {
                                          if (esp.esNuevaHabilitacion) {
                                            setDraggingMissing({
                                              departamento: esp.departamento,
                                              especialidad: esp.especialidad,
                                            });
                                          }
                                        }}
                                        onDragEnd={() => {
                                          setDraggingMissing(null);
                                          setDragOverEsfmKey(null);
                                        }}
                                        className={`transition-colors ${esp.esNuevaHabilitacion
                                          ? 'bg-amber-50/70 dark:bg-amber-950/25 border-l-4 border-l-amber-500 cursor-grab active:cursor-grabbing'
                                          : brecha > 0
                                            ? 'bg-rose-50/80 dark:bg-rose-950/25 border-l-4 border-l-rose-500 hover:bg-rose-100/70 dark:hover:bg-rose-950/40'
                                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                          }`}
                                      >
                                        <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-100">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            {esp.esNuevaHabilitacion ? (
                                              <GripVertical className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                            ) : (
                                              <GraduationCap className="w-3.5 h-3.5 text-[#c9a751] shrink-0" />
                                            )}
                                            <span>{esp.especialidad}</span>
                                            {esp.esNuevaHabilitacion && (
                                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 text-[9px] font-black uppercase">
                                                Nueva habilitación
                                                <button
                                                  type="button"
                                                  onClick={() => quitarNuevaHabilitacion(esp.departamento, esp.especialidad, esp.esfm)}
                                                  className="ml-0.5 hover:text-rose-700 cursor-pointer"
                                                  title="Quitar habilitación y devolver a pendientes"
                                                >
                                                  ×
                                                </button>
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="py-2 px-2">
                                          <span
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${NIVEL_META[esp.nivel].badge}`}
                                          >
                                            {NIVEL_META[esp.nivel].shortLabel}
                                          </span>
                                        </td>
                                        {mostrarAnios &&
                                          GESTIONES.map((g) => {
                                            const valida = esp.porGestion[g] >= minEstudiantes;
                                            return (
                                              <td key={g} className="py-2 px-2 text-center">
                                                {valida ? (
                                                  <span
                                                    className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                                                    title={`Convocatoria habilitada en ${g}`}
                                                  >
                                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                                  </span>
                                                ) : (
                                                  <span className="text-slate-300 dark:text-slate-700 font-bold">—</span>
                                                )}
                                              </td>
                                            );
                                          })}
                                        <td className="py-2 px-3 text-center">
                                          <span
                                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black border ${CONVOCATORIA_BADGE[esp.convocatoriasCount] ?? CONVOCATORIA_BADGE[1]
                                              }`}
                                          >
                                            {esp.convocatoriasCount}{' '}
                                            {esp.convocatoriasCount === 1 ? 'convocatoria' : 'convocatorias'}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3 text-center tabular-nums">
                                          {brecha > 0 ? (
                                            <span className="inline-flex flex-col items-center">
                                              <span className="font-black text-rose-700 dark:text-rose-400">+{fmt(brecha)}</span>
                                              <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                                {plazasReq} {plazasReq === 1 ? 'paralelo' : 'paralelos'} depto
                                              </span>
                                            </span>
                                          ) : (
                                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">
                                              Cubierta ({fmt(brecha)})
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-center tabular-nums">
                                          {renderReqDeptoCell(esp.departamento, esp.especialidad, brecha)}
                                        </td>
                                        <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                          {renderPlazasControl(rowKey, plazasAsig, isManual)}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                              {todasEspecialidadesOficiales.length > 0 && (
                                <div className="px-3 py-2 bg-slate-50/80 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                    <PlusCircle className="w-3.5 h-3.5 text-[#c9a751]" />
                                    <span>Agregar otra especialidad a {esfmNode.esfm}:</span>
                                  </span>
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        agregarEspecialidadEsfm(depto.departamento, esfmNode.esfm, e.target.value);
                                      }
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 cursor-pointer max-w-[300px]"
                                    aria-label={`Agregar especialidad a ${esfmNode.esfm}`}
                                  >
                                    <option value="">+ Seleccionar especialidad...</option>
                                    {todasEspecialidadesOficiales
                                      .filter((nom) => !esfmNode.especialidades.some((x) => x.especialidad === nom))
                                      .map((nom) => (
                                        <option key={nom} value={nom}>
                                          {nom}
                                        </option>
                                      ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {missingInDepto.length > 0 && (
                      <div className="bg-amber-50 dark:bg-amber-950/30 border-2 border-dashed border-amber-300 dark:border-amber-800/70 rounded-xl p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-black">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Especialidades con déficit en {depto.departamento} sin ESFM habilitada (2022–2026):
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            Arrastra una caja hacia una ESFM arriba o selecciona destino
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {missingInDepto.map((m) => (
                            <div
                              key={m.especialidad}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', `${m.departamento}__${m.especialidad}`);
                                setDraggingMissing({
                                  departamento: m.departamento,
                                  especialidad: m.especialidad,
                                });
                              }}
                              onDragEnd={() => {
                                setDraggingMissing(null);
                                setDragOverEsfmKey(null);
                              }}
                              className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 shadow-xs cursor-grab active:cursor-grabbing hover:border-[#c9a751] transition-all"
                            >
                              <GripVertical className="w-4 h-4 text-amber-600 shrink-0" />
                              <div className="flex flex-col">
                                <span className="font-black text-slate-900 dark:text-white text-[11px]">
                                  {m.especialidad}
                                </span>
                                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400">
                                  Déficit +{fmt(m.brechaNeta)} · {m.plazasRequeridas}{' '}
                                  {m.plazasRequeridas === 1 ? 'paralelo' : 'paralelos'} ({fmt(m.plazasRequeridas * cfg.cupoPorPlaza)} pl.)
                                </span>
                              </div>
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    asignarNuevaHabilitacion(m.departamento, m.especialidad, e.target.value);
                                  }
                                }}
                                className="ml-1 px-2 py-1 text-[10px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer"
                                aria-label={`Habilitar ${m.especialidad} en ESFM`}
                              >
                                <option value="">Habilitar en ESFM...</option>
                                {depto.esfms.map((ef) => (
                                  <option key={ef.esfm} value={ef.esfm}>
                                    {ef.esfm}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {reqFueraDeEsfm.length > 0 && (
                      <div className="bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-xl p-3 text-xs text-[#0f2942] dark:text-sky-200">
                        <div className="font-black mb-1.5">
                          Requerimiento Excel 2027 ({depto.departamento}) en especialidades no presentes en ESFM mostradas:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {reqFueraDeEsfm.map(([espName, val]) => (
                            <span
                              key={espName}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold"
                            >
                              {espName}: <strong>{fmt(val)} pl.</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {(REQ_OTROS_POR_DEPTO[depto.departamento]?.length ?? 0) > 0 && (
                      <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 rounded-xl p-3 text-xs text-indigo-950 dark:text-indigo-200">
                        <div className="font-black mb-1.5">
                          Otros requerimientos en Excel ({depto.departamento} — sin especialidad ESFM regular):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {REQ_OTROS_POR_DEPTO[depto.departamento].map((o, idx) => (
                            <span
                              key={`${o.especialidad}-${idx}`}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold"
                            >
                              {o.especialidad}: <strong>{fmt(o.total)} pl.</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showReqModal && (() => {
        const deptCols = ['BENI', 'CHUQUISACA', 'COCHABAMBA', 'LA PAZ', 'ORURO', 'PANDO', 'POTOSI', 'SANTA CRUZ', 'TARIJA'];
        const allEspSet = new Set<string>();
        for (const dep of deptCols) {
          const m = REQ_POR_DEPTO_ESP[dep] ?? {};
          Object.keys(m).forEach((sp) => allEspSet.add(sp));
        }
        const sortedEsps = Array.from(allEspSet).sort((a, b) => a.localeCompare(b, 'es'));
        const totPorDepto: Record<string, number> = {};
        deptCols.forEach((d) => {
          totPorDepto[d] = sortedEsps.reduce((s, sp) => s + (REQ_POR_DEPTO_ESP[d]?.[sp] ?? 0), 0);
        });
        const totalNacionalReq = deptCols.reduce((s, d) => s + totPorDepto[d], 0);

        const handleDownloadReqCsv = () => {
          const headers = ['ESPECIALIDAD', ...deptCols, 'TOTAL'];
          const lines = [headers.join(';')];
          for (const sp of sortedEsps) {
            const vals = deptCols.map((d) => REQ_POR_DEPTO_ESP[d]?.[sp] ?? 0);
            const rowSum = vals.reduce((a, b) => a + b, 0);
            lines.push([`"${sp}"`, ...vals, rowSum].join(';'));
          }
          lines.push(['"TOTAL SOLICITADO"', ...deptCols.map((d) => totPorDepto[d]), totalNacionalReq].join(';'));
          const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'requerimiento_departamental_solicitado_2027.csv';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="req-modal-title"
          >
            <div className="w-full max-w-6xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-[#0f2942] text-white flex items-center justify-between gap-3 border-b-2 border-[#c9a751] shrink-0">
                <div>
                  <h2 id="req-modal-title" className="text-sm sm:text-base font-black tracking-tight">
                    REQUERIMIENTO DEPARTAMENTAL SOLICITADO (EXCEL 2027)
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Cantidad de plazas solicitadas por departamento y especialidad · Total Nacional: {fmt(totalNacionalReq)} pl.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadReqCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel (CSV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReqModal(false)}
                    className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="Cerrar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-y-auto space-y-4">
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-900 text-white text-[10px] font-black uppercase">
                        <th className="py-2.5 px-3 text-left sticky left-0 z-10 bg-slate-900 min-w-[240px]">
                          Especialidad Oficial (SEP)
                        </th>
                        {deptCols.map((d) => (
                          <th key={d} className="py-2.5 px-2 text-center min-w-[74px]">
                            {d === 'POTOSI' ? 'POTOSÍ' : d}
                          </th>
                        ))}
                        <th className="py-2.5 px-3 text-center bg-indigo-900 text-indigo-100 min-w-[78px]">
                          TOTAL
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {sortedEsps.map((sp) => {
                        const rowTotal = deptCols.reduce((s, d) => s + (REQ_POR_DEPTO_ESP[d]?.[sp] ?? 0), 0);
                        return (
                          <tr key={sp} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-1.5 px-3 font-bold text-slate-900 dark:text-slate-100 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700">
                              {sp}
                            </td>
                            {deptCols.map((d) => {
                              const val = REQ_POR_DEPTO_ESP[d]?.[sp] ?? 0;
                              return (
                                <td
                                  key={d}
                                  className={`py-1.5 px-2 text-center tabular-nums ${
                                    val > 0
                                      ? 'font-bold text-slate-900 dark:text-white'
                                      : 'text-slate-300 dark:text-slate-600'
                                  }`}
                                >
                                  {val > 0 ? fmt(val) : '0'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-3 text-center tabular-nums font-black bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200">
                              {fmt(rowTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#0f2942] text-white font-black text-xs">
                        <td className="py-2.5 px-3 sticky left-0 z-10 bg-[#0f2942]">
                          TOTAL SOLICITADO
                        </td>
                        {deptCols.map((d) => (
                          <td key={d} className="py-2.5 px-2 text-center tabular-nums text-[#f1d07c]">
                            {fmt(totPorDepto[d])}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-center tabular-nums bg-indigo-900 text-white">
                          {fmt(totalNacionalReq)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {Object.keys(REQ_OTROS_POR_DEPTO).length > 0 && (
                  <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 rounded-xl p-3 text-xs space-y-2">
                    <div className="font-black text-indigo-950 dark:text-indigo-200">
                      Otros requerimientos solicitados en Excel (fuera de las 22 especialidades ESFM regulares):
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      {deptCols.map((dep) => {
                        const list = REQ_OTROS_POR_DEPTO[dep] ?? [];
                        if (list.length === 0) return null;
                        const totO = list.reduce((s, o) => s + o.total, 0);
                        return (
                          <div
                            key={dep}
                            className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 space-y-1"
                          >
                            <div className="font-black text-[#0f2942] dark:text-indigo-200 flex justify-between">
                              <span>{dep === 'POTOSI' ? 'POTOSÍ' : dep}</span>
                              <span>{fmt(totO)} pl.</span>
                            </div>
                            <div className="text-[10.5px] text-slate-600 dark:text-slate-300 space-y-0.5">
                              {list.map((o, i) => (
                                <div key={`${o.especialidad}-${i}`} className="flex justify-between gap-2">
                                  <span className="truncate">{o.especialidad}</span>
                                  <strong className="shrink-0">{fmt(o.total)}</strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
