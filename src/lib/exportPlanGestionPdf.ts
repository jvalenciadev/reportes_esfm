import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CriterioEstado, EsfmCriteriosEval, PlanAnioKey } from '@/app/api/plan-plazas/route';

export interface PlanGestionPdfRow {
  departamento?: string;
  especialidad: string;
  necesidadNeta2031: number;
  plazasAnio: number;
  esfms: Array<{
    esfmName: string;
    puntaje: string;
    detalleCriterios: string;
    criteriosValores?: [string, string, string, string, string];
  }>;
}

export interface ExportPlanGestionParams {
  anio: PlanAnioKey;
  territorioEtiqueta: string;
  cupoPorPlaza: number;
  rows: PlanGestionPdfRow[];
}

const CRITERIOS_LABELS: ReadonlyArray<{ key: string; short: string }> = [
  { key: '1', short: '1. Continuidad' },
  { key: '2', short: '2. Naturaleza' },
  { key: '3', short: '3. Equipamiento' },
  { key: '4', short: '4. Infraestructura' },
  { key: '5', short: '5. Techo/Items' },
];

export function formatCriteriosDetallePdf(ev?: EsfmCriteriosEval): {
  puntaje: string;
  detalle: string;
  criteriosValores: [string, string, string, string, string];
} {
  if (!ev) {
    return {
      puntaje: 'Sin eval.',
      detalle: 'Pendiente de evaluacion',
      criteriosValores: ['Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.'],
    };
  }
  let cumple = 0;
  let aplicables = 0;
  const parts: string[] = [];
  const valores: string[] = [];

  for (const c of CRITERIOS_LABELS) {
    const st: CriterioEstado = ev[c.key] ?? 'no_aplica';
    if (st !== 'no_aplica') aplicables += 1;
    if (st === 'cumple') cumple += 1;
    const lbl =
      st === 'cumple'
        ? 'Cumple'
        : st === 'no_cumple'
          ? 'No cumple'
          : st === 'pendiente'
            ? 'Pendiente'
            : 'N/A';
    parts.push(`${c.short}: ${lbl}`);
    valores.push(lbl);
  }

  return {
    puntaje: aplicables > 0 ? `${cumple}/${aplicables}` : 'N/A',
    detalle: parts.join(' | '),
    criteriosValores: [valores[0], valores[1], valores[2], valores[3], valores[4]],
  };
}

