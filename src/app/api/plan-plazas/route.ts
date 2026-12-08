import { NextRequest, NextResponse } from 'next/server';
import { SB_HEADERS, sbUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const CONFIG_TABLE = 'esfm_configuraciones';
const PLAN_DOC_ID = 'plan_plazas_2027_2031';
const RELATIONAL_TABLE = 'esfm_plan_plazas';

export type PlanAnioKey = '2027' | '2028' | '2029' | '2030' | '2031';

export type AsignacionPlazasAnual = Record<PlanAnioKey, number>;

// [departamento][especialidadId] -> { 2027..2031 }
export type PlanPlazasMap = Record<string, Record<string, AsignacionPlazasAnual>>;

export type CriterioEstado = 'cumple' | 'no_cumple' | 'no_aplica' | 'pendiente';
export type EsfmCriteriosEval = Record<string, CriterioEstado>;

export interface EspMetaEntry {
  esfm?: string;
  esfms?: string[];
  color?: string;
  evaluaciones?: Record<string, EsfmCriteriosEval>;
}

// [`${departamento}__${especialidadId}`] -> { esfms, color }
export type EspMetaMap = Record<string, EspMetaEntry>;

export interface NecesidadSnapshotRow {
  departamento: string;
  especialidadId: number;
  especialidadNombre: string;
  necesidadNeta2031: number;
  bruta2027: number;
  egresados2027: number;
  neta2027: number;
  bruta2028: number;
  egresados2028: number;
  neta2028: number;
  bruta2029: number;
  egresados2029: number;
  neta2029: number;
  bruta2030: number;
  egresados2030: number;
  neta2030: number;
  bruta2031: number;
  egresados2031: number;
  neta2031: number;
}

interface ConfigDocRow {
  id: string;
  balance_config?: {
    config?: Record<string, unknown>;
    necesidadesSnapshot?: NecesidadSnapshotRow[];
    savedAt?: string;
  };
  convocatorias_state?: {
    planPlazas?: PlanPlazasMap;
    espMeta?: EspMetaMap;
    savedAt?: string;
  };
  updated_at?: string;
}

function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

function sanitizePlanMap(raw: unknown): PlanPlazasMap {
  if (!raw || typeof raw !== 'object') return {};
  const clean: PlanPlazasMap = {};
  const years: PlanAnioKey[] = ['2027', '2028', '2029', '2030', '2031'];

  for (const [depto, esps] of Object.entries(raw as Record<string, unknown>)) {
    if (!esps || typeof esps !== 'object') continue;
    clean[depto] = {};
    for (const [espId, row] of Object.entries(esps as Record<string, unknown>)) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      clean[depto][espId] = {
        '2027': 0,
        '2028': 0,
        '2029': 0,
        '2030': 0,
        '2031': 0,
      };
      for (const yr of years) {
        const n = Number(r[yr]);
        clean[depto][espId][yr] = Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
      }
    }
  }
  return clean;
}

const VALID_COLORS = new Set(['default', 'emerald', 'amber', 'sky', 'purple', 'rose']);
const VALID_CRITERIO_ESTADOS = new Set<CriterioEstado>(['cumple', 'no_cumple', 'no_aplica', 'pendiente']);
const VALID_CRITERIO_KEYS = new Set(['1', '2', '3', '4', '5']);

function sanitizeEvaluaciones(raw: unknown): Record<string, EsfmCriteriosEval> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, EsfmCriteriosEval> = {};
  for (const [esfmName, evalObj] of Object.entries(raw as Record<string, unknown>)) {
    if (!esfmName.trim() || !evalObj || typeof evalObj !== 'object') continue;
    const cleanEval: EsfmCriteriosEval = {};
    for (const [ck, cv] of Object.entries(evalObj as Record<string, unknown>)) {
      if (VALID_CRITERIO_KEYS.has(ck) && typeof cv === 'string' && VALID_CRITERIO_ESTADOS.has(cv as CriterioEstado)) {
        cleanEval[ck] = cv as CriterioEstado;
      }
    }
    if (Object.keys(cleanEval).length > 0) {
      out[esfmName] = cleanEval;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeEspMetaMap(raw: unknown): EspMetaMap {
  if (!raw || typeof raw !== 'object') return {};
  const clean: EspMetaMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    const esfms = Array.isArray(entry.esfms)
      ? Array.from(
          new Set(
            entry.esfms.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          )
        )
      : typeof entry.esfm === 'string' && entry.esfm.trim().length > 0
        ? [entry.esfm.trim()]
        : [];
    const color =
      typeof entry.color === 'string' && VALID_COLORS.has(entry.color)
        ? entry.color
        : 'default';
    const evaluaciones = sanitizeEvaluaciones(entry.evaluaciones);
    if (esfms.length > 0 || color !== 'default' || evaluaciones) {
      clean[key] = {
        ...(esfms.length > 0 ? { esfms } : {}),
        ...(color !== 'default' ? { color } : {}),
        ...(evaluaciones ? { evaluaciones } : {}),
      };
    }
  }
  return clean;
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      ok: false,
      configured: false,
      planPlazas: {},
      necesidadesSnapshot: [],
      updatedAt: null,
    });
  }

  try {
    const res = await fetch(
      sbUrl(CONFIG_TABLE, `id=eq.${encodeURIComponent(PLAN_DOC_ID)}&select=*`),
      { headers: SB_HEADERS, cache: 'no-store' }
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      return NextResponse.json({
        ok: false,
        configured: true,
        error: detail,
        planPlazas: {},
        necesidadesSnapshot: [],
      });
    }

    const rows = (await res.json()) as ConfigDocRow[];
    const doc = rows[0];
    return NextResponse.json({
      ok: true,
      configured: true,
      planPlazas: sanitizePlanMap(doc?.convocatorias_state?.planPlazas),
      espMeta: sanitizeEspMetaMap(doc?.convocatorias_state?.espMeta),
      necesidadesSnapshot: doc?.balance_config?.necesidadesSnapshot ?? [],
      configSnapshot: doc?.balance_config?.config ?? null,
      necesidadesSavedAt: doc?.balance_config?.savedAt ?? null,
      updatedAt: doc?.updated_at ?? null,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Error de red',
      planPlazas: {},
      necesidadesSnapshot: [],
    });
  }
}

