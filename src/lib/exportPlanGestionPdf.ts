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

export interface CentralizadorRow {
  especialidad: string;
  demandaBruta2031: number;
  egresados2031: number;
  excedenteDeptos2031: number;
  necesidadNeta2031: number;
  porDepto: Record<string, number>;
  totalAsignado: number;
  saldo: number;
}

export interface CentralizadorData {
  departamentos: Array<{ key: string; label: string }>;
  egresadosLabel?: string;
  rows: CentralizadorRow[];
}

export interface ExportPlanGestionParams {
  anio: PlanAnioKey;
  territorioEtiqueta: string;
  cupoPorPlaza: number;
  rows: PlanGestionPdfRow[];
  centralizador?: CentralizadorData;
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

function escapeXml(value: string | number): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlCell(value: string | number, styleId = 'Default', type?: 'String' | 'Number'): string {
  const inferredType = type ?? (typeof value === 'number' && Number.isFinite(value) ? 'Number' : 'String');
  return `<Cell ss:StyleID="${styleId}"><Data ss:Type="${inferredType}">${escapeXml(value)}</Data></Cell>`;
}

export function exportPlanGestionExcel(params: ExportPlanGestionParams): void {
  const { anio, territorioEtiqueta, rows, centralizador } = params;

  // ── Hoja 1: CENTRALIZADOR ────────────────────────────────────────────────
  let centralizadorSheetXml = '';
  if (centralizador && centralizador.departamentos.length > 0) {
    const deptos = centralizador.departamentos;
    const egrHeader = centralizador.egresadosLabel || '1. EJERCICIO DOCENTE (RETORNO A DEPTO)';
    const totBruta = centralizador.rows.reduce((s, r) => s + r.demandaBruta2031, 0);
    const totEgr = centralizador.rows.reduce((s, r) => s + r.egresados2031, 0);
    const totExcedente = centralizador.rows.reduce((s, r) => s + r.excedenteDeptos2031, 0);
    const totNeed = centralizador.rows.reduce((s, r) => s + Math.max(0, r.necesidadNeta2031), 0);
    const totPorDepto: Record<string, number> = {};
    for (const d of deptos) totPorDepto[d.key] = 0;
    let totAsig = 0;
    let totSaldo = 0;

    const dataRowsXml = centralizador.rows
      .map((r, idx) => {
        for (const d of deptos) {
          totPorDepto[d.key] += r.porDepto[d.key] ?? 0;
        }
        totAsig += r.totalAsignado;
        totSaldo += r.saldo;

        const saldoLabel =
          r.necesidadNeta2031 <= 0
            ? 'Cubierto'
            : r.saldo <= 0
              ? `Cubierto (${Math.abs(r.saldo)} ext.)`
              : `Faltan ${r.saldo}`;

        return `<Row>${[
          xmlCell(idx + 1, 'Center', 'Number'),
          xmlCell(r.especialidad, 'BoldLeft', 'String'),
          xmlCell(r.demandaBruta2031, 'Num', 'Number'),
          xmlCell(r.egresados2031, 'Num', 'Number'),
          xmlCell(r.excedenteDeptos2031, 'Num', 'Number'),
          xmlCell(r.necesidadNeta2031, 'Num', 'Number'),
          ...deptos.map((d) => xmlCell(r.porDepto[d.key] ?? 0, 'Num', 'Number')),
          xmlCell(r.totalAsignado, 'BoldNum', 'Number'),
          xmlCell(saldoLabel, r.saldo > 0 ? 'WarnCenter' : 'OkCenter', 'String'),
        ].join('')}</Row>`;
      })
      .join('');

    const headerCells = [
      xmlCell('N°', 'Header', 'String'),
      xmlCell('ESPECIALIDAD OFICIAL (SEP)', 'Header', 'String'),
      xmlCell('DEMANDA BRUTA (TOTAL NECESIDAD)', 'Header', 'String'),
      xmlCell(egrHeader, 'Header', 'String'),
      xmlCell('EXCEDENTE EN DEPTOS CUBIERTOS (NO SE RESTA)', 'Header', 'String'),
      xmlCell('NECESIDAD NETA 2031', 'Header', 'String'),
      ...deptos.map((d) => xmlCell(d.label, 'Header', 'String')),
      xmlCell(`TOTAL ASIGNADO (${anio})`, 'Header', 'String'),
      xmlCell('SALDO', 'Header', 'String'),
    ].join('');

    const totalRowCells = [
      xmlCell('', 'TotalRow', 'String'),
      xmlCell(`TOTAL FINAL APERTURA ${anio}`, 'TotalRow', 'String'),
      xmlCell(totBruta, 'TotalNum', 'Number'),
      xmlCell(totEgr, 'TotalNum', 'Number'),
      xmlCell(totExcedente, 'TotalNum', 'Number'),
      xmlCell(totNeed, 'TotalNum', 'Number'),
      ...deptos.map((d) => xmlCell(totPorDepto[d.key] ?? 0, 'TotalNum', 'Number')),
      xmlCell(totAsig, 'TotalNum', 'Number'),
      xmlCell(totSaldo === 0 ? 'Cubierto' : `Faltan ${totSaldo}`, 'TotalRow', 'String'),
    ].join('');

    centralizadorSheetXml = `
    <Worksheet ss:Name="CENTRALIZADOR">
      <Table>
        <Column ss:Width="34"/>
        <Column ss:Width="240"/>
        <Column ss:Width="115"/>
        <Column ss:Width="125"/>
        <Column ss:Width="125"/>
        <Column ss:Width="95"/>
        ${deptos.map(() => '<Column ss:Width="76"/>').join('')}
        <Column ss:Width="100"/>
        <Column ss:Width="95"/>
        <Row ss:Height="24">
          <Cell ss:MergeAcross="${deptos.length + 7}" ss:StyleID="Title"><Data ss:Type="String">CENTRALIZADOR NACIONAL - APERTURA DE PLAZAS ${anio} (${territorioEtiqueta})</Data></Cell>
        </Row>
        <Row ss:Height="28">${headerCells}</Row>
        ${dataRowsXml}
        <Row ss:Height="22">${totalRowCells}</Row>
        <Row ss:Height="20">
          <Cell ss:MergeAcross="${deptos.length + 7}" ss:StyleID="Default"><Data ss:Type="String">Nota: La Necesidad Neta 2031 Nacional suma unicamente los departamentos con deficit (&gt; 0). Los excedentes en departamentos cubiertos no se restan ni compensan el deficit de otros departamentos.</Data></Cell>
        </Row>
      </Table>
    </Worksheet>`;
  }

  // ── Hoja 2: DETALLE ESFM Y CRITERIOS ─────────────────────────────────────
  const detalleHeaders = [
    'N°',
    'Departamento',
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

  const sortedRows = [...rows].sort((a, b) => {
    const depCmp = (a.departamento || '').localeCompare(b.departamento || '', 'es');
    return depCmp !== 0 ? depCmp : a.especialidad.localeCompare(b.especialidad, 'es');
  });

  const detalleBodyXml = sortedRows
    .map((r, idx) => {
      const depLabel = r.departamento || territorioEtiqueta;
      if (r.esfms.length === 0) {
        return `<Row>${[
          xmlCell(idx + 1, 'Center', 'Number'),
          xmlCell(depLabel, 'BoldLeft', 'String'),
          xmlCell(r.especialidad, 'Default', 'String'),
          xmlCell(r.necesidadNeta2031, 'Num', 'Number'),
          xmlCell(r.plazasAnio, 'BoldNum', 'Number'),
          xmlCell('Sin ESFM asignada', 'Default', 'String'),
          xmlCell('-', 'Center', 'String'),
          xmlCell('Sin eval.', 'Center', 'String'),
          xmlCell('Sin eval.', 'Center', 'String'),
          xmlCell('Sin eval.', 'Center', 'String'),
          xmlCell('Sin eval.', 'Center', 'String'),
          xmlCell('Sin eval.', 'Center', 'String'),
        ].join('')}</Row>`;
      }

      return r.esfms
        .map((ef, efIdx) => {
          const vals = ef.criteriosValores ?? ['Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.', 'Sin eval.'];
          return `<Row>${[
            xmlCell(efIdx === 0 ? idx + 1 : '', 'Center', efIdx === 0 ? 'Number' : 'String'),
            xmlCell(depLabel, 'BoldLeft', 'String'),
            xmlCell(r.especialidad, 'Default', 'String'),
            xmlCell(efIdx === 0 ? r.necesidadNeta2031 : '', 'Num', efIdx === 0 ? 'Number' : 'String'),
            xmlCell(efIdx === 0 ? r.plazasAnio : '', 'BoldNum', efIdx === 0 ? 'Number' : 'String'),
            xmlCell(ef.esfmName, 'BoldLeft', 'String'),
            xmlCell(ef.puntaje, 'Center', 'String'),
            xmlCell(vals[0], 'Center', 'String'),
            xmlCell(vals[1], 'Center', 'String'),
            xmlCell(vals[2], 'Center', 'String'),
            xmlCell(vals[3], 'Center', 'String'),
            xmlCell(vals[4], 'Center', 'String'),
          ].join('')}</Row>`;
        })
        .join('');
    })
    .join('');

  const detalleSheetXml = `
  <Worksheet ss:Name="DETALLE_ESFM_CRITERIOS">
    <Table>
      <Column ss:Width="34"/>
      <Column ss:Width="105"/>
      <Column ss:Width="220"/>
      <Column ss:Width="90"/>
      <Column ss:Width="80"/>
      <Column ss:Width="175"/>
      <Column ss:Width="65"/>
      <Column ss:Width="115"/>
      <Column ss:Width="105"/>
      <Column ss:Width="110"/>
      <Column ss:Width="110"/>
      <Column ss:Width="125"/>
      <Row ss:Height="24">
        <Cell ss:MergeAcross="11" ss:StyleID="Title"><Data ss:Type="String">DETALLE DE ASIGNACION POR ESFM Y CRITERIOS - GESTION ${anio}</Data></Cell>
      </Row>
      <Row ss:Height="24">${detalleHeaders.map((h) => xmlCell(h, 'Header', 'String')).join('')}</Row>
      ${detalleBodyXml}
    </Table>
  </Worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default"><Alignment ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Size="10"/></Style>
    <Style ss:ID="Title"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Font ss:Bold="1" ss:Size="12" ss:Color="#FFFFFF"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Header"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#94A3B8"/></Borders><Font ss:Bold="1" ss:Size="10" ss:Color="#FFFFFF"/><Interior ss:Color="#163A5C" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Center"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Size="10"/></Style>
    <Style ss:ID="BoldLeft"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Bold="1" ss:Size="10"/></Style>
    <Style ss:ID="Num"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Size="10"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="BoldNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Bold="1" ss:Size="10" ss:Color="#0F2942"/><Interior ss:Color="#EEF2FF" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="OkCenter"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Bold="1" ss:Size="10" ss:Color="#065F46"/><Interior ss:Color="#D1FAE5" ss:Pattern="Solid"/></Style>
    <Style ss:ID="WarnCenter"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:Bold="1" ss:Size="10" ss:Color="#9A3412"/><Interior ss:Color="#FFEDD5" ss:Pattern="Solid"/></Style>
    <Style ss:ID="TotalRow"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:Bold="1" ss:Size="10" ss:Color="#F1D07C"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/></Style>
    <Style ss:ID="TotalNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:Bold="1" ss:Size="10" ss:Color="#FFFFFF"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
  </Styles>
  ${centralizadorSheetXml}
  ${detalleSheetXml}
</Workbook>`;

  const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = territorioEtiqueta.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  a.href = url;
  a.download = `plan_admision_${anio}_${slug}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
