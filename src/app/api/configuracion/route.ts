import { NextRequest, NextResponse } from 'next/server';
import { SB_HEADERS, sbUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const TABLE = 'esfm_configuraciones';
const DEFAULT_ID = 'default';

interface ConfigRow {
  id: string;
  balance_config?: Record<string, unknown>;
  convocatorias_state?: Record<string, unknown>;
  updated_at?: string;
}

function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, configured: false, data: null });
  }

  const id = req.nextUrl.searchParams.get('id') || DEFAULT_ID;

  try {
    const res = await fetch(sbUrl(TABLE, `id=eq.${encodeURIComponent(id)}&select=*`), {
      headers: SB_HEADERS,
      cache: 'no-store',
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      return NextResponse.json({ ok: false, configured: true, error: detail, data: null });
    }

    const rows = (await res.json()) as ConfigRow[];
    return NextResponse.json({
      ok: true,
      configured: true,
      data: rows[0] ?? null,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Error de red',
      data: null,
    });
  }
}

export async function PUT(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, configured: false, error: 'Supabase no configurado' }, { status: 200 });
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      balance_config?: Record<string, unknown>;
      convocatorias_state?: Record<string, unknown>;
    };

    const id = (body.id || DEFAULT_ID).trim() || DEFAULT_ID;
    const nowIso = new Date().toISOString();

    const patchPayload: Record<string, unknown> = { updated_at: nowIso };
    if (body.balance_config && typeof body.balance_config === 'object') {
      patchPayload.balance_config = body.balance_config;
    }
    if (body.convocatorias_state && typeof body.convocatorias_state === 'object') {
      patchPayload.convocatorias_state = body.convocatorias_state;
    }

    // Intentar PATCH primero para no sobreescribir el otro campo JSONB si viene parcial
    const patchRes = await fetch(sbUrl(TABLE, `id=eq.${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: SB_HEADERS,
      body: JSON.stringify(patchPayload),
    });

    if (patchRes.ok) {
      const updated = (await patchRes.json()) as ConfigRow[];
      if (updated.length > 0) {
        return NextResponse.json({ ok: true, data: updated[0] });
      }
    } else {
      const detail = await patchRes.text().catch(() => patchRes.statusText);
      return NextResponse.json({ ok: false, error: detail }, { status: 200 });
    }

    // Si la fila no existía aún, hacer UPSERT
    const insertPayload: ConfigRow = {
      id,
      balance_config: body.balance_config ?? {},
      convocatorias_state: body.convocatorias_state ?? {},
      updated_at: nowIso,
    };

    const upsertRes = await fetch(sbUrl(TABLE), {
      method: 'POST',
      headers: {
        ...SB_HEADERS,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(insertPayload),
    });

    if (!upsertRes.ok) {
      const detail = await upsertRes.text().catch(() => upsertRes.statusText);
      return NextResponse.json({ ok: false, error: detail }, { status: 200 });
    }

    const inserted = (await upsertRes.json()) as ConfigRow[];
    return NextResponse.json({ ok: true, data: inserted[0] ?? insertPayload });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Payload inválido' },
      { status: 400 }
    );
  }
}
