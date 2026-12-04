import { BalanceSimConfig, DEFAULT_BALANCE_CONFIG } from '@/lib/balanceConfig';

export interface ConvocatoriasSavedState {
  nuevasHabilitaciones: Record<string, string>;
  habilitacionesExtra: string[];
  manualPlazas: Record<string, number>;
  limitesPorDepto?: Record<string, number>;
  minEstudiantes: number;
  mostrarAnios: boolean;
}

export interface RemoteConfigResponse {
  ok: boolean;
  configured?: boolean;
  error?: string;
  data: {
    id: string;
    balance_config?: Partial<BalanceSimConfig>;
    convocatorias_state?: Partial<ConvocatoriasSavedState>;
    updated_at?: string;
  } | null;
}

export async function fetchRemoteConfig(): Promise<RemoteConfigResponse> {
  try {
    const res = await fetch('/api/configuracion?id=default', { cache: 'no-store' });
    if (!res.ok) return { ok: false, data: null };
    return (await res.json()) as RemoteConfigResponse;
  } catch {
    return { ok: false, data: null };
  }
}

export interface DbSyncState {
  status: 'idle' | 'saving' | 'saved' | 'error';
  time?: string;
  error?: string;
}

export interface SaveRemoteResult {
  ok: boolean;
  error?: string;
}

export async function saveRemoteBalanceConfig(balance_config: BalanceSimConfig): Promise<SaveRemoteResult> {
  try {
    const res = await fetch('/api/configuracion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'default', balance_config }),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const json = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(json.ok), error: json.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de red' };
  }
}

export async function saveRemoteConvocatoriasState(convocatorias_state: ConvocatoriasSavedState): Promise<SaveRemoteResult> {
  try {
    const res = await fetch('/api/configuracion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'default', convocatorias_state }),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const json = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(json.ok), error: json.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Error de red' };
  }
}

export function sanitizeBalanceConfig(raw?: Partial<BalanceSimConfig> | null): BalanceSimConfig | null {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) return null;
  const clamp = (v: unknown, min: number, max: number, fb: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fb;
  };
  const anio = Number(raw.anioCorte);
  const anioCorte =
    anio === 2027 || anio === 2028 || anio === 2029 || anio === 2030 || anio === 2031
      ? anio
      : DEFAULT_BALANCE_CONFIG.anioCorte;

  return {
    tasaJubilacion: clamp(raw.tasaJubilacion, 0, 100, DEFAULT_BALANCE_CONFIG.tasaJubilacion),
    tasaPrejubilacion: clamp(raw.tasaPrejubilacion, 0, 100, DEFAULT_BALANCE_CONFIG.tasaPrejubilacion),
    tasaReemplazoNoPert: clamp(raw.tasaReemplazoNoPert, 0, 100, DEFAULT_BALANCE_CONFIG.tasaReemplazoNoPert),
    reemplazarMedia: typeof raw.reemplazarMedia === 'boolean' ? raw.reemplazarMedia : DEFAULT_BALANCE_CONFIG.reemplazarMedia,
    factorTit: clamp(raw.factorTit, 50, 100, DEFAULT_BALANCE_CONFIG.factorTit),
    pctAbsorcionBth: clamp(raw.pctAbsorcionBth, 0, 100, DEFAULT_BALANCE_CONFIG.pctAbsorcionBth),
    tipoAsignacionEgresados: raw.tipoAsignacionEgresados === 'local' ? 'local' : 'radicacion',
    aplicarArima: typeof raw.aplicarArima === 'boolean' ? raw.aplicarArima : DEFAULT_BALANCE_CONFIG.aplicarArima,
    anioCorte,
    cupoPorPlaza: clamp(raw.cupoPorPlaza, 10, 60, DEFAULT_BALANCE_CONFIG.cupoPorPlaza),
    minEstudiantesParalelo: clamp(
      raw.minEstudiantesParalelo,
      1,
      30,
      DEFAULT_BALANCE_CONFIG.minEstudiantesParalelo
    ),
  };
}
