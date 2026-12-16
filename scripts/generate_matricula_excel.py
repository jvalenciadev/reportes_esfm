#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador de Reporte Centralizado de Matrícula ESFM / UA (Bolivia)
Produce un libro Excel (.xlsx) institucional con 5 hojas y gráficos nativos de alta fidelidad:
  1. Resumen_Ejecutivo (KPIs + Gráficos por Año y por Nivel/Área)
  2. Por_Departamento (Tabla + Gráfico de barras por Departamento + Apilado por Año)
  3. Por_ESFM_UA (Tabla + Top 15 ESFM / UA por Matrícula)
  4. Por_Especialidad (Tabla consolidada + Top 15 Especialidades)
  5. Desglose_Completo (Matriz Depto -> ESFM -> Especialidad con AutoFilter)
"""

import json
import sys
from datetime import datetime
from typing import Any, Dict, List

import openpyxl
from openpyxl.chart import BarChart, PieChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import DataPoint
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

# Paleta institucional oficial DGFM / Ministerio de Educación
NAVY = "0F2942"
NAVY_SUB = "163A5C"
NAVY_DARK = "0F172A"
GOLD = "C9A751"
GOLD_SOFT = "FAF5E8"
GOLD_LIGHT = "F1D07C"
ZEBRA_BG = "F8FAFC"
TOTAL_NUM_BG = "EEF2FF"
BORDER_LIGHT = "CBD5E1"
BORDER_MED = "94A3B8"

# Colores por año (1º a 5º) y niveles
ANIO_HEX = {
    1: "0F2942",
    2: "2563EB",
    3: "C9A751",
    4: "059669",
    5: "64748B",
}

NIVEL_HEX = [
    "059669",  # Inicial
    "2563EB",  # Primaria
    "0F2942",  # Secundaria
    "C9A751",  # Técnica
    "7C3AED",  # Especial
]

FONT_TITLE = Font(name="Segoe UI", size=13, bold=True, color="FFFFFF")
FONT_SUBTITLE = Font(name="Segoe UI", size=9, italic=True, color="F1D07C")
FONT_SECTION = Font(name="Segoe UI", size=10.5, bold=True, color=NAVY)
FONT_HEADER = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
FONT_DATA = Font(name="Segoe UI", size=9, bold=False, color=NAVY_DARK)
FONT_BOLD = Font(name="Segoe UI", size=9, bold=True, color=NAVY)
FONT_PCT = Font(name="Segoe UI", size=9, bold=False, color="475569")
FONT_TOTAL_LBL = Font(name="Segoe UI", size=9.5, bold=True, color=GOLD_LIGHT)
FONT_TOTAL_NUM = Font(name="Segoe UI", size=9.5, bold=True, color="FFFFFF")
FONT_TOTAL_GOLD = Font(name="Segoe UI", size=10, bold=True, color=GOLD_LIGHT)
FONT_KPI_VAL = Font(name="Segoe UI", size=16, bold=True, color=NAVY)
FONT_KPI_LBL = Font(name="Segoe UI", size=8, bold=True, color="64748B")
FONT_NOTE = Font(name="Segoe UI", size=8, italic=True, color="64748B")

FILL_NAVY = PatternFill(start_color=NAVY, end_color=NAVY, fill_type="solid")
FILL_NAVY_SUB = PatternFill(start_color=NAVY_SUB, end_color=NAVY_SUB, fill_type="solid")
FILL_NAVY_DARK = PatternFill(start_color=NAVY_DARK, end_color=NAVY_DARK, fill_type="solid")
FILL_GOLD = PatternFill(start_color=GOLD, end_color=GOLD, fill_type="solid")
FILL_GOLD_SOFT = PatternFill(start_color=GOLD_SOFT, end_color=GOLD_SOFT, fill_type="solid")
FILL_ZEBRA = PatternFill(start_color=ZEBRA_BG, end_color=ZEBRA_BG, fill_type="solid")
FILL_TOTAL_COL = PatternFill(start_color=TOTAL_NUM_BG, end_color=TOTAL_NUM_BG, fill_type="solid")

SIDE_THIN = Side(border_style="thin", color=BORDER_LIGHT)
SIDE_GOLD = Side(border_style="medium", color=GOLD)
SIDE_MED = Side(border_style="thin", color=BORDER_MED)

BORDER_DATA = Border(left=SIDE_THIN, right=SIDE_THIN, top=SIDE_THIN, bottom=SIDE_THIN)
BORDER_HEADER = Border(left=SIDE_MED, right=SIDE_MED, top=SIDE_THIN, bottom=SIDE_GOLD)
BORDER_KPI = Border(
    left=SIDE_THIN,
    right=SIDE_THIN,
    top=Side(border_style="medium", color=NAVY),
    bottom=SIDE_GOLD,
)

ALIGN_LEFT = Alignment(horizontal="left", vertical="center")
ALIGN_CENTER = Alignment(horizontal="center", vertical="center")
ALIGN_RIGHT = Alignment(horizontal="right", vertical="center")
ALIGN_HEADER = Alignment(horizontal="center", vertical="center", wrap_text=True)


def apply_banner(ws: Any, title: str, subtitle: str, max_col: int) -> None:
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    c1 = ws.cell(row=1, column=1, value=title)
    c1.font = FONT_TITLE
    c1.fill = FILL_NAVY
    c1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max_col)
    c2 = ws.cell(row=2, column=1, value=subtitle)
    c2.font = FONT_SUBTITLE
    c2.fill = FILL_NAVY
    c2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 18

    ws.merge_cells(start_row=3, start_column=1, end_row=3, end_column=max_col)
    c3 = ws.cell(row=3, column=1)
    c3.fill = FILL_GOLD
    ws.row_dimensions[3].height = 3


def write_headers(ws: Any, row_idx: int, headers: List[str], widths: List[int]) -> None:
    ws.row_dimensions[row_idx].height = 26
    for idx, (h, w) in enumerate(zip(headers, widths), start=1):
        cell = ws.cell(row=row_idx, column=idx, value=h)
        cell.font = FONT_HEADER
        cell.fill = FILL_NAVY_SUB
        cell.alignment = ALIGN_HEADER
        cell.border = BORDER_HEADER
        ws.column_dimensions[get_column_letter(idx)].width = w


def style_row(
    ws: Any,
    row_idx: int,
    values: List[Any],
    zebra: bool,
    left_cols: List[int],
    center_cols: List[int],
    bold_cols: List[int],
    highlight_total_col: int | None = None,
    pct_cols: List[int] | None = None,
) -> None:
    ws.row_dimensions[row_idx].height = 20
    pct_set = set(pct_cols or [])
    left_set = set(left_cols)
    center_set = set(center_cols)
    bold_set = set(bold_cols)

    for col_idx, val in enumerate(values, start=1):
        cell = ws.cell(row=row_idx, column=col_idx, value=val)
        cell.border = BORDER_DATA
        if zebra:
            cell.fill = FILL_ZEBRA

        if col_idx == highlight_total_col:
            cell.font = FONT_BOLD
            cell.fill = FILL_TOTAL_COL
            cell.alignment = ALIGN_RIGHT
            cell.number_format = "#,##0"
        elif col_idx in pct_set:
            cell.font = FONT_PCT
            cell.alignment = ALIGN_RIGHT
            cell.number_format = "0.0%"
        elif col_idx in center_set:
            cell.font = FONT_BOLD if col_idx in bold_set else FONT_DATA
            cell.alignment = ALIGN_CENTER
        elif col_idx in left_set:
            cell.font = FONT_BOLD if col_idx in bold_set else FONT_DATA
            cell.alignment = ALIGN_LEFT
        else:
            cell.font = FONT_BOLD if col_idx in bold_set else FONT_DATA
            cell.alignment = ALIGN_RIGHT
            if isinstance(val, (int, float)):
                cell.number_format = "#,##0"


def write_total_row(
    ws: Any,
    row_idx: int,
    values: List[Any],
    left_cols: List[int],
    gold_col: int,
    pct_cols: List[int] | None = None,
) -> None:
    ws.row_dimensions[row_idx].height = 22
    pct_set = set(pct_cols or [])
    left_set = set(left_cols)
    for col_idx, val in enumerate(values, start=1):
        cell = ws.cell(row=row_idx, column=col_idx, value=val)
        cell.border = BORDER_DATA
        if col_idx == gold_col:
            cell.fill = FILL_NAVY_DARK
            cell.font = FONT_TOTAL_GOLD
            cell.alignment = ALIGN_RIGHT
            cell.number_format = "#,##0"
        elif col_idx in pct_set:
            cell.fill = FILL_NAVY
            cell.font = FONT_TOTAL_LBL
            cell.alignment = ALIGN_RIGHT
            if isinstance(val, (int, float)):
                cell.number_format = "0.0%"
        elif col_idx in left_set:
            cell.fill = FILL_NAVY
            cell.font = FONT_TOTAL_LBL
            cell.alignment = ALIGN_LEFT
        else:
            cell.fill = FILL_NAVY
            cell.font = FONT_TOTAL_NUM
            cell.alignment = ALIGN_RIGHT
            if isinstance(val, (int, float)) or (isinstance(val, str) and val.startswith("=")):
                cell.number_format = "#,##0"


def build_filter_subtitle(ctx: Dict[str, Any]) -> str:
    fecha = datetime.now().strftime("%d/%m/%Y %H:%M")
    parts = [
        f"Gestión: {ctx.get('gestionLabel', '2026')}",
        f"Año que cursa: {ctx.get('anioFilterLabel', 'Todos')}",
        f"Nivel/Área: {ctx.get('nivelFilterLabel', 'Todas')}",
    ]
    search = (ctx.get("searchTerm") or "").strip()
    if search:
        parts.append(f'Búsqueda: "{search}"')
    parts.append(f"Emitido: {fecha}")
    return "  |  ".join(parts)


def aggregate_especialidades(deptos: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    esp_map: Dict[str, Dict[str, Any]] = {}
    for d in deptos:
        for e in d["esfms"]:
            for s in e["especialidades"]:
                name = s["especialidad"]
                if name not in esp_map:
                    esp_map[name] = {
                        "especialidad": name,
                        "nivelLabel": s["nivelLabel"],
                        "deptos": set(),
                        "esfms": set(),
                        "anios": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "total": 0},
                    }
                entry = esp_map[name]
                entry["deptos"].add(d["departamento"])
                entry["esfms"].add(f"{d['departamento']}::{e['esfm']}")
                for k in ["1", "2", "3", "4", "5", "total"]:
                    entry["anios"][k] += int(s["anios"].get(k, 0))

    res = [
        {
            "especialidad": v["especialidad"],
            "nivelLabel": v["nivelLabel"],
            "deptoCount": len(v["deptos"]),
            "esfmCount": len(v["esfms"]),
            "anios": v["anios"],
        }
        for v in esp_map.values()
    ]
    res.sort(key=lambda x: x["anios"]["total"], reverse=True)
    return res


def aggregate_niveles(deptos: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    niv_map: Dict[str, Dict[str, Any]] = {}
    for d in deptos:
        for e in d["esfms"]:
            for s in e["especialidades"]:
                niv = s["nivelLabel"]
                if niv not in niv_map:
                    niv_map[niv] = {
                        "nivel": niv,
                        "esps": set(),
                        "anios": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "total": 0},
                    }
                niv_map[niv]["esps"].add(s["especialidad"])
                for k in ["1", "2", "3", "4", "5", "total"]:
                    niv_map[niv]["anios"][k] += int(s["anios"].get(k, 0))

    res = [
        {
            "nivel": v["nivel"],
            "espCount": len(v["esps"]),
            "anios": v["anios"],
        }
        for v in niv_map.values()
    ]
    res.sort(key=lambda x: x["anios"]["total"], reverse=True)
    return res


def generate_workbook(ctx: Dict[str, Any], output_path: str) -> None:
    wb = openpyxl.Workbook()
    deptos: List[Dict[str, Any]] = ctx.get("deptosTree", [])
    nat: Dict[str, int] = ctx.get("nationalTotals", {})
    visible_anios: List[int] = ctx.get("visibleAnios", [1, 2, 3, 4, 5])
    total_esfms = int(ctx.get("totalEsfms", 0))
    total_esps = int(ctx.get("totalEspecialidades", 0))
    nat_total = int(nat.get("total", 0))
    subtitle = build_filter_subtitle(ctx)

    # ═══════════════════════════════════════════════════════════════════════════
    # HOJA 1: RESUMEN EJECUTIVO (Dashboard Centralizado + Gráficos)
    # ═══════════════════════════════════════════════════════════════════════════
    ws1 = wb.active
    ws1.title = "Resumen_Ejecutivo"
    ws1.views.sheetView[0].showGridLines = False
    apply_banner(
        ws1,
        "MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — CENTRALIZADOR DE MATRÍCULA ESFM / UA",
        subtitle,
        max_col=10,
    )

    # Tarjetas KPI (Filas 5-7)
    kpis = [
        ("MATRÍCULA TOTAL", nat_total, 1, 2),
        ("DEPARTAMENTOS", len(deptos), 3, 4),
        ("ESFM / UA HABILITADAS", total_esfms, 5, 7),
        ("ESPECIALIDADES ACTIVAS", total_esps, 8, 10),
    ]
    ws1.row_dimensions[4].height = 10
    ws1.row_dimensions[5].height = 18
    ws1.row_dimensions[6].height = 28
    for lbl, val, c_start, c_end in kpis:
        ws1.merge_cells(start_row=5, start_column=c_start, end_row=5, end_column=c_end)
        ws1.merge_cells(start_row=6, start_column=c_start, end_row=6, end_column=c_end)
        c_lbl = ws1.cell(row=5, column=c_start, value=lbl)
        c_lbl.font = FONT_KPI_LBL
        c_lbl.fill = FILL_GOLD_SOFT
        c_lbl.alignment = ALIGN_CENTER

        c_val = ws1.cell(row=6, column=c_start, value=val)
        c_val.font = FONT_KPI_VAL
        c_val.fill = FILL_GOLD_SOFT
        c_val.alignment = ALIGN_CENTER
        c_val.number_format = "#,##0"

        for cc in range(c_start, c_end + 1):
            ws1.cell(row=5, column=cc).border = Border(
                left=SIDE_THIN if cc == c_start else None,
                right=SIDE_THIN if cc == c_end else None,
                top=Side(border_style="medium", color=NAVY),
            )
            ws1.cell(row=6, column=cc).border = Border(
                left=SIDE_THIN if cc == c_start else None,
                right=SIDE_THIN if cc == c_end else None,
                bottom=SIDE_GOLD,
            )

    ws1.row_dimensions[7].height = 12

    # Tabla A (Izquierda): Distribución por Año que Cursa
    ws1.cell(row=8, column=1, value="1. DISTRIBUCIÓN POR AÑO DE FORMACIÓN").font = FONT_SECTION
    write_headers(ws1, 9, ["Año que Cursa", "Estudiantes", "% Part."], [22, 16, 13])
    anio_start = 10
    for idx, a in enumerate(visible_anios):
        r = anio_start + idx
        cnt = int(nat.get(str(a), 0))
        pct = (cnt / nat_total) if nat_total > 0 else 0
        style_row(
            ws1,
            r,
            [f"{a}º Año", cnt, pct],
            zebra=(idx % 2 == 1),
            left_cols=[1],
            center_cols=[],
            bold_cols=[1, 2],
            pct_cols=[3],
        )
    anio_end = anio_start + len(visible_anios) - 1
    if visible_anios:
        write_total_row(
            ws1,
            anio_end + 1,
            ["TOTAL MATRÍCULA", f"=SUM(B{anio_start}:B{anio_end})", 1.0],
            left_cols=[1],
            gold_col=2,
            pct_cols=[3],
        )

    # Tabla B (Derecha, cols 5-8): Distribución por Nivel / Área Educativa
    niveles = aggregate_niveles(deptos)
    ws1.cell(row=8, column=5, value="2. DISTRIBUCIÓN POR NIVEL / ÁREA EDUCATIVA").font = FONT_SECTION
    niv_headers = ["Nivel / Área", "Esp.", "Estudiantes", "% Part."]
    niv_widths = [24, 10, 16, 13]
    ws1.row_dimensions[9].height = 26
    for offset, (h, w) in enumerate(zip(niv_headers, niv_widths)):
        col_i = 5 + offset
        cell = ws1.cell(row=9, column=col_i, value=h)
        cell.font = FONT_HEADER
        cell.fill = FILL_NAVY_SUB
        cell.alignment = ALIGN_HEADER
        cell.border = BORDER_HEADER
        ws1.column_dimensions[get_column_letter(col_i)].width = w
    ws1.column_dimensions["D"].width = 4
    ws1.column_dimensions["I"].width = 14
    ws1.column_dimensions["J"].width = 14

    niv_start = 10
    for idx, niv in enumerate(niveles):
        r = niv_start + idx
        ws1.row_dimensions[r].height = 20
        cnt = niv["anios"]["total"]
        pct = (cnt / nat_total) if nat_total > 0 else 0
        vals = [niv["nivel"], niv["espCount"], cnt, pct]
        for offset, val in enumerate(vals):
            col_i = 5 + offset
            c = ws1.cell(row=r, column=col_i, value=val)
            c.border = BORDER_DATA
            if idx % 2 == 1:
                c.fill = FILL_ZEBRA
            if offset == 0:
                c.font = FONT_BOLD
                c.alignment = ALIGN_LEFT
            elif offset == 3:
                c.font = FONT_PCT
                c.alignment = ALIGN_RIGHT
                c.number_format = "0.0%"
            else:
                c.font = FONT_BOLD if offset == 2 else FONT_DATA
                c.alignment = ALIGN_RIGHT
                c.number_format = "#,##0"
    niv_end = niv_start + len(niveles) - 1
    if niveles:
        tot_r = niv_end + 1
        tot_vals = ["TOTAL ÁREAS", f"=SUM(F{niv_start}:F{niv_end})", f"=SUM(G{niv_start}:G{niv_end})", 1.0]
        for offset, val in enumerate(tot_vals):
            col_i = 5 + offset
            c = ws1.cell(row=tot_r, column=col_i, value=val)
            c.border = BORDER_DATA
            c.fill = FILL_NAVY_DARK if offset == 2 else FILL_NAVY
            c.font = FONT_TOTAL_GOLD if offset == 2 else (FONT_TOTAL_LBL if offset in (0, 3) else FONT_TOTAL_NUM)
            c.alignment = ALIGN_LEFT if offset == 0 else ALIGN_RIGHT
            if offset in (1, 2):
                c.number_format = "#,##0"
            elif offset == 3:
                c.number_format = "0.0%"

    # Gráficos en Resumen_Ejecutivo (Fila 18 en adelante)
    chart_row = max(anio_end, niv_end) + 3
    if visible_anios:
        c_anio = BarChart()
        c_anio.type = "col"
        c_anio.style = 10
        c_anio.title = "Matrícula por Año de Formación (1º a 5º)"
        c_anio.y_axis.title = "Estudiantes"
        c_anio.legend = None
        data_ref = Reference(ws1, min_col=2, min_row=9, max_row=anio_end)
        cats_ref = Reference(ws1, min_col=1, min_row=anio_start, max_row=anio_end)
        c_anio.add_data(data_ref, titles_from_data=True)
        c_anio.set_categories(cats_ref)
        c_anio.width = 14.5
        c_anio.height = 9.5
        c_anio.dataLabels = DataLabelList()
        c_anio.dataLabels.showVal = True
        if c_anio.series:
            for idx_pt, a in enumerate(visible_anios):
                pt = DataPoint(idx=idx_pt)
                pt.graphicalProperties.solidFill = ANIO_HEX.get(a, NAVY)
                c_anio.series[0].dPt.append(pt)
        ws1.add_chart(c_anio, f"A{chart_row}")

    if niveles:
        c_niv = PieChart()
        c_niv.style = 10
        c_niv.title = "Participación de Matrícula por Nivel / Área"
        data_ref = Reference(ws1, min_col=7, min_row=9, max_row=niv_end)
        cats_ref = Reference(ws1, min_col=5, min_row=niv_start, max_row=niv_end)
        c_niv.add_data(data_ref, titles_from_data=True)
        c_niv.set_categories(cats_ref)
        c_niv.width = 14.5
        c_niv.height = 9.5
        c_niv.dataLabels = DataLabelList()
        c_niv.dataLabels.showPercent = True
        c_niv.dataLabels.showVal = False
        if c_niv.series:
            for idx_pt in range(len(niveles)):
                pt = DataPoint(idx=idx_pt)
                pt.graphicalProperties.solidFill = NIVEL_HEX[idx_pt % len(NIVEL_HEX)]
                c_niv.series[0].dPt.append(pt)
        ws1.add_chart(c_niv, f"E{chart_row}")

    # ═══════════════════════════════════════════════════════════════════════════
    # HOJA 2: POR DEPARTAMENTO + GRÁFICOS
    # ═══════════════════════════════════════════════════════════════════════════
    ws2 = wb.create_sheet("Por_Departamento")
    anio_headers = [f"{a}º Año" for a in visible_anios]
    dep_headers = ["Nº", "Departamento", "ESFMs / UA", "Especialidades", *anio_headers, "Total Matrícula", "% Nacional"]
    dep_widths = [6, 22, 13, 14, *[12 for _ in visible_anios], 16, 13]
    apply_banner(
        ws2,
        "MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — MATRÍCULA POR DEPARTAMENTO",
        subtitle,
        max_col=len(dep_headers),
    )
    write_headers(ws2, 5, dep_headers, dep_widths)
    ws2.freeze_panes = "C6"

    d_start = 6
    for idx, d in enumerate(deptos):
        r = d_start + idx
        tot_d = int(d["anios"]["total"])
        pct = (tot_d / nat_total) if nat_total > 0 else 0
        vals = [
            idx + 1,
            d["departamento"],
            len(d["esfms"]),
            int(d["especialidadesCount"]),
            *[int(d["anios"].get(str(a), 0)) for a in visible_anios],
            tot_d,
            pct,
        ]
        style_row(
            ws2,
            r,
            vals,
            zebra=(idx % 2 == 1),
            left_cols=[2],
            center_cols=[1],
            bold_cols=[2],
            highlight_total_col=len(dep_headers) - 1,
            pct_cols=[len(dep_headers)],
        )
    d_end = d_start + len(deptos) - 1
    if deptos:
        tot_col = len(dep_headers) - 1
        sum_vals = [
            "",
            "TOTAL NACIONAL CONSOLIDADO",
            f"=SUM(C{d_start}:C{d_end})",
            total_esps,
            *[
                f"=SUM({get_column_letter(5 + i)}{d_start}:{get_column_letter(5 + i)}{d_end})"
                for i in range(len(visible_anios))
            ],
            f"=SUM({get_column_letter(tot_col)}{d_start}:{get_column_letter(tot_col)}{d_end})",
            1.0,
        ]
        write_total_row(
            ws2,
            d_end + 1,
            sum_vals,
            left_cols=[2],
            gold_col=tot_col,
            pct_cols=[len(dep_headers)],
        )

        # Gráfico 1: Matrícula Total por Departamento
        chart_y = d_end + 3
        c_dep = BarChart()
        c_dep.type = "bar"
        c_dep.style = 10
        c_dep.title = "Matrícula Total por Departamento"
        c_dep.x_axis.title = "Estudiantes"
        c_dep.legend = None
        c_dep.add_data(Reference(ws2, min_col=tot_col, min_row=5, max_row=d_end), titles_from_data=True)
        c_dep.set_categories(Reference(ws2, min_col=2, min_row=d_start, max_row=d_end))
        c_dep.width = 16
        c_dep.height = 10.5
        c_dep.dataLabels = DataLabelList()
        c_dep.dataLabels.showVal = True
        if c_dep.series:
            c_dep.series[0].graphicalProperties.solidFill = NAVY
        ws2.add_chart(c_dep, f"A{chart_y}")

        # Gráfico 2: Composición por Año que Cursa (Apilado) por Departamento
        if len(visible_anios) > 1:
            c_stack = BarChart()
            c_stack.type = "col"
            c_stack.grouping = "stacked"
            c_stack.overlap = 100
            c_stack.style = 10
            c_stack.title = "Composición por Año de Formación (1º a 5º) por Departamento"
            c_stack.y_axis.title = "Estudiantes"
            c_stack.add_data(
                Reference(ws2, min_col=5, max_col=4 + len(visible_anios), min_row=5, max_row=d_end),
                titles_from_data=True,
            )
            c_stack.set_categories(Reference(ws2, min_col=2, min_row=d_start, max_row=d_end))
            c_stack.width = 18
            c_stack.height = 10.5
            for s_idx, a in enumerate(visible_anios):
                if s_idx < len(c_stack.series):
                    c_stack.series[s_idx].graphicalProperties.solidFill = ANIO_HEX.get(a, NAVY)
            ws2.add_chart(c_stack, f"F{chart_y}")

    # ═══════════════════════════════════════════════════════════════════════════
    # HOJA 3: POR ESFM / UA + TOP 15 GRÁFICO
    # ═══════════════════════════════════════════════════════════════════════════
    ws3 = wb.create_sheet("Por_ESFM_UA")
    esfm_headers = [
        "Nº",
        "Departamento",
        "ESFM / Unidad Académica",
        "Esp.",
        *anio_headers,
        "Total Matrícula",
        "% Depto",
        "% Nacional",
    ]
    esfm_widths = [6, 18, 36, 9, *[11 for _ in visible_anios], 15, 11, 12]
    apply_banner(
        ws3,
        "MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — MATRÍCULA POR ESFM / UNIDAD ACADÉMICA",
        subtitle,
        max_col=len(esfm_headers),
    )
    write_headers(ws3, 5, esfm_headers, esfm_widths)
    ws3.freeze_panes = "D6"

    esfm_rows: List[Dict[str, Any]] = []
    for d in deptos:
        tot_d = int(d["anios"]["total"])
        for e in d["esfms"]:
            esfm_rows.append({"depto": d["departamento"], "tot_depto": tot_d, "e": e})
    esfm_rows.sort(key=lambda x: int(x["e"]["anios"]["total"]), reverse=True)

    e_start = 6
    for idx, item in enumerate(esfm_rows):
        r = e_start + idx
        e = item["e"]
        tot_e = int(e["anios"]["total"])
        pct_d = (tot_e / item["tot_depto"]) if item["tot_depto"] > 0 else 0
        pct_n = (tot_e / nat_total) if nat_total > 0 else 0
        vals = [
            idx + 1,
            item["depto"],
            e["esfm"],
            len(e["especialidades"]),
            *[int(e["anios"].get(str(a), 0)) for a in visible_anios],
            tot_e,
            pct_d,
            pct_n,
        ]
        style_row(
            ws3,
            r,
            vals,
            zebra=(idx % 2 == 1),
            left_cols=[2, 3],
            center_cols=[1],
            bold_cols=[3],
            highlight_total_col=len(esfm_headers) - 2,
            pct_cols=[len(esfm_headers) - 1, len(esfm_headers)],
        )
    e_end = e_start + len(esfm_rows) - 1
    if esfm_rows:
        tot_col = len(esfm_headers) - 2
        sum_vals = [
            "",
            "TOTAL GENERAL",
            f"{len(esfm_rows)} ESFM / UA",
            total_esps,
            *[
                f"=SUM({get_column_letter(5 + i)}{e_start}:{get_column_letter(5 + i)}{e_end})"
                for i in range(len(visible_anios))
            ],
            f"=SUM({get_column_letter(tot_col)}{e_start}:{get_column_letter(tot_col)}{e_end})",
            "",
            1.0,
        ]
        write_total_row(
            ws3,
            e_end + 1,
            sum_vals,
            left_cols=[2, 3],
            gold_col=tot_col,
            pct_cols=[len(esfm_headers)],
        )

        top_n = min(15, len(esfm_rows))
        c_esfm = BarChart()
        c_esfm.type = "bar"
        c_esfm.style = 10
        c_esfm.title = f"Top {top_n} ESFM / UA por Matrícula Total"
        c_esfm.x_axis.title = "Estudiantes"
        c_esfm.legend = None
        c_esfm.add_data(
            Reference(ws3, min_col=tot_col, min_row=5, max_row=e_start + top_n - 1),
            titles_from_data=True,
        )
        c_esfm.set_categories(
            Reference(ws3, min_col=3, min_row=e_start, max_row=e_start + top_n - 1)
        )
        c_esfm.width = 22
        c_esfm.height = 12
        c_esfm.dataLabels = DataLabelList()
        c_esfm.dataLabels.showVal = True
        if c_esfm.series:
            c_esfm.series[0].graphicalProperties.solidFill = GOLD
        ws3.add_chart(c_esfm, f"B{e_end + 3}")

    # ═══════════════════════════════════════════════════════════════════════════
    # HOJA 4: POR ESPECIALIDAD + TOP 15 GRÁFICO
    # ═══════════════════════════════════════════════════════════════════════════
    ws4 = wb.create_sheet("Por_Especialidad")
    esp_list = aggregate_especialidades(deptos)
    esp_headers = [
        "Nº",
        "Nivel / Área",
        "Especialidad Oficial (SEP)",
        "Deptos",
        "ESFMs",
        *anio_headers,
        "Total Matrícula",
        "% Nacional",
    ]
    esp_widths = [6, 17, 42, 9, 9, *[11 for _ in visible_anios], 15, 12]
    apply_banner(
        ws4,
        "MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — CONSOLIDADO NACIONAL POR ESPECIALIDAD",
        subtitle,
        max_col=len(esp_headers),
    )
    write_headers(ws4, 5, esp_headers, esp_widths)
    ws4.freeze_panes = "D6"

    s_start = 6
    for idx, esp in enumerate(esp_list):
        r = s_start + idx
        tot_s = int(esp["anios"]["total"])
        pct = (tot_s / nat_total) if nat_total > 0 else 0
        vals = [
            idx + 1,
            esp["nivelLabel"],
            esp["especialidad"],
            esp["deptoCount"],
            esp["esfmCount"],
            *[int(esp["anios"].get(str(a), 0)) for a in visible_anios],
            tot_s,
            pct,
        ]
        style_row(
            ws4,
            r,
            vals,
            zebra=(idx % 2 == 1),
            left_cols=[2, 3],
            center_cols=[1],
            bold_cols=[3],
            highlight_total_col=len(esp_headers) - 1,
            pct_cols=[len(esp_headers)],
        )
    s_end = s_start + len(esp_list) - 1
    if esp_list:
        tot_col = len(esp_headers) - 1
        sum_vals = [
            "",
            "CONSOLIDADO",
            f"{len(esp_list)} Especialidades",
            len(deptos),
            total_esfms,
            *[
                f"=SUM({get_column_letter(6 + i)}{s_start}:{get_column_letter(6 + i)}{s_end})"
                for i in range(len(visible_anios))
            ],
            f"=SUM({get_column_letter(tot_col)}{s_start}:{get_column_letter(tot_col)}{s_end})",
            1.0,
        ]
        write_total_row(
            ws4,
            s_end + 1,
            sum_vals,
            left_cols=[2, 3],
            gold_col=tot_col,
            pct_cols=[len(esp_headers)],
        )

        top_esp = min(15, len(esp_list))
        c_esp = BarChart()
        c_esp.type = "bar"
        c_esp.style = 10
        c_esp.title = f"Top {top_esp} Especialidades por Matrícula Nacional"
        c_esp.x_axis.title = "Estudiantes"
        c_esp.legend = None
        c_esp.add_data(
            Reference(ws4, min_col=tot_col, min_row=5, max_row=s_start + top_esp - 1),
            titles_from_data=True,
        )
        c_esp.set_categories(
            Reference(ws4, min_col=3, min_row=s_start, max_row=s_start + top_esp - 1)
        )
        c_esp.width = 22
        c_esp.height = 12
        c_esp.dataLabels = DataLabelList()
        c_esp.dataLabels.showVal = True
        if c_esp.series:
            c_esp.series[0].graphicalProperties.solidFill = "2563EB"
        ws4.add_chart(c_esp, f"B{s_end + 3}")

    # ═══════════════════════════════════════════════════════════════════════════
    # HOJA 5: DESGLOSE COMPLETO (Depto -> ESFM -> Especialidad)
    # ═══════════════════════════════════════════════════════════════════════════
    ws5 = wb.create_sheet("Desglose_Completo")
    comp_headers = [
        "Nº",
        "Departamento",
        "ESFM / Unidad Académica",
        "Nivel / Área",
        "Especialidad Oficial (SEP)",
        *anio_headers,
        "Total Matrícula",
        "% ESFM",
    ]
    comp_widths = [6, 17, 32, 16, 40, *[11 for _ in visible_anios], 15, 11]
    apply_banner(
        ws5,
        "MINISTERIO DE EDUCACIÓN · DGFM BOLIVIA — DESGLOSE COMPLETO (DEPTO → ESFM → ESPECIALIDAD)",
        subtitle,
        max_col=len(comp_headers),
    )
    write_headers(ws5, 5, comp_headers, comp_widths)
    ws5.freeze_panes = "F6"

    c_start = 6
    row_cursor = c_start
    row_num = 0
    for d in deptos:
        for e in d["esfms"]:
            tot_e = int(e["anios"]["total"])
            for s in e["especialidades"]:
                row_num += 1
                tot_s = int(s["anios"]["total"])
                pct_e = (tot_s / tot_e) if tot_e > 0 else 0
                vals = [
                    row_num,
                    d["departamento"],
                    e["esfm"],
                    s["nivelLabel"],
                    s["especialidad"],
                    *[int(s["anios"].get(str(a), 0)) for a in visible_anios],
                    tot_s,
                    pct_e,
                ]
                style_row(
                    ws5,
                    row_cursor,
                    vals,
                    zebra=(row_num % 2 == 0),
                    left_cols=[2, 3, 4, 5],
                    center_cols=[1],
                    bold_cols=[5],
                    highlight_total_col=len(comp_headers) - 1,
                    pct_cols=[len(comp_headers)],
                )
                row_cursor += 1
    c_end = row_cursor - 1
    if row_num > 0:
        ws5.auto_filter.ref = f"A5:{get_column_letter(len(comp_headers))}{c_end}"
        tot_col = len(comp_headers) - 1
        sum_vals = [
            "",
            "TOTAL NACIONAL",
            f"{total_esfms} ESFM/UA",
            "",
            f"{total_esps} Especialidades",
            *[
                f"=SUM({get_column_letter(6 + i)}{c_start}:{get_column_letter(6 + i)}{c_end})"
                for i in range(len(visible_anios))
            ],
            f"=SUM({get_column_letter(tot_col)}{c_start}:{get_column_letter(tot_col)}{c_end})",
            "",
        ]
        write_total_row(
            ws5,
            c_end + 1,
            sum_vals,
            left_cols=[2, 3, 5],
            gold_col=tot_col,
        )

    wb.save(output_path)


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("Uso: generate_matricula_excel.py <input.json> <output.xlsx>")
    input_path = sys.argv[1]
    output_path = sys.argv[2]
    with open(input_path, "r", encoding="utf-8") as f:
        ctx = json.load(f)
    generate_workbook(ctx, output_path)


if __name__ == "__main__":
    main()
