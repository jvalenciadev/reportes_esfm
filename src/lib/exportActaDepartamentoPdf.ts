import { BalanceDeptoEspItem, BalanceSimConfig } from '@/lib/balanceConfig';

export interface ActaEspecialidadRow {
  esfm: string;
  especialidad: string;
  nivelLabel: string;
  convocatoriasCount: number;
  esNuevaHabilitacion?: boolean;
  brechaNeta: number;
  plazasRequeridasDepto: number;
  plazasAsignadas: number;
}

export interface ActaDepartamentoInput {
  departamento: string;
  esfms: Array<{
    esfm: string;
    totalPlazas: number;
    especialidades: ActaEspecialidadRow[];
  }>;
  pendientesSinEsfm: BalanceDeptoEspItem[];
}

export interface ExportActaParams {
  departamentos: ActaDepartamentoInput[];
  config: BalanceSimConfig;
  minEstudiantes: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportActaDepartamentoPdf(params: ExportActaParams): void {
  const { departamentos, config, minEstudiantes } = params;
  if (departamentos.length === 0) return;

  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const fmt = (n: number) => n.toLocaleString('es-BO');
  const rangoAnios = config.anioCorte === 2027 ? '2027' : `2027–${config.anioCorte}`;

  const sectionsHtml = departamentos
    .map((depto, deptoIdx) => {
      const totalPlazasDepto = depto.esfms.reduce((acc, e) => acc + e.totalPlazas, 0);
      const totalCupoEst = totalPlazasDepto * config.cupoPorPlaza;
      const totalEspConPlazas = depto.esfms.reduce(
        (acc, e) => acc + e.especialidades.filter((x) => x.plazasAsignadas > 0).length,
        0
      );
      const totalNuevasHab = depto.esfms.reduce(
        (acc, e) => acc + e.especialidades.filter((x) => x.esNuevaHabilitacion && x.plazasAsignadas > 0).length,
        0
      );

      const esfmsHtml = depto.esfms
        .map((esfm) => {
          const activas = esfm.especialidades.filter((x) => x.plazasAsignadas > 0 || x.esNuevaHabilitacion);
          const lista = activas.length > 0 ? activas : esfm.especialidades;

          const rowsHtml = lista
            .map((esp, idx) => {
              const cupoEst = esp.plazasAsignadas * config.cupoPorPlaza;
              const origen = esp.esNuevaHabilitacion
                ? '<span class="badge-nueva">NUEVA HABILITACIÓN</span>'
                : `${esp.convocatoriasCount} conv. (2022–2026)`;
              const brechaTxt =
                esp.brechaNeta > 0 ? `+${fmt(esp.brechaNeta)}` : `Cubierta (${fmt(esp.brechaNeta)})`;

              return `
                <tr>
                  <td style="text-align:center;color:#64748b;">${idx + 1}</td>
                  <td style="font-weight:700;color:#0f172a;">${escapeHtml(esp.especialidad)}</td>
                  <td>${escapeHtml(esp.nivelLabel)}</td>
                  <td style="text-align:center;">${origen}</td>
                  <td style="text-align:center;font-weight:600;color:${esp.brechaNeta > 0 ? '#b91c1c' : '#047857'};">${brechaTxt}</td>
                  <td style="text-align:center;font-weight:800;color:${esp.plazasAsignadas > 0 ? '#0f2942' : '#64748b'};">
                    ${fmt(esp.plazasAsignadas)} ${esp.plazasAsignadas === 1 ? 'plaza' : 'plazas'}
                  </td>
                  <td style="text-align:right;font-weight:700;">${fmt(cupoEst)} est.</td>
                </tr>
              `;
            })
            .join('');

          return `
            <div class="esfm-block">
              <div class="esfm-header">
                <div>
                  <strong>${escapeHtml(esfm.esfm)}</strong>
                  <span class="esfm-sub">(${lista.length} especialidades listadas)</span>
                </div>
                <div class="esfm-total">
                  Total ESFM: <strong>${fmt(esfm.totalPlazas)} ${esfm.totalPlazas === 1 ? 'plaza' : 'plazas'}</strong>
                  · ${fmt(esfm.totalPlazas * config.cupoPorPlaza)} postulantes
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th style="width:28px;text-align:center;">#</th>
                    <th>Especialidad</th>
                    <th style="width:76px;">Nivel</th>
                    <th style="width:125px;text-align:center;">Historial / Estado</th>
                    <th style="width:90px;text-align:center;">Brecha Depto</th>
                    <th style="width:88px;text-align:center;">Plazas ESFM</th>
                    <th style="width:88px;text-align:right;">Cupo (${config.cupoPorPlaza}/u)</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>
            </div>
          `;
        })
        .join('');

      const pendientesHtml =
        depto.pendientesSinEsfm.length > 0
          ? `
            <div class="obs-box">
              <strong>Observación — Especialidades con déficit aún sin ESFM asignada en ${escapeHtml(depto.departamento)}:</strong>
              <ul>
                ${depto.pendientesSinEsfm
                  .map(
                    (p) =>
                      `<li><strong>${escapeHtml(p.especialidad)}</strong>: Déficit +${fmt(p.brechaNeta)} (${fmt(p.plazasRequeridas)} ${p.plazasRequeridas === 1 ? 'plaza' : 'plazas'})</li>`
                  )
                  .join('')}
              </ul>
            </div>
          `
          : '';

      return `
        <section class="acta-page ${deptoIdx > 0 ? 'page-break' : ''}">
          <div class="header-inst">
            <div>
              <div class="eyebrow">ESTADO PLURINACIONAL DE BOLIVIA · MINISTERIO DE EDUCACIÓN</div>
              <h1>ACTA TÉCNICA DE HABILITACIÓN DE PLAZAS ESFM / UA</h1>
              <div class="sub">Dirección General de Formación de Maestros (DGFM) · Departamento de <strong>${escapeHtml(depto.departamento)}</strong></div>
            </div>
            <div class="date-box">
              <div><strong>Fecha:</strong> ${escapeHtml(fechaHoy)}</div>
              <div><strong>Horizonte:</strong> ${rangoAnios}</div>
              <div><strong>Cupo / Plaza:</strong> ${config.cupoPorPlaza} est.</div>
            </div>
          </div>

          <div class="params-strip">
            <strong>Parámetros de Balance Predictivo aplicados:</strong>
            Jubilación ${config.tasaJubilacion}% · Prejubilados ${config.tasaPrejubilacion}% ·
            No Pertinentes ${config.tasaReemplazoNoPert}% (${config.reemplazarMedia ? 'incluye Media' : 'Baja + Sin Pert.'}) ·
            Absorción BTH ${config.pctAbsorcionBth}% · Titulación ESFM ${config.factorTit}% (${config.tipoAsignacionEgresados === 'local' ? 'Sede Física' : 'Radicación Real'}) ·
            ARIMA ${config.aplicarArima ? 'Activo' : 'Inactivo'} · Umbral convocatoria ≥ ${minEstudiantes} est. (2022–2026).
          </div>

          <div class="kpi-row">
            <div class="kpi">
              <span>ESFM / UA</span>
              <strong>${fmt(depto.esfms.length)}</strong>
            </div>
            <div class="kpi">
              <span>Esp. con Plazas</span>
              <strong>${fmt(totalEspConPlazas)}</strong>
            </div>
            <div class="kpi">
              <span>Nuevas Habilitaciones</span>
              <strong>${fmt(totalNuevasHab)}</strong>
            </div>
            <div class="kpi highlight">
              <span>Total Plazas Habilitadas</span>
              <strong>${fmt(totalPlazasDepto)}</strong>
            </div>
            <div class="kpi highlight">
              <span>Cupo Total Postulantes</span>
              <strong>${fmt(totalCupoEst)}</strong>
            </div>
          </div>

          <p class="acta-intro">
            En conformidad con el diagnóstico territorial de demanda docente proyectada al <strong>${config.anioCorte}</strong> y el historial de convocatorias 2022–2026, se deja constancia de la distribución de plazas y habilitación de especialidades para el departamento de <strong>${escapeHtml(depto.departamento)}</strong>:
          </p>

          ${esfmsHtml}
          ${pendientesHtml}

          <div class="signatures">
            <div class="sig">
              <div class="sig-line"></div>
              <strong>Dirección General de Formación de Maestros</strong>
              <span>Ministerio de Educación — DGFM</span>
            </div>
            <div class="sig">
              <div class="sig-line"></div>
              <strong>Dirección Departamental / Subdirección</strong>
              <span>${escapeHtml(depto.departamento)}</span>
            </div>
            <div class="sig">
              <div class="sig-line"></div>
              <strong>Responsable Técnico de Planificación</strong>
              <span>Balance Predictivo ESFM</span>
            </div>
          </div>

          <div class="footer">
            <span>Sistema Integrado de Planificación ESFM · Ministerio de Educación</span>
            <span>Acta Departamental — ${escapeHtml(depto.departamento)}</span>
          </div>
        </section>
      `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Acta Departamental de Habilitación de Plazas ESFM</title>
      <style>
        @page { size: letter portrait; margin: 14mm 14mm 16mm 14mm; }
        * { box-sizing: border-box; }
        body {
          font-family: 'Segoe UI', Roboto, Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 0;
          font-size: 9pt;
          line-height: 1.35;
        }
        .page-break { page-break-before: always; }
        .header-inst {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          border-bottom: 2.5px solid #0f2942;
          padding-bottom: 8px;
          margin-bottom: 8px;
        }
        .eyebrow { font-size: 7.5pt; font-weight: 800; color: #937527; letter-spacing: 0.6px; }
        h1 { font-size: 13pt; font-weight: 900; color: #0f2942; margin: 2px 0; }
        .sub { font-size: 9pt; color: #334155; }
        .date-box {
          background: #faf5e8;
          border: 1px solid #c9a751;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 8pt;
          min-width: 170px;
        }
        .params-strip {
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 7.5pt;
          color: #334155;
          margin-bottom: 10px;
        }
        .kpi-row {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 8px;
          margin-bottom: 10px;
        }
        .kpi {
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          padding: 6px 8px;
          background: #ffffff;
        }
        .kpi.highlight {
          background: #0f2942;
          color: #ffffff;
          border-color: #0f2942;
        }
        .kpi span { display: block; font-size: 7pt; text-transform: uppercase; font-weight: 700; opacity: 0.8; }
        .kpi strong { display: block; font-size: 12pt; font-weight: 900; margin-top: 2px; }
        .kpi.highlight strong { color: #f3dfb0; }
        .acta-intro { font-size: 8.5pt; margin: 0 0 10px 0; color: #1e293b; }
        .esfm-block {
          margin-bottom: 10px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          overflow: hidden;
          page-break-inside: avoid;
        }
        .esfm-header {
          background: #e2e8f0;
          padding: 5px 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 8.5pt;
          color: #0f2942;
        }
        .esfm-sub { font-weight: 500; color: #475569; margin-left: 6px; font-size: 7.5pt; }
        .esfm-total { font-size: 8pt; }
        table { width: 100%; border-collapse: collapse; }
        thead th {
          background: #0f2942;
          color: #ffffff;
          font-size: 7.5pt;
          text-transform: uppercase;
          padding: 4px 6px;
          text-align: left;
        }
        tbody td {
          padding: 4px 6px;
          border-top: 1px solid #e2e8f0;
          font-size: 8pt;
        }
        .badge-nueva {
          display: inline-block;
          background: #fef3c7;
          color: #92400e;
          border: 1px solid #f59e0b;
          border-radius: 4px;
          padding: 1px 5px;
          font-size: 6.8pt;
          font-weight: 800;
        }
        .obs-box {
          margin-top: 10px;
          padding: 8px 10px;
          background: #fffbeb;
          border: 1px solid #f59e0b;
          border-radius: 6px;
          font-size: 8pt;
          color: #78350f;
          page-break-inside: avoid;
        }
        .obs-box ul { margin: 4px 0 0 18px; padding: 0; }
        .signatures {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 18px;
          margin-top: 26px;
          page-break-inside: avoid;
        }
        .sig { text-align: center; font-size: 7.5pt; }
        .sig-line { border-top: 1px solid #334155; margin-bottom: 5px; height: 24px; }
        .sig strong { display: block; color: #0f2942; }
        .sig span { color: #64748b; }
        .footer {
          margin-top: 14px;
          padding-top: 6px;
          border-top: 1px solid #cbd5e1;
          display: flex;
          justify-content: space-between;
          font-size: 7pt;
          color: #64748b;
        }
      </style>
    </head>
    <body>
      ${sectionsHtml}
      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `;

  const ventana = window.open('', '_blank', 'width=1100,height=850');
  if (ventana) {
    ventana.document.write(html);
    ventana.document.close();
  }
}