export function exportPlanGestionPdf(params: ExportPlanGestionParams): void {
  const { anio, territorioEtiqueta, cupoPorPlaza, rows } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const fmt = (n: number) => n.toLocaleString('es-BO');
  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // Encabezado institucional
  doc.setFillColor(15, 41, 66);
  doc.rect(marginX, 12, contentWidth, 16, 'F');
  doc.setDrawColor(201, 167, 81);
  doc.setLineWidth(0.7);
  doc.line(marginX, 28, marginX + contentWidth, 28);

  doc.setTextColor(241, 208, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('MINISTERIO DE EDUCACION · DGFM BOLIVIA', marginX + 4, 17.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11.5);
  doc.text(`PLAN DE ADMISION ESFM - GESTION ${anio} (${territorioEtiqueta})`, marginX + 4, 23.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Fecha: ${fechaHoy} | ${cupoPorPlaza} est./paralelo`, marginX + contentWidth - 4, 23.5, {
    align: 'right',
  });

  // Resumen rapido
  const totalPlazasAnio = rows.reduce((s, r) => s + r.plazasAnio, 0);
  const totalEsfmsAsignadas = rows.reduce((s, r) => s + r.esfms.length, 0);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `Especialidades con asignacion en ${anio}: ${fmt(rows.length)}   |   Total plazas ${anio}: ${fmt(totalPlazasAnio)}   |   ESFM asignadas: ${fmt(totalEsfmsAsignadas)}`,
    marginX,
    34
  );

  let y = 39;

  if (rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `No existen especialidades con asignacion de plazas (> 0) para la gestion ${anio}.`,
      marginX,
      y + 4
    );
    const slug = territorioEtiqueta.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    doc.save(`plan_admision_${anio}_${slug}.pdf`);
    return;
  }

  // Agrupar y ordenar por departamento
  const grouped = new Map<string, PlanGestionPdfRow[]>();
  for (const r of rows) {
    const dep = r.departamento || territorioEtiqueta;
    const list = grouped.get(dep) ?? [];
    list.push(r);
    grouped.set(dep, list);
  }
  const sortedDeptos = Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));

  for (const [deptoName, deptoRows] of sortedDeptos) {
    deptoRows.sort((a, b) => a.especialidad.localeCompare(b.especialidad, 'es'));

    if (y + 26 > pageHeight - 14) {
      doc.addPage();
      y = 14;
    }

    const deptoPlazas = deptoRows.reduce((s, r) => s + r.plazasAnio, 0);
    const deptoEsfms = deptoRows.reduce((s, r) => s + r.esfms.length, 0);

    // Banda separadora de departamento
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, 6.5, 'FD');
    doc.setTextColor(15, 41, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`DEPARTAMENTO: ${deptoName}`, marginX + 3, y + 4.4);
    doc.setFontSize(7.8);
    doc.text(
      `Esp.: ${fmt(deptoRows.length)}  |  Plazas ${anio}: ${fmt(deptoPlazas)}  |  ESFM: ${fmt(deptoEsfms)}`,
      marginX + contentWidth - 3,
      y + 4.4,
      { align: 'right' }
    );
    y += 7.5;

    const bodyRows: Array<Array<string>> = [];
    deptoRows.forEach((r, idx) => {
      if (r.esfms.length === 0) {
        bodyRows.push([
          String(idx + 1),
          r.especialidad,
          fmt(r.necesidadNeta2031),
          fmt(r.plazasAnio),
          'Sin ESFM asignada',
          '-',
          'Sin evaluacion de criterios',
        ]);
        return;
      }

      r.esfms.forEach((ef, efIdx) => {
        bodyRows.push([
          efIdx === 0 ? String(idx + 1) : '',
          efIdx === 0 ? r.especialidad : '',
          efIdx === 0 ? fmt(r.necesidadNeta2031) : '',
          efIdx === 0 ? fmt(r.plazasAnio) : '',
          ef.esfmName,
          ef.puntaje,
          ef.detalleCriterios,
        ]);
      });
    });

    autoTable(doc, {
      startY: y,
      margin: { top: 14, bottom: 14, left: marginX, right: marginX },
      tableWidth: contentWidth,
      theme: 'grid',
      styles: {
        fontSize: 7.2,
        cellPadding: 1.7,
        valign: 'middle',
        overflow: 'linebreak',
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
      },
      headStyles: {
        fillColor: [15, 41, 66],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.1,
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 54, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 46, halign: 'left', fontStyle: 'bold' },
        5: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
        6: { cellWidth: contentWidth - 161, halign: 'left' },
      },
      head: [[
        'N°',
        'ESPECIALIDAD OFICIAL (SEP)',
        'NEC. 2031',
        `PLAZAS ${anio}`,
        'ESFM A ASIGNAR',
        'PUNTAJE',
        'CRITERIOS DE ASIGNACION (1-5)',
      ]],
      body: bodyRows,
      foot: [[
        '',
        `SUBTOTAL ${deptoName}`,
        '',
        fmt(deptoPlazas),
        `${fmt(deptoEsfms)} ESFM(s)`,
        '',
        '',
      ]],
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 41, 66],
        fontStyle: 'bold',
        fontSize: 7.4,
        halign: 'center',
      },
    });

    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
    y = (lastY ?? y + 20) + 5;
  }

  const slug = territorioEtiqueta.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`plan_admision_${anio}_${slug}.pdf`);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportPlanGestionExcel(params: ExportPlanGestionParams): void {
  const { anio, territorioEtiqueta, rows } = params;
  const headers = [
    'N°',
    'Territorio',
    'Especialidad Oficial (SEP)',
    'Necesidad Neta 2031',
    `Plazas ${anio}`,
    'ESFM a Asignar',
    'Puntaje',
    '1. Continuidad de la oferta formativa',
    '2. Naturaleza institucional',
    '3. Equipamiento especializado',
    '4. Capacidad de infraestructura',
    '5. Techo de planillas y disponibilidad de ítems',
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(';')];
  rows.forEach((r, idx) => {
    const depLabel = r.departamento || territorioEtiqueta;
    if (r.esfms.length === 0) {
      lines.push(
        [
          idx + 1,
          depLabel,
          r.especialidad,
          r.necesidadNeta2031,
          r.plazasAnio,
          'Sin ESFM asignada',
          '-',
          'Sin eval.',
          'Sin eval.',
          'Sin eval.',
          'Sin eval.',
          'Sin eval.',
        ]
          .map(escapeCsvCell)
          .join(';')
      );
      return;
    }

    r.esfms.forEach((ef, efIdx) => {
      const vals = ef.criteriosValores ?? ['Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.'];
      lines.push(
        [
          efIdx === 0 ? idx + 1 : '',
          depLabel,
          r.especialidad,
          efIdx === 0 ? r.necesidadNeta2031 : '',
          efIdx === 0 ? r.plazasAnio : '',
          ef.esfmName,
          ef.puntaje,
          vals[0],
          vals[1],
          vals[2],
          vals[3],
          vals[4],
        ]
          .map(escapeCsvCell)
          .join(';')
      );
    });
  });

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = territorioEtiqueta.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  a.href = url;
  a.download = `plan_admision_${anio}_${slug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
