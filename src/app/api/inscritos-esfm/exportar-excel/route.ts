import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const id = crypto.randomUUID();
  const tmpDir = os.tmpdir();
  const inputPath = path.join(tmpDir, `matricula_ctx_${id}.json`);
  const outputPath = path.join(tmpDir, `matricula_out_${id}.xlsx`);

  try {
    const body = await req.json();
    if (!body || !Array.isArray(body.deptosTree)) {
      return NextResponse.json(
        { error: 'Payload inválido para generar el reporte Excel.' },
        { status: 400 }
      );
    }

    fs.writeFileSync(inputPath, JSON.stringify(body), 'utf-8');

    const scriptPath = path.join(process.cwd(), 'scripts', 'generate_matricula_excel.py');
    await execFileAsync('python', [scriptPath, inputPath, outputPath], {
      timeout: 30000,
    });

    if (!fs.existsSync(outputPath)) {
      return NextResponse.json(
        { error: 'No se pudo generar el archivo Excel.' },
        { status: 500 }
      );
    }

    const buffer = fs.readFileSync(outputPath);
    const gRaw = String(body.gestionLabel || '2026');
    const gSlug = gRaw.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Matricula_ESFM_Centralizado_Graficos_${gSlug}.xlsx"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    console.error('[api/inscritos-esfm/exportar-excel] Error:', err);
    return NextResponse.json(
      { error: 'Error interno al generar el Excel centralizado con gráficos.', details: message },
      { status: 500 }
    );
  } finally {
    if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
  }
}
