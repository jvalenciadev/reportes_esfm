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
    totDeficitSie: number;
    totJub: number;
    totPrejub: number;
    totNoPert: number;
    totBth: number;
    totEgresados: number;
    arimaPorNivel?: {
      inicial: number;
      primaria: number;
      secundaria: number;
      promedio: number;
    };
  };
  esfms: Array<{
    esfm: string;
    totalPlazas: number;
    techoInfo?: { techo: number; cubierta: number; libre: number } | null;
    especialidades: ActaEspecialidadRow[];
  }>;
  pendientesSinEsfm: BalanceDeptoEspItem[];
  resumenLimite?: {
    brechaDocentes: number;
    totalRequerido2031: number;
    limite2027: number | null;
    faltantesSiguientes: number;
    techoDepto?: { techo: number; cubierta: number; libre: number } | null;
  };
  reqDepto2027?: {
    totalExcel: number;
    enEsfm: number;
    fueraDeEsfm: Array<{ especialidad: string; plazas: number }>;
    otros: Array<{ especialidad: string; total: number }>;
  };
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

    const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')}%`;
    const arimaNiv = depto.totalesBalance.arimaPorNivel;
    const arimaTxt = !config.aplicarArima
      ? 'Inactivo (0%)'
      : arimaNiv
        ? `Inicial: ${fmtPct(arimaNiv.inicial)} | Primaria: ${fmtPct(arimaNiv.primaria)}\nSec./Téc.: ${fmtPct(arimaNiv.secundaria)} | Prom./Esp.: ${fmtPct(arimaNiv.promedio)}`
        : 'Activo';

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      tableWidth: contentWidth,
      theme: 'grid',
      styles: {
        fontSize: 7.1,
        cellPadding: 1.5,
        halign: 'center',
        valign: 'middle',
        overflow: 'linebreak',
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.7 },
      columnStyles: {
        0: { cellWidth: 34 },
        1: { cellWidth: 28 },
        2: { cellWidth: 30 },
        3: { cellWidth: 30 },
        4: { cellWidth: 30 },
        5: { cellWidth: contentWidth - 152 },
      },
      head: [['Déficit SIE (Aula)', 'Absorción BTH', 'Jubilación', 'Prejub. (26–31)', 'No Pertinentes', 'Titulación ESFM']],
      body: [[
        `${fmt(depto.totalesBalance.totDeficitSie + depto.totalesBalance.totBth)} ítems\n(${fmt(depto.totalesBalance.totDeficitSie)} + ${fmt(depto.totalesBalance.totBth)} BTH)`,
        `${config.pctAbsorcionBth}%\n(${fmt(depto.totalesBalance.totBth)} ítems)`,
        `${config.tasaJubilacion}%\n(${fmt(depto.totalesBalance.totJub)} doc.)`,
        `${config.tasaPrejubilacion}%\n(${fmt(depto.totalesBalance.totPrejub)} doc.)`,
        `${config.tasaReemplazoNoPert}%\n(${fmt(depto.totalesBalance.totNoPert)} doc.)`,
        `${config.factorTit}%\n(${fmt(depto.totalesBalance.totEgresados)} tit.)`,
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 12) + 1.5;

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      tableWidth: contentWidth,
      theme: 'grid',
      styles: {
        fontSize: 7.1,
        cellPadding: 1.5,
        halign: 'center',
        valign: 'middle',
        overflow: 'linebreak',
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: [241, 245, 249], textColor: NAVY, fontStyle: 'bold', fontSize: 6.8 },
      columnStyles: {
        0: { cellWidth: 42 },
        1: { cellWidth: 106 },
        2: { cellWidth: contentWidth - 148 },
      },
      head: [['Asignación Egresados', `Ajuste Demográfico ARIMA por Nivel (2026–${config.anioCorte})`, 'Plazas por Paralelo']],
      body: [[
        config.tipoAsignacionEgresados === 'local' ? 'Sede Física' : 'Radicación Real',
        arimaTxt,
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
      head: [['ESFM / UA', 'Esp. con Oferta', 'Esp. Nuevas', 'Paralelos 2027', 'Plazas 2027 (Est.)']],
      body: [[
        fmt(depto.esfms.length),
        fmt(totalEspConPlazas),
        fmt(totalNuevasHab),
        fmt(totalPlazasDepto),
        fmt(totalCupoEst),
      ]],
    });

    y = (doc.lastAutoTable?.finalY ?? y + 14) + 2;

    if (depto.resumenLimite) {
      const rl = depto.resumenLimite;
      const techoTxt = rl.techoDepto
        ? `${fmt(rl.techoDepto.libre)} ítems libres\n(${fmt(rl.techoDepto.techo)} techo - ${fmt(rl.techoDepto.cubierta)} ocup.)`
        : '—';
      const req2027Txt = depto.reqDepto2027
        ? depto.reqDepto2027.enEsfm === depto.reqDepto2027.totalExcel
          ? `${fmt(depto.reqDepto2027.totalExcel)} pl.\n(100% en ESFM)`
          : `${fmt(depto.reqDepto2027.totalExcel)} pl. Excel\n(${fmt(depto.reqDepto2027.enEsfm)} ESFM / ${fmt(depto.reqDepto2027.totalExcel - depto.reqDepto2027.enEsfm)} s/ESFM)`
        : '—';
      autoTable(doc, {
        startY: y,
        margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
        tableWidth: contentWidth,
        theme: 'grid',
        styles: {
          fontSize: 7.3,
          cellPadding: 1.8,
          halign: 'center',
          valign: 'middle',
          overflow: 'linebreak',
          fontStyle: 'bold',
          textColor: [15, 23, 42],
          fillColor: false as unknown as [number, number, number],
        },
        headStyles: { fillColor: [241, 245, 249], textColor: NAVY, fontStyle: 'bold', fontSize: 6.7 },
        columnStyles: {
          0: { cellWidth: 25 },
          1: { cellWidth: 29 },
          2: { cellWidth: 40 },
          3: { cellWidth: 29 },
          4: { cellWidth: 29 },
          5: { cellWidth: contentWidth - 152 },
        },
        head: [['Déficit Doc. 2031', 'Meta Total 2031', 'Techo Ítems Depto', 'Tope Admisión 2027', 'Pendiente 2028–2031', 'Req. Depto 2027']],
        body: [[
          `+${fmt(rl.brechaDocentes)} doc.`,
          `${fmt(rl.totalRequerido2031)} par.\n(${fmt(rl.totalRequerido2031 * config.cupoPorPlaza)} pl.)`,
          techoTxt,
          rl.limite2027 !== null ? `${fmt(rl.limite2027)} par.\n(${fmt(rl.limite2027 * config.cupoPorPlaza)} pl.)` : 'Sin tope\n(100%)',
          `${fmt(rl.faltantesSiguientes)} par.\n(${fmt(rl.faltantesSiguientes * config.cupoPorPlaza)} pl.)`,
          req2027Txt,
        ]],
      });
      y = (doc.lastAutoTable?.finalY ?? y + 12) + 2.5;

      if (rl.faltantesSiguientes > 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(120, 53, 15);
        doc.text(
          `Nota: De la meta total proyectada al ${config.anioCorte} (${fmt(rl.totalRequerido2031)} paralelos), se priorizan ${fmt(rl.limite2027 ?? rl.totalRequerido2031)} paralelos para la gestión 2027; los ${fmt(rl.faltantesSiguientes)} paralelos (${fmt(rl.faltantesSiguientes * config.cupoPorPlaza)} plazas) restantes quedan programados para cobertura gradual entre 2028 y ${config.anioCorte}.`,
          marginX,
          y,
          { maxWidth: contentWidth }
        );
        y += 7;
      }
    } else {
      y += 3;
    }

    // ── 2B. Resumen por ESFM (Techo, Ocupados, Libres vs Requeridos) ───────
    y = ensureSpace(y, 24);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text('2B. CAPACIDAD PRESUPUESTARIA Y REQUERIMIENTO POR ESFM / UA', marginX, y);
    y += 1.8;

    let sumTecho = 0;
    let sumOcup = 0;
    let sumLibre = 0;
    let sumReq = 0;

    const esfmResumenRows = depto.esfms.map((ef) => {
      const t = ef.techoInfo?.techo ?? 0;
      const o = ef.techoInfo?.cubierta ?? 0;
      const l = ef.techoInfo?.libre ?? 0;
      const req = ef.totalPlazas;
      const saldo = ef.techoInfo ? l - req : 0;
      if (ef.techoInfo) {
        sumTecho += t;
        sumOcup += o;
        sumLibre += l;
      }
      sumReq += req;
      return [
        ef.esfm,
        ef.techoInfo ? fmt(t) : '—',
        ef.techoInfo ? fmt(o) : '—',
        ef.techoInfo ? fmt(l) : '—',
        fmt(req),
        fmt(req * config.cupoPorPlaza),
        ef.techoInfo ? (saldo >= 0 ? `${fmt(saldo)} libre` : `Excede +${fmt(Math.abs(saldo))}`) : '—',
      ];
    });

    const sumSaldo = sumLibre - sumReq;
    esfmResumenRows.push([
      'TOTAL DEPARTAMENTAL',
      fmt(sumTecho),
      fmt(sumOcup),
      fmt(sumLibre),
      fmt(sumReq),
      fmt(sumReq * config.cupoPorPlaza),
      sumSaldo >= 0 ? `${fmt(sumSaldo)} libre` : `Excede +${fmt(Math.abs(sumSaldo))}`,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.1,
        cellPadding: 1.4,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        fillColor: false as unknown as [number, number, number],
      },
      headStyles: { fillColor: NAVY, textColor: [243, 223, 176], fontStyle: 'bold', fontSize: 6.9 },
      head: [['ESFM / UA', 'Techo', 'Ocup.', 'Libres', 'Req. 2027', 'Plazas (Est.)', 'Saldo Libre']],
      body: esfmResumenRows,
      columnStyles: {
        1: { halign: 'center', cellWidth: 13 },
        2: { halign: 'center', cellWidth: 13 },
        3: { halign: 'center', cellWidth: 13, fontStyle: 'bold' },
        4: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
        5: { halign: 'right', cellWidth: 18 },
        6: { halign: 'center', cellWidth: 22, fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.row.index === esfmResumenRows.length - 1) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = [226, 232, 240];
        }
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 18) + 4.5;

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
      const techoHeaderTxt = esfm.techoInfo
        ? `Techo: ${fmt(esfm.techoInfo.techo)} · Ocup: ${fmt(esfm.techoInfo.cubierta)} · Libre: ${fmt(esfm.techoInfo.libre)}  |  `
        : '';
      doc.text(
        `${techoHeaderTxt}${fmt(esfm.totalPlazas)} ${esfm.totalPlazas === 1 ? 'paralelo' : 'paralelos'} · ${fmt(esfm.totalPlazas * config.cupoPorPlaza)} plazas`,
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
