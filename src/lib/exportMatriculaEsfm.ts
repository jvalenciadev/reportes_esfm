import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export type MatriculaVistaTipo =
  | 'departamento'
  | 'esfm'
  | 'especialidad'
  | 'completo';

export type MatriculaFormatoExport = 'excel' | 'pdf' | 'csv';

export interface AnioCountsExport {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
  total: number;
}

export interface EspNodeExport {
  especialidad: string;
  nivelLabel: string;
  anios: AnioCountsExport;
}

export interface EsfmNodeExport {
  esfm: string;
  anios: AnioCountsExport;
  especialidades: EspNodeExport[];
}

export interface DeptoNodeExport {
  departamento: string;
  anios: AnioCountsExport;
  esfms: EsfmNodeExport[];
  especialidadesCount: number;
}

export interface ExportMatriculaContext {
  deptosTree: DeptoNodeExport[];
  nationalTotals: AnioCountsExport;
  totalEsfms: number;
  totalEspecialidades: number;
  visibleAnios: (1 | 2 | 3 | 4 | 5)[];
  gestionLabel: string;
  anioFilterLabel: string;
  nivelFilterLabel: string;
  searchTerm?: string;
}

interface EspecialidadConsolidada {
  especialidad: string;
  nivelLabel: string;
  esfmCount: number;
  deptoCount: number;
  anios: AnioCountsExport;
}

const VISTA_META: Record<
  MatriculaVistaTipo,
  { titulo: string; subtitulo: string; sheetName: string; fileSlug: string }
> = {
  departamento: {
    titulo: 'RESUMEN DE MATRÍCULA POR DEPARTAMENTO',
    subtitulo: 'Distribución departamental de estudiantes habilitados por año de formación',
    sheetName: 'Por_Departamento',
    fileSlug: 'por_departamento',
  },
  esfm: {
    titulo: 'MATRÍCULA POR ESFM / UNIDAD ACADÉMICA',
    subtitulo: 'Desglose institucional por sede académica y año de formación (1º a 5º)',
    sheetName: 'Por_ESFM_UA',
    fileSlug: 'por_esfm_ua',
  },
  especialidad: {
    titulo: 'CONSOLIDADO NACIONAL POR ESPECIALIDAD',
    subtitulo: 'Matrícula agrupada por especialidad oficial, nivel educativo y cobertura de sedes',
    sheetName: 'Por_Especialidad',
    fileSlug: 'por_especialidad',
  },
  completo: {
    titulo: 'DESGLOSE COMPLETO: DEPTO → ESFM / UA → ESPECIALIDAD',
    subtitulo: 'Matriz granular completa por departamento, sede formadora, especialidad y año',
    sheetName: 'Desglose_Completo',
    fileSlug: 'desglose_completo',
  },
};

function fmtNum(n: number): string {
  return n.toLocaleString('es-BO');
}

function fmtPct(part: number, total: number): string {
  if (total <= 0) return '0.0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

function escapeXml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlCell(
  value: string | number,
  styleId: string,
  type: 'String' | 'Number' = 'String'
): string {
  return `<Cell ss:StyleID="${styleId}"><Data ss:Type="${type}">${escapeXml(value)}</Data></Cell>`;
}

function aggregateByEspecialidad(deptosTree: DeptoNodeExport[]): EspecialidadConsolidada[] {
  const map = new Map<
    string,
    {
      nivelLabel: string;
      esfms: Set<string>;
      deptos: Set<string>;
      anios: AnioCountsExport;
    }
  >();

  for (const d of deptosTree) {
    for (const e of d.esfms) {
      for (const s of e.especialidades) {
        let entry = map.get(s.especialidad);
        if (!entry) {
          entry = {
            nivelLabel: s.nivelLabel,
            esfms: new Set<string>(),
            deptos: new Set<string>(),
            anios: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 },
          };
          map.set(s.especialidad, entry);
        }
        entry.esfms.add(`${d.departamento}::${e.esfm}`);
        entry.deptos.add(d.departamento);
        for (const a of [1, 2, 3, 4, 5] as const) {
          entry.anios[a] += s.anios[a];
        }
        entry.anios.total += s.anios.total;
      }
    }
  }

  return Array.from(map.entries())
    .map(([especialidad, val]) => ({
      especialidad,
      nivelLabel: val.nivelLabel,
      esfmCount: val.esfms.size,
      deptoCount: val.deptos.size,
      anios: val.anios,
    }))
    .sort((a, b) => b.anios.total - a.anios.total);
}

