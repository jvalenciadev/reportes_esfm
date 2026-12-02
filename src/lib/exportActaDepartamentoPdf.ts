import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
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

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const NAVY: [number, number, number] = [15, 41, 66];
const GOLD: [number, number, number] = [201, 167, 81];
const CREAM: [number, number, number] = [250, 245, 232];
const SLATE_TEXT: [number, number, number] = [51, 65, 85];

export function exportActaDepartamentoPdf(params: ExportActaParams): void {
  const { departamentos, config, minEstudiantes } = params;
  if (departamentos.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const fmt = (n: number) => n.toLocaleString('es-BO');
  const rangoAnios = config.anioCorte === 2027 ? '2027' : `2027–${config.anioCorte}`;

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageHeight - 18) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  departamentos.forEach((depto, deptoIdx) => {
    if (deptoIdx > 0) doc.addPage();

    let y = 14;

    // ── Encabezado Institucional ───────────────────────────────────────────
    doc.setFillColor(...NAVY);
    doc.roundedRect(marginX, y, contentWidth, 24, 2, 2, 'F');
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.7);
    doc.line(marginX, y + 24, pageWidth - marginX, y + 24);

    doc.setTextColor(243, 223, 176);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('ESTADO PLURINACIONAL DE BOLIVIA · MINISTERIO DE EDUCACIÓN · DGFM', marginX + 4, y + 6);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12);
    doc.text('ACTA TÉCNICA DE HABILITACIÓN DE PLAZAS ESFM / UA', marginX + 4, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Departamento: ${depto.departamento}   |   Horizonte: ${rangoAnios}   |   Fecha: ${fechaHoy}`, marginX + 4, y + 19.5);

    y += 29;

    // ── Sección 1: Configuración Aplicada desde Balance Predictivo ─────────
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('1. PARÁMETROS Y PORCENTAJES CONFIGURADOS EN BALANCE PREDICTIVO', marginX, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [15, 23, 42], lineColor: [203, 213, 225] },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      head: [['Variable Configurada en Balance Predictivo', 'Valor / Porcentaje', 'Variable / Criterio Territorial', 'Valor / Porcentaje']],
      body: [
        [
          'Candidatos a Jubilación (60+ años)',
          `${config.tasaJubilacion}%`,
          'Factor de Titulación ESFM',
          `${config.factorTit}% (${rangoAnios})`,
        ],
        [
          'Docentes Prejubilados (2026–2031)',
          `${config.tasaPrejubilacion}%`,
          'Asignación de Egresados',
          config.tipoAsignacionEgresados === 'local' ? '2. Sede Física (Local)' : '1. Radicación Real (Retorno)',
        ],
        [
          'Sustitución No Pertinentes',
          `${config.tasaReemplazoNoPert}% (${config.reemplazarMedia ? 'Incluye Media A' : 'Solo Baja + Sin Pert.'})`,
          'Ajuste Demográfico (INE + ARIMA)',
          config.aplicarArima ? 'Activo (Por Nivel y Depto)' : 'Inactivo (0%)',
        ],
        [
          'Absorción Carga Horaria BTH',
          `${config.pctAbsorcionBth}% (de 88.063 hrs)`,
          'Cupo por Plaza / Paralelo ESFM',
          `${config.cupoPorPlaza} estudiantes / plaza`,
        ],
        [
          'Horizonte Proyección Titulación',
          `Hasta ${config.anioCorte}`,
          'Umbral Convocatoria Histórica (2022–2026)',
          `>= ${minEstudiantes} estudiantes en 1° Año`,
        ],
      ],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 30) + 5;

    // ── Sección 2: Resumen Departamental ───────────────────────────────────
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

    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`2. RESUMEN EJECUTIVO — ${depto.departamento}`, marginX, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, halign: 'center', fontStyle: 'bold', textColor: [15, 23, 42] },
      headStyles: { fillColor: CREAM, textColor: NAVY, fontStyle: 'bold', fontSize: 7.2 },
      head: [['ESFM / UA', 'Esp. con Plazas', 'Nuevas Habilitaciones', 'Total Plazas Habilitadas', 'Cupo Total Postulantes']],
      body: [[
        fmt(depto.esfms.length),
        fmt(totalEspConPlazas),
        fmt(totalNuevasHab),
        `${fmt(totalPlazasDepto)} ${totalPlazasDepto === 1 ? 'plaza' : 'plazas'}`,
        `${fmt(totalCupoEst)} estudiantes`,
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 16) + 5;

    // ── Sección 3: Detalle por ESFM / UA ───────────────────────────────────
    y = ensureSpace(y, 20);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('3. DETALLE DE HABILITACIÓN DE ESPECIALIDADES Y PLAZAS POR ESFM / UA', marginX, y);
    y += 2;

    doc.setTextColor(...SLATE_TEXT);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const introLines = doc.splitTextToSize(
      `En conformidad con los parámetros configurados en el Balance Predictivo al ${config.anioCorte} y el historial de convocatorias 2022–2026, se deja constancia de las plazas habilitadas por ESFM/UA en el departamento de ${depto.departamento}:`,
      contentWidth
    );
    doc.text(introLines, marginX, y + 2);
    y += introLines.length * 3.5 + 3;

    depto.esfms.forEach((esfm) => {
      const activas = esfm.especialidades.filter((x) => x.plazasAsignadas > 0 || x.esNuevaHabilitacion);
      const lista = activas.length > 0 ? activas : esfm.especialidades;

      y = ensureSpace(y, 22);

      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, y, contentWidth, 6.5, 'F');
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(esfm.esfm, marginX + 2.5, y + 4.4);

      const totalLabel = `Total: ${fmt(esfm.totalPlazas)} ${esfm.totalPlazas === 1 ? 'plaza' : 'plazas'} (${fmt(esfm.totalPlazas * config.cupoPorPlaza)} est.)`;
      doc.text(totalLabel, pageWidth - marginX - 2.5, y + 4.4, { align: 'right' });
      y += 7;

      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: { fontSize: 7.3, cellPadding: 1.6, textColor: [15, 23, 42], lineColor: [203, 213, 225] },
        headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        head: [['#', 'Especialidad', 'Nivel', 'Historial / Estado', 'Brecha Depto', 'Plazas ESFM', `Cupo (${config.cupoPorPlaza}/u)`]],
        body: lista.map((esp, idx) => [
          String(idx + 1),
          esp.especialidad,
          esp.nivelLabel,
          esp.esNuevaHabilitacion ? 'NUEVA HABILITACIÓN' : `${esp.convocatoriasCount} conv. (2022–2026)`,
          esp.brechaNeta > 0 ? `+${fmt(esp.brechaNeta)}` : `Cubierta (${fmt(esp.brechaNeta)})`,
          `${fmt(esp.plazasAsignadas)} ${esp.plazasAsignadas === 1 ? 'plaza' : 'plazas'}`,
          `${fmt(esp.plazasAsignadas * config.cupoPorPlaza)} est.`,
        ]),
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          2: { cellWidth: 20 },
          3: { halign: 'center', cellWidth: 32 },
          4: { halign: 'center', cellWidth: 24 },
          5: { halign: 'center', cellWidth: 22, fontStyle: 'bold' },
          6: { halign: 'right', cellWidth: 22 },
        },
      });

      y = (doc.lastAutoTable?.finalY ?? y + 12) + 4;
    });

    // ── Sección 4: Observaciones Pendientes ────────────────────────────────
    if (depto.pendientesSinEsfm.length > 0) {
      y = ensureSpace(y, 20);
      doc.setTextColor(146, 64, 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(`4. OBSERVACIONES — ESPECIALIDADES CON DÉFICIT SIN ESFM ASIGNADA (${depto.departamento})`, marginX, y);
      y += 2;

      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        theme: 'grid',
        styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [120, 53, 15], fillColor: [255, 251, 235], lineColor: [245, 158, 11] },
        headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.2 },
        head: [['Especialidad Pendiente', 'Déficit Proyectado', 'Plazas Requeridas']],
        body: depto.pendientesSinEsfm.map((p) => [
          p.especialidad,
          `+${fmt(p.brechaNeta)} maestros`,
          `${fmt(p.plazasRequeridas)} ${p.plazasRequeridas === 1 ? 'plaza' : 'plazas'}`,
        ]),
      });

      y = (doc.lastAutoTable?.finalY ?? y + 14) + 5;
    }

    // ── Sección 5: Firmas de Conformidad ───────────────────────────────────
    y = ensureSpace(y, 32);
    y += 10;
    const sigWidth = (contentWidth - 16) / 3;
    const firmas = [
      ['Dirección General de Formación de Maestros', 'Ministerio de Educación — DGFM'],
      ['Dirección Departamental / Subdirección', depto.departamento],
      ['Responsable Técnico de Planificación', 'Balance Predictivo ESFM'],
    ];

    firmas.forEach(([titulo, subtitulo], idx) => {
      const sx = marginX + idx * (sigWidth + 8);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.4);
      doc.line(sx, y, sx + sigWidth, y);
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(titulo, sx + sigWidth / 2, y + 4.5, { align: 'center' });
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(subtitulo, sx + sigWidth / 2, y + 8.5, { align: 'center' });
    });
  });

  // Numeración de páginas en pie de página
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('Sistema Integrado de Planificación ESFM · Ministerio de Educación · DGFM', marginX, pageHeight - 8);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  const fileName =
    departamentos.length === 1
      ? `Acta_ESFM_${departamentos[0].departamento.replace(/\s+/g, '_')}_${config.anioCorte}.pdf`
      : `Actas_Departamentales_ESFM_${config.anioCorte}.pdf`;

  doc.save(fileName);
}
