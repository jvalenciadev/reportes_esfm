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
  totalesBalance: {
    totJub: number;
    totPrejub: number;
    totNoPert: number;
    totBth: number;
    totEgresados: number;
  };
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
const SLATE_TEXT: [number, number, number] = [51, 65, 85];

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Error leyendo fondo_doc.jpg'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportActaDepartamentoPdf(params: ExportActaParams): Promise<void> {
  const { departamentos, config, minEstudiantes } = params;
  if (departamentos.length === 0) return;

  const bgDataUrl = await loadImageAsDataUrl('/fondo_doc.jpg');

  // Carta (215.9 × 279.4 mm) — coincide con fondo_doc.jpg (2539×3307 px)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' }) as JsPdfWithAutoTable;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 37;
  const marginBottom = 30;
  const contentWidth = pageWidth - marginX * 2;
  const maxContentY = pageHeight - marginBottom;

  const drawBackground = () => {
    if (bgDataUrl) {
      doc.addImage(bgDataUrl, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
    }
  };

  drawBackground();
  doc.internal.events.subscribe('addPage', () => {
    drawBackground();
  });

  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const fmt = (n: number) => n.toLocaleString('es-BO');
  const rangoAnios = config.anioCorte === 2027 ? '2027' : `2027–${config.anioCorte}`;

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > maxContentY) {
      doc.addPage();
      return marginTop;
    }
    return currentY;
  };

  departamentos.forEach((depto, deptoIdx) => {
    if (deptoIdx > 0) doc.addPage();

    let y = marginTop;

    // ── Título Conciso ─────────────────────────────────────────────────────
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`ACTA DE HABILITACIÓN DE PARALELOS Y PLAZAS ESFM — ${depto.departamento}`, pageWidth / 2, y, { align: 'center' });
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(`DGFM · Horizonte ${rangoAnios} · ${config.cupoPorPlaza} plazas/paralelo · Fecha: ${fechaHoy}`, pageWidth / 2, y, {
      align: 'center',
    });
    y += 2.5;

    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 4.5;

    // ── 1. Parámetros Balance Predictivo (compacto) ────────────────────────
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('1. PARÁMETROS DE BALANCE PREDICTIVO', marginX, y);
    y += 1.8;

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.3,
        cellPadding: 1.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.1 },
      head: [['Jubilación', 'Prejub. (26–31)', 'No Pertinentes', 'Absorción BTH', 'Titulación ESFM']],
      body: [[
        `${config.tasaJubilacion}% (${fmt(depto.totalesBalance.totJub)} doc.)`,
        `${config.tasaPrejubilacion}% (${fmt(depto.totalesBalance.totPrejub)} doc.)`,
        `${config.tasaReemplazoNoPert}% (${fmt(depto.totalesBalance.totNoPert)} doc.)`,
        `${config.pctAbsorcionBth}% (${fmt(depto.totalesBalance.totBth)} ítems)`,
        `${config.factorTit}% (${fmt(depto.totalesBalance.totEgresados)} tit.)`,
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 12) + 1.5;

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.3,
        cellPadding: 1.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: [241, 245, 249], textColor: NAVY, fontStyle: 'bold', fontSize: 7.1 },
      head: [['Asignación Egresados', 'ARIMA (INE+ARIMA)', 'Plazas por Paralelo']],
      body: [[
        config.tipoAsignacionEgresados === 'local' ? 'Sede Física' : 'Radicación Real',
        config.aplicarArima ? 'Activo' : 'Inactivo',
        `${config.cupoPorPlaza} plazas`,
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 12) + 4.5;

    // ── 2. Resumen Departamental ───────────────────────────────────────────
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
    doc.setFontSize(8.5);
    doc.text(`2. RESUMEN — ${depto.departamento}`, marginX, y);
    y += 1.8;

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 1.8,
        halign: 'center',
        fontStyle: 'bold',
        textColor: [15, 23, 42],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: NAVY, textColor: [243, 223, 176], fontStyle: 'bold', fontSize: 7.1 },
      head: [['ESFM / UA', 'Esp. con Paralelos', 'Nuevas', 'Total Paralelos', 'Total Plazas (Est.)']],
      body: [[
        fmt(depto.esfms.length),
        fmt(totalEspConPlazas),
        fmt(totalNuevasHab),
        fmt(totalPlazasDepto),
        fmt(totalCupoEst),
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 14) + 5;

    // ── 3. Paralelos y Plazas por ESFM / UA ─────────────────────────────────
    y = ensureSpace(y, 18);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('3. PARALELOS Y PLAZAS HABILITADAS POR ESFM / UA', marginX, y);
    y += 3;

    depto.esfms.forEach((esfm) => {
      const activas = esfm.especialidades.filter((x) => x.plazasAsignadas > 0 || x.esNuevaHabilitacion);
      const lista = activas.length > 0 ? activas : esfm.especialidades;

      y = ensureSpace(y, 20);

      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, y, contentWidth, 6, 'F');
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.text(esfm.esfm, marginX + 2.5, y + 4.1);
      doc.text(
        `${fmt(esfm.totalPlazas)} ${esfm.totalPlazas === 1 ? 'paralelo' : 'paralelos'} · ${fmt(esfm.totalPlazas * config.cupoPorPlaza)} plazas`,
        pageWidth - marginX - 2.5,
        y + 4.1,
        { align: 'right' }
      );
      y += 6.4;

      autoTable(doc, {
        startY: y,
        margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.4,
          cellPadding: 1.5,
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          fillColor: false as unknown as [number, number, number],
        },
        headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
        head: [['#', 'Especialidad', 'Nivel', 'Origen', 'Brecha Depto', 'Paralelos', 'Plazas (Est.)']],
        body: lista.map((esp, idx) => [
          String(idx + 1),
          esp.especialidad,
          esp.nivelLabel,
          esp.esNuevaHabilitacion ? 'NUEVA' : `${esp.convocatoriasCount} conv.`,
          esp.brechaNeta > 0 ? `+${fmt(esp.brechaNeta)}` : `Cub. (${fmt(esp.brechaNeta)})`,
          fmt(esp.plazasAsignadas),
          fmt(esp.plazasAsignadas * config.cupoPorPlaza),
        ]),
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          2: { cellWidth: 20 },
          3: { halign: 'center', cellWidth: 18 },
          4: { halign: 'center', cellWidth: 21 },
          5: { halign: 'center', cellWidth: 15, fontStyle: 'bold' },
          6: { halign: 'right', cellWidth: 20 },
        },
      });

      y = (doc.lastAutoTable?.finalY ?? y + 12) + 3.5;
    });

    // ── 4. Pendientes sin ESFM (si existen) ────────────────────────────────
    if (depto.pendientesSinEsfm.length > 0) {
      y = ensureSpace(y, 18);
      doc.setTextColor(146, 64, 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text('4. PENDIENTES DE SEDE ESFM', marginX, y);
      y += 1.8;

      autoTable(doc, {
        startY: y,
        margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
        theme: 'grid',
        styles: {
          fontSize: 7.3,
          cellPadding: 1.5,
          textColor: [120, 53, 15],
          lineColor: [245, 158, 11],
          fillColor: false as unknown as [number, number, number],
        },
        headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
        head: [['Especialidad', 'Déficit', 'Paralelos']],
        body: depto.pendientesSinEsfm.map((p) => [
          p.especialidad,
          `+${fmt(p.brechaNeta)}`,
          fmt(p.plazasRequeridas),
        ]),
      });

      y = (doc.lastAutoTable?.finalY ?? y + 12) + 4;
    }

    // ── 5. Firmas ──────────────────────────────────────────────────────────
    y = ensureSpace(y, 26);
    y += 10;
    const sigWidth = (contentWidth - 16) / 3;
    const firmas = [
      ['DGFM', 'Ministerio de Educación'],
      ['Dirección Departamental', depto.departamento],
      ['Planificación', 'Balance Predictivo'],
    ];

    firmas.forEach(([titulo, subtitulo], idx) => {
      const sx = marginX + idx * (sigWidth + 8);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.4);
      doc.line(sx, y, sx + sigWidth, y);
      doc.setTextColor(...NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.text(titulo, sx + sigWidth / 2, y + 4, { align: 'center' });
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text(subtitulo, sx + sigWidth / 2, y + 7.5, { align: 'center' });
    });
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth / 2, pageHeight - 18, { align: 'center' });
  }

  const fileName =
    departamentos.length === 1
      ? `Acta_ESFM_${departamentos[0].departamento.replace(/\s+/g, '_')}_${config.anioCorte}.pdf`
      : `Actas_Departamentales_ESFM_${config.anioCorte}.pdf`;

  doc.save(fileName);
}