function buildFilterSummary(ctx: ExportMatriculaContext): string {
  const parts = [
    `Gestión: ${ctx.gestionLabel}`,
    `Año que cursa: ${ctx.anioFilterLabel}`,
    `Nivel/Área: ${ctx.nivelFilterLabel}`,
  ];
  if (ctx.searchTerm?.trim()) {
    parts.push(`Filtro texto: "${ctx.searchTerm.trim()}"`);
  }
  return parts.join('  |  ');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. EXPORTACIÓN A EXCEL (.xls SpreadsheetML con estilos institucionales)
// ═══════════════════════════════════════════════════════════════════════════════

function buildWorksheetXml(
  vista: MatriculaVistaTipo,
  ctx: ExportMatriculaContext
): string {
  const meta = VISTA_META[vista];
  const anios = ctx.visibleAnios;
  const anioHeaders = anios.map((a) => `${a}º Año`);
  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const filterLine = `${buildFilterSummary(ctx)}  |  Emitido: ${fechaHoy}`;

  let columns: { width: number }[] = [];
  let headers: string[] = [];
  let bodyRowsXml = '';
  let totalRowCells: string[] = [];

  if (vista === 'departamento') {
    headers = ['Nº', 'Departamento', 'ESFMs / UA', 'Especialidades', ...anioHeaders, 'Total Matrícula', '% Nacional'];
    columns = [
      { width: 34 },
      { width: 145 },
      { width: 78 },
      { width: 85 },
      ...anios.map(() => ({ width: 72 })),
      { width: 95 },
      { width: 78 },
    ];

    bodyRowsXml = ctx.deptosTree
      .map((d, idx) => {
        const numStyle = idx % 2 === 1 ? 'ZebraNum' : 'Num';
        const pct = ctx.nationalTotals.total > 0 ? d.anios.total / ctx.nationalTotals.total : 0;
        return `<Row ss:Height="20">${[
          xmlCell(idx + 1, 'Center', 'Number'),
          xmlCell(d.departamento, 'BoldLeft', 'String'),
          xmlCell(d.esfms.length, numStyle, 'Number'),
          xmlCell(d.especialidadesCount, numStyle, 'Number'),
          ...anios.map((a) => xmlCell(d.anios[a], numStyle, 'Number')),
          xmlCell(d.anios.total, 'BoldNum', 'Number'),
          xmlCell(pct, 'Pct', 'Number'),
        ].join('')}</Row>`;
      })
      .join('');

    totalRowCells = [
      xmlCell('', 'TotalRow', 'String'),
      xmlCell('TOTAL NACIONAL CONSOLIDADO', 'TotalLeft', 'String'),
      xmlCell(ctx.totalEsfms, 'TotalNum', 'Number'),
      xmlCell(ctx.totalEspecialidades, 'TotalNum', 'Number'),
      ...anios.map((a) => xmlCell(ctx.nationalTotals[a], 'TotalNum', 'Number')),
      xmlCell(ctx.nationalTotals.total, 'TotalGoldNum', 'Number'),
      xmlCell(1, 'TotalPct', 'Number'),
    ];
  } else if (vista === 'esfm') {
    headers = ['Nº', 'Departamento', 'ESFM / Unidad Académica', 'Especialidades', ...anioHeaders, 'Total Matrícula', '% Depto', '% Nacional'];
    columns = [
      { width: 34 },
      { width: 120 },
      { width: 220 },
      { width: 85 },
      ...anios.map(() => ({ width: 72 })),
      { width: 95 },
      { width: 72 },
      { width: 78 },
    ];

    let rowIdx = 0;
    const rows: string[] = [];
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        rowIdx += 1;
        const isZebra = rowIdx % 2 === 0;
        const strStyle = isZebra ? 'Zebra' : 'Default';
        const numStyle = isZebra ? 'ZebraNum' : 'Num';
        const pctDepto = d.anios.total > 0 ? e.anios.total / d.anios.total : 0;
        const pctNac = ctx.nationalTotals.total > 0 ? e.anios.total / ctx.nationalTotals.total : 0;
        rows.push(
          `<Row ss:Height="20">${[
            xmlCell(rowIdx, 'Center', 'Number'),
            xmlCell(d.departamento, strStyle, 'String'),
            xmlCell(e.esfm, 'BoldLeft', 'String'),
            xmlCell(e.especialidades.length, numStyle, 'Number'),
            ...anios.map((a) => xmlCell(e.anios[a], numStyle, 'Number')),
            xmlCell(e.anios.total, 'BoldNum', 'Number'),
            xmlCell(pctDepto, 'Pct', 'Number'),
            xmlCell(pctNac, 'Pct', 'Number'),
          ].join('')}</Row>`
        );
      }
    }
    bodyRowsXml = rows.join('');

    totalRowCells = [
      xmlCell('', 'TotalRow', 'String'),
      xmlCell('TOTAL GENERAL', 'TotalLeft', 'String'),
      xmlCell(`${ctx.totalEsfms} ESFM / UA`, 'TotalLeft', 'String'),
      xmlCell(ctx.totalEspecialidades, 'TotalNum', 'Number'),
      ...anios.map((a) => xmlCell(ctx.nationalTotals[a], 'TotalNum', 'Number')),
      xmlCell(ctx.nationalTotals.total, 'TotalGoldNum', 'Number'),
      xmlCell('', 'TotalRow', 'String'),
      xmlCell(1, 'TotalPct', 'Number'),
    ];
  } else if (vista === 'especialidad') {
    const espList = aggregateByEspecialidad(ctx.deptosTree);
    headers = ['Nº', 'Nivel / Área', 'Especialidad Oficial (SEP)', 'Deptos', 'ESFMs', ...anioHeaders, 'Total Matrícula', '% Nacional'];
    columns = [
      { width: 34 },
      { width: 110 },
      { width: 255 },
      { width: 58 },
      { width: 58 },
      ...anios.map(() => ({ width: 72 })),
      { width: 95 },
      { width: 78 },
    ];

    bodyRowsXml = espList
      .map((esp, idx) => {
        const isZebra = idx % 2 === 1;
        const strStyle = isZebra ? 'Zebra' : 'Default';
        const numStyle = isZebra ? 'ZebraNum' : 'Num';
        const pct = ctx.nationalTotals.total > 0 ? esp.anios.total / ctx.nationalTotals.total : 0;
        return `<Row ss:Height="20">${[
          xmlCell(idx + 1, 'Center', 'Number'),
          xmlCell(esp.nivelLabel, strStyle, 'String'),
          xmlCell(esp.especialidad, 'BoldLeft', 'String'),
          xmlCell(esp.deptoCount, numStyle, 'Number'),
          xmlCell(esp.esfmCount, numStyle, 'Number'),
          ...anios.map((a) => xmlCell(esp.anios[a], numStyle, 'Number')),
          xmlCell(esp.anios.total, 'BoldNum', 'Number'),
          xmlCell(pct, 'Pct', 'Number'),
        ].join('')}</Row>`;
      })
      .join('');

    totalRowCells = [
      xmlCell('', 'TotalRow', 'String'),
      xmlCell('CONSOLIDADO', 'TotalLeft', 'String'),
      xmlCell(`${espList.length} Especialidades`, 'TotalLeft', 'String'),
      xmlCell(ctx.deptosTree.length, 'TotalNum', 'Number'),
      xmlCell(ctx.totalEsfms, 'TotalNum', 'Number'),
      ...anios.map((a) => xmlCell(ctx.nationalTotals[a], 'TotalNum', 'Number')),
      xmlCell(ctx.nationalTotals.total, 'TotalGoldNum', 'Number'),
      xmlCell(1, 'TotalPct', 'Number'),
    ];
  } else {
    headers = ['Nº', 'Departamento', 'ESFM / Unidad Académica', 'Nivel / Área', 'Especialidad Oficial (SEP)', ...anioHeaders, 'Total Matrícula', '% ESFM'];
    columns = [
      { width: 34 },
      { width: 110 },
      { width: 185 },
      { width: 105 },
      { width: 240 },
      ...anios.map(() => ({ width: 68 })),
      { width: 92 },
      { width: 72 },
    ];

    let rowIdx = 0;
    const rows: string[] = [];
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        for (const s of e.especialidades) {
          rowIdx += 1;
          const isZebra = rowIdx % 2 === 0;
          const strStyle = isZebra ? 'Zebra' : 'Default';
          const numStyle = isZebra ? 'ZebraNum' : 'Num';
          const pctEsfm = e.anios.total > 0 ? s.anios.total / e.anios.total : 0;
          rows.push(
            `<Row ss:Height="20">${[
              xmlCell(rowIdx, 'Center', 'Number'),
              xmlCell(d.departamento, strStyle, 'String'),
              xmlCell(e.esfm, strStyle, 'String'),
              xmlCell(s.nivelLabel, strStyle, 'String'),
              xmlCell(s.especialidad, 'BoldLeft', 'String'),
              ...anios.map((a) => xmlCell(s.anios[a], numStyle, 'Number')),
              xmlCell(s.anios.total, 'BoldNum', 'Number'),
              xmlCell(pctEsfm, 'Pct', 'Number'),
            ].join('')}</Row>`
          );
        }
      }
    }
    bodyRowsXml = rows.join('');

    totalRowCells = [
      xmlCell('', 'TotalRow', 'String'),
      xmlCell('TOTAL NACIONAL', 'TotalLeft', 'String'),
      xmlCell(`${ctx.totalEsfms} ESFM/UA`, 'TotalLeft', 'String'),
      xmlCell('', 'TotalRow', 'String'),
      xmlCell(`${ctx.totalEspecialidades} Especialidades`, 'TotalLeft', 'String'),
      ...anios.map((a) => xmlCell(ctx.nationalTotals[a], 'TotalNum', 'Number')),
      xmlCell(ctx.nationalTotals.total, 'TotalGoldNum', 'Number'),
      xmlCell('', 'TotalRow', 'String'),
    ];
  }

  const mergeSpan = headers.length - 1;
  const colDefs = columns.map((c) => `<Column ss:Width="${c.width}"/>`).join('');

  return `
  <Worksheet ss:Name="${meta.sheetName}">
    <Table>
      ${colDefs}
      <Row ss:Height="26">
        <Cell ss:MergeAcross="${mergeSpan}" ss:StyleID="Title"><Data ss:Type="String">MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — ${escapeXml(meta.titulo)}</Data></Cell>
      </Row>
      <Row ss:Height="19">
        <Cell ss:MergeAcross="${mergeSpan}" ss:StyleID="Subtitle"><Data ss:Type="String">${escapeXml(filterLine)}</Data></Cell>
      </Row>
      <Row ss:Height="24">
        ${headers.map((h) => xmlCell(h, 'Header', 'String')).join('')}
      </Row>
      ${bodyRowsXml}
      <Row ss:Height="22">
        ${totalRowCells.join('')}
      </Row>
    </Table>
  </Worksheet>`;
}

