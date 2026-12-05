import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { NextRequest, NextResponse } from 'next/server';
import { BalanceSimConfig, DEFAULT_BALANCE_CONFIG } from '@/lib/balanceConfig';
import {
  buildBalanceNecesidadExcelPayload,
  EspecialidadBalanceCompleta,
} from '@/lib/balanceNecesidadSeries';
import { sanitizeBalanceConfig } from '@/lib/configSync';

const execFileAsync = promisify(execFile);

export const dynamic = 'force-dynamic';

interface BalanceJsonFile {
  departamentos: string[];
  especialidades: EspecialidadBalanceCompleta[];
}

async function generateExcelBuffer(config: BalanceSimConfig): Promise<Buffer> {
  const cwd = process.cwd();
  const dataPath = path.join(cwd, 'src', 'data', 'balance_demanda_2031.json');
  const scriptPath = path.join(cwd, 'scripts', 'generate_balance_necesidades_excel.py');

  const raw = fs.readFileSync(dataPath, 'utf-8');
  const balanceData = JSON.parse(raw) as BalanceJsonFile;

  const payload = buildBalanceNecesidadExcelPayload(
    balanceData.especialidades,
    balanceData.departamentos,
    config
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esfm-balance-xlsx-'));
  const tmpJsonPath = path.join(tmpDir, 'payload.json');
  const tmpXlsxPath = path.join(tmpDir, 'Balance_Predictivo_Necesidades_ESFM_2027_2031.xlsx');

  try {
    fs.writeFileSync(tmpJsonPath, JSON.stringify(payload), 'utf-8');
    await execFileAsync('python3', [scriptPath, tmpJsonPath, tmpXlsxPath]);
    return fs.readFileSync(tmpXlsxPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function excelResponse(fileBuffer: Buffer) {
  return new Response(new Uint8Array(fileBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition':
        'attachment; filename="Balance_Predictivo_Necesidades_ESFM_2027_2031.xlsx"',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      config?: Partial<BalanceSimConfig>;
    };
    const config = sanitizeBalanceConfig(body?.config) ?? DEFAULT_BALANCE_CONFIG;
    const buffer = await generateExcelBuffer(config);
    return excelResponse(buffer);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido al exportar';
    console.error('[balance-demanda/exportar-excel POST] Error:', err);
    return NextResponse.json(
      { error: 'Error interno al generar el Excel de necesidades.', details: message },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawConfig: Partial<BalanceSimConfig> = {};
    const numKeys = [
      'tasaJubilacion',
      'tasaPrejubilacion',
      'tasaReemplazoNoPert',
      'factorTit',
      'pctAbsorcionBth',
    ] as const;
    for (const k of numKeys) {
      const v = sp.get(k);
      if (v !== null) rawConfig[k] = Number(v);
    }
    if (sp.has('reemplazarMedia')) {
      rawConfig.reemplazarMedia = sp.get('reemplazarMedia') === 'true';
    }
    if (sp.has('aplicarArima')) {
      rawConfig.aplicarArima = sp.get('aplicarArima') !== 'false';
    }
    if (sp.has('tipoAsignacionEgresados')) {
      rawConfig.tipoAsignacionEgresados =
        sp.get('tipoAsignacionEgresados') === 'local' ? 'local' : 'radicacion';
    }

    const config = sanitizeBalanceConfig(rawConfig) ?? DEFAULT_BALANCE_CONFIG;
    const buffer = await generateExcelBuffer(config);
    return excelResponse(buffer);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido al exportar';
    console.error('[balance-demanda/exportar-excel GET] Error:', err);
    return NextResponse.json(
      { error: 'Error interno al generar el Excel de necesidades.', details: message },
      { status: 500 }
    );
  }
}