export async function PUT(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, configured: false, error: 'Supabase no configurado' },
      { status: 200 }
    );
  }

  try {
    const body = (await req.json()) as {
      planPlazas?: PlanPlazasMap;
      espMeta?: EspMetaMap;
      necesidadesSnapshot?: NecesidadSnapshotRow[];
      config?: Record<string, unknown>;
    };

    const nowIso = new Date().toISOString();

    // Leer estado actual para no pisar necesidades si solo se envía planPlazas (o viceversa)
    let existingDoc: ConfigDocRow | null = null;
    const getRes = await fetch(
      sbUrl(CONFIG_TABLE, `id=eq.${encodeURIComponent(PLAN_DOC_ID)}&select=*`),
      { headers: SB_HEADERS, cache: 'no-store' }
    );
    if (getRes.ok) {
      const existingRows = (await getRes.json()) as ConfigDocRow[];
      existingDoc = existingRows[0] ?? null;
    }

    const nextPlanPlazas =
      body.planPlazas !== undefined
        ? sanitizePlanMap(body.planPlazas)
        : sanitizePlanMap(existingDoc?.convocatorias_state?.planPlazas);

    const nextEspMeta =
      body.espMeta !== undefined
        ? sanitizeEspMetaMap(body.espMeta)
        : sanitizeEspMetaMap(existingDoc?.convocatorias_state?.espMeta);

    const nextBalanceConfig =
      body.necesidadesSnapshot !== undefined
        ? {
            config: body.config ?? existingDoc?.balance_config?.config ?? {},
            necesidadesSnapshot: body.necesidadesSnapshot,
            savedAt: nowIso,
          }
        : existingDoc?.balance_config ?? {};

    const payload: ConfigDocRow = {
      id: PLAN_DOC_ID,
      balance_config: nextBalanceConfig,
      convocatorias_state: {
        planPlazas: nextPlanPlazas,
        espMeta: nextEspMeta,
        savedAt: nowIso,
      },
      updated_at: nowIso,
    };

    const upsertRes = await fetch(sbUrl(CONFIG_TABLE), {
      method: 'POST',
      headers: {
        ...SB_HEADERS,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(payload),
    });

    if (!upsertRes.ok) {
      const detail = await upsertRes.text().catch(() => upsertRes.statusText);
      return NextResponse.json({ ok: false, error: detail }, { status: 200 });
    }

    // Sincronización opcional a tabla relacional si el usuario ejecutó sql/esfm_plan_plazas.sql
    if (body.necesidadesSnapshot && body.necesidadesSnapshot.length > 0) {
      const relationalRows = body.necesidadesSnapshot.map((s) => {
        const alloc = nextPlanPlazas[s.departamento]?.[String(s.especialidadId)] ?? {
          '2027': 0,
          '2028': 0,
          '2029': 0,
          '2030': 0,
          '2031': 0,
        };
        return {
          departamento: s.departamento,
          especialidad_id: s.especialidadId,
          especialidad_nombre: s.especialidadNombre,
          necesidad_neta_2031: s.necesidadNeta2031,
          plazas_2027: alloc['2027'] ?? 0,
          plazas_2028: alloc['2028'] ?? 0,
          plazas_2029: alloc['2029'] ?? 0,
          plazas_2030: alloc['2030'] ?? 0,
          plazas_2031: alloc['2031'] ?? 0,
          updated_at: nowIso,
        };
      });

      // Best-effort: ignorar silenciosamente si la tabla relacional aún no fue creada
      await fetch(sbUrl(RELATIONAL_TABLE), {
        method: 'POST',
        headers: {
          ...SB_HEADERS,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(relationalRows),
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      updatedAt: nowIso,
      savedNecesidadesCount: body.necesidadesSnapshot?.length ?? 0,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Payload inválido' },
      { status: 400 }
    );
  }
}