export function exportMatriculaExcel(
  vista: MatriculaVistaTipo | 'libro_completo',
  ctx: ExportMatriculaContext
): void {
  const sheets =
    vista === 'libro_completo'
      ? (['departamento', 'esfm', 'especialidad', 'completo'] as MatriculaVistaTipo[])
          .map((v) => buildWorksheetXml(v, ctx))
          .join('')
      : buildWorksheetXml(vista, ctx);

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default"><Alignment ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/></Style>
    <Style ss:ID="Zebra"><Alignment ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/><Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Title"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C9A751"/></Borders><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="12" ss:Color="#FFFFFF"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Subtitle"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5D4A4"/></Borders><Font ss:FontName="Calibri" ss:Italic="1" ss:Size="9.5" ss:Color="#937527"/><Interior ss:Color="#FAF5E8" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Header"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C9A751"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#334155"/></Borders><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#FFFFFF"/><Interior ss:Color="#163A5C" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Center"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#475569"/></Style>
    <Style ss:ID="BoldLeft"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#0F2942"/></Style>
    <Style ss:ID="Num"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="ZebraNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/><Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="BoldNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#0F2942"/><Interior ss:Color="#EEF2FF" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="Pct"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#475569"/><NumberFormat ss:Format="0.0%"/></Style>
    <Style ss:ID="TotalRow"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#F1D07C"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/></Style>
    <Style ss:ID="TotalLeft"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#F1D07C"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/></Style>
    <Style ss:ID="TotalNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#FFFFFF"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="TotalGoldNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10.5" ss:Color="#F1D07C"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/></Style>
    <Style ss:ID="TotalPct"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Bold="1" ss:Size="10" ss:Color="#F1D07C"/><Interior ss:Color="#0F2942" ss:Pattern="Solid"/><NumberFormat ss:Format="0.0%"/></Style>
  </Styles>
  ${sheets}
</Workbook>`;

  const gSlug = sanitizeSlug(ctx.gestionLabel);
  const vSlug = vista === 'libro_completo' ? 'libro_completo_4_vistas' : VISTA_META[vista].fileSlug;
  const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerDownload(blob, `matricula_esfm_${vSlug}_${gSlug}.xls`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. EXPORTACIÓN A PDF INSTITUCIONAL (jsPDF + autoTable)
// ═══════════════════════════════════════════════════════════════════════════════

export function exportMatriculaPdf(
  vista: MatriculaVistaTipo,
  ctx: ExportMatriculaContext
): void {
  const meta = VISTA_META[vista];
  const anios = ctx.visibleAnios;
  const anioHeaders = anios.map((a) => `${a}º Año`);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const fechaHoy = new Date().toLocaleDateString('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // Banda superior institucional
  doc.setFillColor(15, 41, 66);
  doc.rect(marginX, 10, contentWidth, 17, 'F');
  doc.setDrawColor(201, 167, 81);
  doc.setLineWidth(0.8);
  doc.line(marginX, 27, marginX + contentWidth, 27);

  doc.setTextColor(241, 208, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('MINISTERIO DE EDUCACIÓN · DIRECCIÓN GENERAL DE FORMACIÓN DE MAESTROS (DGFM)', marginX + 4, 15.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text(meta.titulo, marginX + 4, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Emisión: ${fechaHoy}`, marginX + contentWidth - 4, 15.5, { align: 'right' });
  doc.text(`Gestión: ${ctx.gestionLabel}`, marginX + contentWidth - 4, 21.5, { align: 'right' });

  // Caja de contexto técnico y KPIs
  doc.setFillColor(250, 245, 232);
  doc.setDrawColor(229, 212, 164);
  doc.setLineWidth(0.3);
  doc.rect(marginX, 29, contentWidth, 11.5, 'FD');

  doc.setTextColor(147, 117, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(meta.subtitulo, marginX + 3, 33.5);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(buildFilterSummary(ctx), marginX + 3, 38.2);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 41, 66);
  doc.text(
    `Total: ${fmtNum(ctx.nationalTotals.total)} est.  |  ${ctx.deptosTree.length} Deptos  |  ${ctx.totalEsfms} ESFM/UA  |  ${ctx.totalEspecialidades} Esp.`,
    marginX + contentWidth - 3,
    36,
    { align: 'right' }
  );

  // Construcción de encabezados y filas según vista
  let head: string[] = [];
  let body: string[][] = [];
  let foot: string[] = [];
  let numericColStart = 0;

  if (vista === 'departamento') {
    head = ['Nº', 'Departamento', 'ESFM/UA', 'Esp.', ...anioHeaders, 'Total', '% Nac.'];
    numericColStart = 2;
    body = ctx.deptosTree.map((d, i) => [
      String(i + 1),
      d.departamento,
      fmtNum(d.esfms.length),
      fmtNum(d.especialidadesCount),
      ...anios.map((a) => fmtNum(d.anios[a])),
      fmtNum(d.anios.total),
      fmtPct(d.anios.total, ctx.nationalTotals.total),
    ]);
    foot = [
      '',
      'TOTAL NACIONAL',
      fmtNum(ctx.totalEsfms),
      fmtNum(ctx.totalEspecialidades),
      ...anios.map((a) => fmtNum(ctx.nationalTotals[a])),
      fmtNum(ctx.nationalTotals.total),
      '100.0%',
    ];
  } else if (vista === 'esfm') {
    head = ['Nº', 'Departamento', 'ESFM / Unidad Académica', 'Esp.', ...anioHeaders, 'Total', '% Depto', '% Nac.'];
    numericColStart = 3;
    let idx = 0;
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        idx += 1;
        body.push([
          String(idx),
          d.departamento,
          e.esfm,
          fmtNum(e.especialidades.length),
          ...anios.map((a) => fmtNum(e.anios[a])),
          fmtNum(e.anios.total),
          fmtPct(e.anios.total, d.anios.total),
          fmtPct(e.anios.total, ctx.nationalTotals.total),
        ]);
      }
    }
    foot = [
      '',
      'TOTAL GENERAL',
      `${ctx.totalEsfms} ESFM / UA`,
      fmtNum(ctx.totalEspecialidades),
      ...anios.map((a) => fmtNum(ctx.nationalTotals[a])),
      fmtNum(ctx.nationalTotals.total),
      '—',
      '100.0%',
    ];
  } else if (vista === 'especialidad') {
    const espList = aggregateByEspecialidad(ctx.deptosTree);
    head = ['Nº', 'Nivel / Área', 'Especialidad Oficial (SEP)', 'Deptos', 'ESFMs', ...anioHeaders, 'Total', '% Nac.'];
    numericColStart = 3;
    body = espList.map((esp, i) => [
      String(i + 1),
      esp.nivelLabel,
      esp.especialidad,
      fmtNum(esp.deptoCount),
      fmtNum(esp.esfmCount),
      ...anios.map((a) => fmtNum(esp.anios[a])),
      fmtNum(esp.anios.total),
      fmtPct(esp.anios.total, ctx.nationalTotals.total),
    ]);
    foot = [
      '',
      'CONSOLIDADO',
      `${espList.length} Especialidades`,
      fmtNum(ctx.deptosTree.length),
      fmtNum(ctx.totalEsfms),
      ...anios.map((a) => fmtNum(ctx.nationalTotals[a])),
      fmtNum(ctx.nationalTotals.total),
      '100.0%',
    ];
  } else {
    head = ['Nº', 'Departamento', 'ESFM / UA', 'Nivel', 'Especialidad Oficial', ...anioHeaders, 'Total', '% ESFM'];
    numericColStart = 5;
    let idx = 0;
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        for (const s of e.especialidades) {
          idx += 1;
          body.push([
            String(idx),
            d.departamento,
            e.esfm,
            s.nivelLabel,
            s.especialidad,
            ...anios.map((a) => fmtNum(s.anios[a])),
            fmtNum(s.anios.total),
            fmtPct(s.anios.total, e.anios.total),
          ]);
        }
      }
    }
    foot = [
      '',
      'TOTAL NACIONAL',
      `${ctx.totalEsfms} ESFM/UA`,
      '',
      `${ctx.totalEspecialidades} Especialidades`,
      ...anios.map((a) => fmtNum(ctx.nationalTotals[a])),
      fmtNum(ctx.nationalTotals.total),
      '—',
    ];
  }

  const columnStyles: Record<number, { halign?: 'left' | 'center' | 'right'; fontStyle?: 'normal' | 'bold'; cellWidth?: number }> = {
    0: { halign: 'center', cellWidth: 9 },
  };
  for (let c = numericColStart; c < head.length; c += 1) {
    columnStyles[c] = { halign: 'right' };
  }
  const totalColIdx =
    vista === 'esfm' ? head.length - 3 : head.length - 2;
  if (totalColIdx >= numericColStart) {
    columnStyles[totalColIdx] = { halign: 'right', fontStyle: 'bold' };
  }

  autoTable(doc, {
    startY: 43,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [head],
    body,
    foot: [foot],
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: vista === 'completo' ? 7 : 8,
      cellPadding: vista === 'completo' ? 1.8 : 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [22, 58, 92],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      lineColor: [201, 167, 81],
      lineWidth: 0.35,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    footStyles: {
      fillColor: [15, 41, 66],
      textColor: [241, 208, 124],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles,
  });

  // Pie de página en todas las páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, marginX + contentWidth, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Documento Técnico DGFM · Fuente: Matrícula Oficial ESFM / UA (2022–2026)',
      marginX,
      pageHeight - 7
    );
    doc.text(`Página ${p} de ${totalPages}`, marginX + contentWidth, pageHeight - 7, {
      align: 'right',
    });
  }

  const gSlug = sanitizeSlug(ctx.gestionLabel);
  doc.save(`matricula_esfm_${meta.fileSlug}_${gSlug}.pdf`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. EXPORTACIÓN A CSV (UTF-8 con BOM por vista)
// ═══════════════════════════════════════════════════════════════════════════════

function csvCell(val: string | number): string {
  if (typeof val === 'number') return String(val);
  return `"${String(val).replace(/"/g, '""')}"`;
}

export function exportMatriculaCsv(
  vista: MatriculaVistaTipo,
  ctx: ExportMatriculaContext
): void {
  const anios = ctx.visibleAnios;
  const anioHeaders = anios.map((a) => `${a}er_Anio`);
  const rows: string[] = [];

  if (vista === 'departamento') {
    rows.push(['Gestion', 'Departamento', 'ESFM_UA', 'Especialidades', ...anioHeaders, 'Total', 'Pct_Nacional'].join(','));
    for (const d of ctx.deptosTree) {
      rows.push(
        [
          csvCell(ctx.gestionLabel),
          csvCell(d.departamento),
          d.esfms.length,
          d.especialidadesCount,
          ...anios.map((a) => d.anios[a]),
          d.anios.total,
          csvCell(fmtPct(d.anios.total, ctx.nationalTotals.total)),
        ].join(',')
      );
    }
  } else if (vista === 'esfm') {
    rows.push(['Gestion', 'Departamento', 'ESFM_UA', 'Especialidades', ...anioHeaders, 'Total', 'Pct_Depto', 'Pct_Nacional'].join(','));
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        rows.push(
          [
            csvCell(ctx.gestionLabel),
            csvCell(d.departamento),
            csvCell(e.esfm),
            e.especialidades.length,
            ...anios.map((a) => e.anios[a]),
            e.anios.total,
            csvCell(fmtPct(e.anios.total, d.anios.total)),
            csvCell(fmtPct(e.anios.total, ctx.nationalTotals.total)),
          ].join(',')
        );
      }
    }
  } else if (vista === 'especialidad') {
    const espList = aggregateByEspecialidad(ctx.deptosTree);
    rows.push(['Gestion', 'Nivel_Area', 'Especialidad', 'Departamentos', 'ESFM_UA', ...anioHeaders, 'Total', 'Pct_Nacional'].join(','));
    for (const esp of espList) {
      rows.push(
        [
          csvCell(ctx.gestionLabel),
          csvCell(esp.nivelLabel),
          csvCell(esp.especialidad),
          esp.deptoCount,
          esp.esfmCount,
          ...anios.map((a) => esp.anios[a]),
          esp.anios.total,
          csvCell(fmtPct(esp.anios.total, ctx.nationalTotals.total)),
        ].join(',')
      );
    }
  } else {
    rows.push(['Gestion', 'Departamento', 'ESFM_UA', 'Nivel_Area', 'Especialidad', ...anioHeaders, 'Total', 'Pct_ESFM'].join(','));
    for (const d of ctx.deptosTree) {
      for (const e of d.esfms) {
        for (const s of e.especialidades) {
          rows.push(
            [
              csvCell(ctx.gestionLabel),
              csvCell(d.departamento),
              csvCell(e.esfm),
              csvCell(s.nivelLabel),
              csvCell(s.especialidad),
              ...anios.map((a) => s.anios[a]),
              s.anios.total,
              csvCell(fmtPct(s.anios.total, e.anios.total)),
            ].join(',')
          );
        }
      }
    }
  }

  const gSlug = sanitizeSlug(ctx.gestionLabel);
  const blob = new Blob(['\uFEFF' + rows.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `matricula_esfm_${VISTA_META[vista].fileSlug}_${gSlug}.csv`);
}
