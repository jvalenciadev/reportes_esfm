#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador de Reporte Ejecutivo de Pertinencia Curricular Docente (SEP - Bolivia)
Genera un archivo Excel (.xlsx) institucional con tablas analíticas y gráficos nativos de alta fidelidad.
"""

import sys
import os
import json
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.chart import PieChart, BarChart, Reference, Series
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import DataPoint

# Paleta oficial institucional
COLOR_NAVY = "0F172A"       # Azul institucional profundo
COLOR_GOLD = "C9A751"       # Acento dorado oficial
COLOR_GOLD_LIGHT = "FDF8ED" # Fondo suave dorado
COLOR_LIGHT_BG = "F8FAFC"   # Fondo gris suave
COLOR_BORDER = "CBD5E1"     # Borde gris claro
COLOR_BORDER_DARK = "94A3B8"# Borde gris medio

# Colores de Rangos de Pertinencia
COLOR_V = "059669"   # Verde - Rango V: Alta Pertinencia (Coincidencia exacta)
COLOR_A = "2563EB"   # Azul - Rango A: Media Pertinencia (Afín PROFE)
COLOR_N = "EA580C"   # Naranja - Rango SPC: Sin Pertinencia al Cargo
COLOR_SIN = "64748B" # Pizarra - Rango SFM: Sin Formación de Maestro

# Estilos reutilizables
font_title = Font(name="Segoe UI", size=14, bold=True, color="FFFFFF")
font_subtitle = Font(name="Segoe UI", size=9, bold=False, color="F8FAFC")
font_section = Font(name="Segoe UI", size=11, bold=True, color="0F172A")
font_header = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
font_data = Font(name="Segoe UI", size=9, bold=False, color="0F172A")
font_bold = Font(name="Segoe UI", size=9, bold=True, color="0F172A")
font_kpi_num = Font(name="Segoe UI", size=15, bold=True, color="0F172A")
font_kpi_lbl = Font(name="Segoe UI", size=8, bold=True, color="64748B")

fill_navy = PatternFill(start_color=COLOR_NAVY, end_color=COLOR_NAVY, fill_type="solid")
fill_gold = PatternFill(start_color=COLOR_GOLD, end_color=COLOR_GOLD, fill_type="solid")
fill_gold_light = PatternFill(start_color=COLOR_GOLD_LIGHT, end_color=COLOR_GOLD_LIGHT, fill_type="solid")
fill_zebra = PatternFill(start_color=COLOR_LIGHT_BG, end_color=COLOR_LIGHT_BG, fill_type="solid")

thin_side = Side(border_style="thin", color=COLOR_BORDER)
border_cell = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
border_double_bottom = Border(left=thin_side, right=thin_side, top=thin_side, bottom=Side(border_style="double", color=COLOR_BORDER_DARK))

align_center = Alignment(horizontal="center", vertical="center")
align_left = Alignment(horizontal="left", vertical="center")
align_right = Alignment(horizontal="right", vertical="center")


def apply_header_banner(ws, title: str, subtitle: str, max_col: int = 10):
    """Inserta el banner superior institucional de dos filas con línea divisoria."""
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    cell_t = ws.cell(row=1, column=1)
    cell_t.value = title
    cell_t.font = font_title
    cell_t.fill = fill_navy
    cell_t.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 30

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max_col)
    cell_s = ws.cell(row=2, column=1)
    cell_s.value = subtitle
    cell_s.font = font_subtitle
    cell_s.fill = fill_navy
    cell_s.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 18

    # Línea dorada separadora
    ws.merge_cells(start_row=3, start_column=1, end_row=3, end_column=max_col)
    cell_line = ws.cell(row=3, column=1)
    cell_line.fill = fill_gold
    ws.row_dimensions[3].height = 3


def adjust_column_widths(ws, min_width=11, padding=3):
    """Autoajusta los anchos de columna para una visualización pulcra."""
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        max_len = 0
        for cell in col:
            # Ignorar filas de banners mergeados
            if cell.row in [1, 2, 3]:
                continue
            if cell.value is not None:
                txt = str(cell.value)
                if len(txt) > max_len and len(txt) < 55:
                    max_len = len(txt)
        ws.column_dimensions[col_letter].width = max(max_len + padding, min_width)


def add_table_footer(ws, row_idx: int, max_col: int, fuente: str, nota: str):
    """Inserta las filas estandarizadas FUENTE y NOTA al pie de cada tabla."""
    ws.merge_cells(start_row=row_idx, start_column=1, end_row=row_idx, end_column=max_col)
    c_f = ws.cell(row=row_idx, column=1, value=f"FUENTE: {fuente}")
    c_f.font = Font(name="Segoe UI", size=8, bold=True, color="334155")
    c_f.alignment = align_left
    ws.row_dimensions[row_idx].height = 16

    ws.merge_cells(start_row=row_idx + 1, start_column=1, end_row=row_idx + 1, end_column=max_col)
    c_n = ws.cell(row=row_idx + 1, column=1, value=f"NOTA: {nota}")
    c_n.font = Font(name="Segoe UI", size=8, italic=True, color="64748B")
    c_n.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
    ws.row_dimensions[row_idx + 1].height = 20


def create_sheet_ficha_tecnica(wb, data):
    """Hoja 0: Ficha Técnica, Metodología, Fuentes y Reglas de Clasificación (Respuesta EIEE)."""
    ws = wb.active
    ws.title = "0. Ficha Técnica y Metodología"
    ws.views.sheetView[0].showGridLines = True

    resumen = data.get("resumen", {})
    tot_v = resumen.get("V", {}).get("docentes", 127560)
    tot_a = resumen.get("A", {}).get("docentes", 23585)
    tot_n = resumen.get("N", {}).get("docentes", 13931)
    tot_sin = resumen.get("SIN", {}).get("docentes", 3682)

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "DOCUMENTO TÉCNICO PRELIMINAR · FICHA METODOLÓGICA DE PERTINENCIA CURRICULAR DOCENTE (CORTE PLANILLA OCTUBRE 2026)",
        max_col=8
    )

    # ── Bloque 1: Definiciones Conceptuales, Unidad de Análisis y Temporalidad
    ws.cell(row=5, column=1, value="1. Marco Conceptual, Unidad de Análisis y Temporalidad").font = font_section
    ficha_rows = [
        ("Estatus del Documento", "Documento Técnico Preliminar (insumo analítico para revisión de EIEE / DGP, no constituye estadística oficial)."),
        ("Gestión y Fecha de Corte", "Gestión 2026 — Corte administrativo: Planilla Octubre 2026 (UIE)."),
        ("Definición Conceptual", "Grado de correspondencia entre la especialidad y nivel de formación académica del docente y el cargo, área curricular y nivel ejercido."),
        ("Definición Operacional", "Cruce SQL entre formación registrada (UIE - formacion) y cargo en planilla (UIE Oct. 2026), evaluado mediante matriz PROFE (4.923 reglas)."),
        ("Unidad de Análisis", "Asignación Docente (par Cargo–Unidad Educativa–Especialidad): 168.758 registros evaluados en Planilla Octubre 2026."),
        ("Universo de Maestros Únicos", "148.997 docentes físicos únicos identificados por Cédula de Identidad (CI)."),
        ("Múltiples Asignaciones", "19.761 registros corresponden a docentes con múltiples asignaciones (distintas UEs, niveles o áreas). Cada asignación se evalúa por separado."),
        ("Cobertura (Subsistema/Dependencia)", "Regular (159.947), Alternativa y Especial (8.647) y 164 sin dato de subsistema. Dependencia y Cargo constan en el padrón base y hoja por UE."),
        ("Tratamiento de Datos Faltantes", "Sin especialidad/formación ESFM (3.682, cond. OTRO) se asignan a SIN; 164 sin subsistema se conservan en total; 1.121 UEs sin lengua figuran 'Sin Registro'."),
    ]
    r_curr = 6
    for idx, (campo, desc) in enumerate(ficha_rows):
        c1 = ws.cell(row=r_curr, column=1, value=campo)
        c1.font = font_bold
        c1.alignment = align_left
        c1.border = border_cell
        c1.fill = fill_gold_light
        ws.merge_cells(start_row=r_curr, start_column=2, end_row=r_curr, end_column=8)
        c2 = ws.cell(row=r_curr, column=2, value=desc)
        c2.font = font_data
        c2.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        for c_i in range(2, 9):
            cell_m = ws.cell(row=r_curr, column=c_i)
            cell_m.border = border_cell
            if idx % 2 == 1:
                cell_m.fill = fill_zebra
        ws.row_dimensions[r_curr].height = 22
        r_curr += 1

    # ── Bloque 2: Fuentes de Información Integradas
    r_curr += 1
    ws.cell(row=r_curr, column=1, value="2. Fuentes de Información, Registros Administrativos y Variables Utilizadas").font = font_section
    r_curr += 1
    h_fuentes = ["Instancia", "Base de Datos / Fuente", "Total Registros", "Variables Clave Integradas", "Mecanismo / Observación Técnica"]
    for c_i, h in enumerate(h_fuentes, start=1):
        col_end = c_i if c_i < 4 else (5 if c_i == 4 else 8)
        col_start = c_i if c_i <= 4 else 6
        if col_start < col_end:
            ws.merge_cells(start_row=r_curr, start_column=col_start, end_row=r_curr, end_column=col_end)
        c = ws.cell(row=r_curr, column=col_start, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        for k in range(col_start, col_end + 1):
            ws.cell(row=r_curr, column=k).border = border_cell
            ws.cell(row=r_curr, column=k).fill = fill_navy
    ws.row_dimensions[r_curr].height = 22
    r_curr += 1

    fuentes_rows = [
        ("UIE", "formacion", 1166218, "Especialidad de formación docente", "Fórmula SQL de homologación por CI"),
        ("UIE", "PLANILLA OCTUBRE 2026", 168758, "ID_UE, CI, Cargo, Nivel, Horas, Sexo, Edad", "Fuente actual de asignaciones evaluadas (148.997 CIs)"),
        ("PROFE", "matriz_especialidad", 4923, "Reglas de clasificación V, A, N, SIN", "Limpieza PROFE y matriz cargo vs. especialidad"),
        ("UIE", "prejubilados", 9355, "Nómina de prejubilación docente", "8.874 prejubilados cruzados en Planilla Oct. 2026"),
        ("SIE", "reportes.sie.gob.bo/reporteestadistico", 17502, "Dependencia, Subsistema, Turno, Nivel Aut., Dir., Cord X/Y", "Cruce territorial por Código SIE (16.308 UEs activas)"),
        ("PLANIFICACIONES", "UES_MATRI_PARALELO-DOCENTES2026.xlsx", 171350, "1º LENGUA ENSEÑANZA, Total estudiantes", "Cruce por Código SIE"),
        ("PLANILLAS", "matricula_ser_2026.xlsx", 126270, "Total estudiantes matriculados", "Validación de matrícula escolar por UE"),
    ]
    for idx, (inst, bdd, tot_r, vars_k, obs_t) in enumerate(fuentes_rows):
        ws.merge_cells(start_row=r_curr, start_column=4, end_row=r_curr, end_column=5)
        ws.merge_cells(start_row=r_curr, start_column=6, end_row=r_curr, end_column=8)
        ws.cell(row=r_curr, column=1, value=inst).alignment = align_center
        ws.cell(row=r_curr, column=2, value=bdd).alignment = align_left
        c_num = ws.cell(row=r_curr, column=3, value=tot_r)
        c_num.alignment = align_right
        c_num.number_format = "#,##0"
        ws.cell(row=r_curr, column=4, value=vars_k).alignment = align_left
        ws.cell(row=r_curr, column=6, value=obs_t).alignment = align_left
        for k in range(1, 9):
            cell = ws.cell(row=r_curr, column=k)
            cell.font = font_data
            cell.border = border_cell
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[r_curr].height = 20
        r_curr += 1

    # ── Bloque 3: Categorías Mutuamente Excluyentes y Exhaustivas
    r_curr += 1
    ws.cell(row=r_curr, column=1, value="3. Categorías de Pertinencia Curricular (Mutuamente Excluyentes y Exhaustivas)").font = font_section
    r_curr += 1
    h_cat = ["Código", "Categoría Estandarizada", "Asignaciones", "% Universo", "Condición Operacional y Criterio de Inclusión"]
    ws.merge_cells(start_row=r_curr, start_column=5, end_row=r_curr, end_column=8)
    for col_s, col_e, h in [(1, 1, h_cat[0]), (2, 2, h_cat[1]), (3, 3, h_cat[2]), (4, 4, h_cat[3]), (5, 8, h_cat[4])]:
        c = ws.cell(row=r_curr, column=col_s, value=h)
        c.font = font_header
        c.alignment = align_center
        for k in range(col_s, col_e + 1):
            ws.cell(row=r_curr, column=k).fill = fill_navy
            ws.cell(row=r_curr, column=k).border = border_cell
    ws.row_dimensions[r_curr].height = 22
    r_curr += 1

    cat_start = r_curr
    cat_tot_row = cat_start + 4
    cats_info = [
        ("PA", "1. Pertinencia académica", tot_v, "La formación acreditada corresponde al nivel y especialidad requeridos (formación inicial docente, PROFOCOM o profesionalización MinEdu)."),
        ("F", "2. Flexibilización", tot_a, "Formación inicial docente en otro nivel o especialidad; designación excepcional tras declararse desierta la 1ª convocatoria."),
        ("DE", "3. Designación excepcional", tot_n, "Docente con formación inicial docente cuya especialidad no corresponde al cargo, pero acredita estudios vinculados (técnico superior, licenciatura o posgrado)."),
        ("DOP", "4. Designación excepcional de otros profesionales", tot_sin, "Profesional sin formación inicial docente en especialidad técnica requerida (mínimo Técnico Medio y 2 años de experiencia certificada)."),
    ]
    for idx, (cod, nom, val, crit) in enumerate(cats_info):
        ws.merge_cells(start_row=r_curr, start_column=5, end_row=r_curr, end_column=8)
        ws.cell(row=r_curr, column=1, value=cod).alignment = align_center
        ws.cell(row=r_curr, column=2, value=nom).alignment = align_left
        c_v = ws.cell(row=r_curr, column=3, value=val)
        c_v.alignment = align_right
        c_v.number_format = "#,##0"
        c_p = ws.cell(row=r_curr, column=4, value=f"=C{r_curr}/$C${cat_tot_row}")
        c_p.alignment = align_right
        c_p.number_format = "0.00%"
        ws.cell(row=r_curr, column=5, value=crit).alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        for k in range(1, 9):
            cell = ws.cell(row=r_curr, column=k)
            cell.font = font_data
            cell.border = border_cell
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[r_curr].height = 24
        r_curr += 1

    # Fila total categorías con fórmula viva
    ws.merge_cells(start_row=r_curr, start_column=5, end_row=r_curr, end_column=8)
    ws.cell(row=r_curr, column=1, value="TOTAL").alignment = align_center
    ws.cell(row=r_curr, column=2, value="UNIVERSO DE ASIGNACIONES EVALUADAS (100% EXHAUSTIVO)").alignment = align_left
    c_tot_c = ws.cell(row=r_curr, column=3, value=f"=SUM(C{cat_start}:C{cat_tot_row-1})")
    c_tot_c.alignment = align_right
    c_tot_c.number_format = "#,##0"
    c_tot_p = ws.cell(row=r_curr, column=4, value=f"=SUM(D{cat_start}:D{cat_tot_row-1})")
    c_tot_p.alignment = align_right
    c_tot_p.number_format = "0.00%"
    ws.cell(row=r_curr, column=5, value="Fórmula: % Alta = V / Total  |  % Pertinencia Vigente (V+A) = (V + A) / Total").alignment = align_left
    for k in range(1, 9):
        cell = ws.cell(row=r_curr, column=k)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
    ws.row_dimensions[r_curr].height = 22

    # ── Bloque 4: Referencia Comparativa Inicial vs EIEE 2025
    r_curr += 2
    ws.cell(row=r_curr, column=1, value="4. Explicación Metodológica de Diferencias vs. Comparación Inicial EIEE (2025)").font = font_section
    r_curr += 1
    h_comp = ["Nivel", "Pertinentes EIEE (2025)", "Total EIEE (2025)", "Pertinencia Oct. 2026 (V + A)", "Total Oct. 2026", "Dif. Pertinentes (V+A)", "Dif. Total", "Causa Metodológica / Temporal"]
    for c_i, h in enumerate(h_comp, start=1):
        c = ws.cell(row=r_curr, column=c_i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[r_curr].height = 24
    r_curr += 1

    comp_rows = [
        ("Inicial", 8829, 10717, 10556, 11169, "Corte Oct. 2026 vs 2025 + inclusión de 1.707 afines A (matriz PROFE)."),
        ("Primaria", 64362, 68707, 66099, 71446, "Corte Oct. 2026 vs 2025 + unidad por asignación (múltiples cargos)."),
        ("Secundaria", 50526, 64926, 67836, 77484, "Corte Oct. 2026 + multiasignaciones de áreas/horas en Secundaria + matriz PROFE."),
    ]
    for idx, (niv, p_eiee, t_eiee, p_prop, t_prop, causa) in enumerate(comp_rows):
        ws.cell(row=r_curr, column=1, value=niv).alignment = align_left
        for c_i, val in [(2, p_eiee), (3, t_eiee), (4, p_prop), (5, t_prop)]:
            c = ws.cell(row=r_curr, column=c_i, value=val)
            c.alignment = align_right
            c.number_format = "#,##0"
        c_dp = ws.cell(row=r_curr, column=6, value=f"=D{r_curr}-B{r_curr}")
        c_dp.alignment = align_right
        c_dp.number_format = "+#,##0;-#,##0;0"
        c_dt = ws.cell(row=r_curr, column=7, value=f"=E{r_curr}-C{r_curr}")
        c_dt.alignment = align_right
        c_dt.number_format = "+#,##0;-#,##0;0"
        ws.cell(row=r_curr, column=8, value=causa).alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        for k in range(1, 9):
            cell = ws.cell(row=r_curr, column=k)
            cell.font = font_data
            cell.border = border_cell
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[r_curr].height = 24
        r_curr += 1

    widths = {"A": 26, "B": 34, "C": 16, "D": 18, "E": 20, "F": 16, "G": 16, "H": 48}
    for col_l, w in widths.items():
        ws.column_dimensions[col_l].width = w

    add_table_footer(
        ws, r_curr + 1, 8,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs) · PLANIFICACIONES (171.350 registros)",
        "Ficha metodológica elaborada para revisión técnica EIEE / DGP. Gestión 2026, corte Planilla Octubre 2026. Documento Técnico Preliminar."
    )


def create_sheet_resumen(wb, data):
    """Hoja 1: Resumen Ejecutivo, Rangos y Desalineación."""
    ws = wb.create_sheet(title="1. Resumen y Rangos")
    ws.views.sheetView[0].showGridLines = True

    resumen = data.get("resumen", {})
    desalineacion = data.get("desalineacion", {})
    totales = resumen.get("TOTAL", {})

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "DOCUMENTO TÉCNICO PRELIMINAR · PERTINENCIA CURRICULAR DOCENTE (CORTE PLANILLA OCTUBRE 2026)",
        max_col=18
    )

    # ── Tarjetas KPI Ejecutivos (Filas 5-6)
    kpis = [
        ("ASIGNACIONES EVALUADAS (CARGO-UE)", totales.get("docentes", 0), 1, 2),
        ("PERTINENCIA VIGENTE (V+A)", resumen.get("V", {}).get("docentes", 0) + resumen.get("A", {}).get("docentes", 0), 3, 4),
        ("UNIDADES EDUCATIVAS", totales.get("ues", 0), 5, 6),
        ("DOCENTES ÚNICOS (CI)", 148997, 7, 8),
    ]

    for title, val, c1, c2 in kpis:
        ws.merge_cells(start_row=5, start_column=c1, end_row=5, end_column=c2)
        cell_lbl = ws.cell(row=5, column=c1)
        cell_lbl.value = title
        cell_lbl.font = font_kpi_lbl
        cell_lbl.alignment = align_center
        cell_lbl.fill = fill_gold_light

        ws.merge_cells(start_row=6, start_column=c1, end_row=6, end_column=c2)
        cell_val = ws.cell(row=6, column=c1)
        cell_val.value = val
        cell_val.font = font_kpi_num
        cell_val.number_format = "#,##0"
        cell_val.alignment = align_center
        cell_val.fill = fill_gold_light

        for r in range(5, 7):
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).border = border_cell

    ws.row_dimensions[5].height = 18
    ws.row_dimensions[6].height = 26

    # ── Bloque 1: Distribución por Rango Normativo (Fila 8)
    ws.cell(row=8, column=1, value="1. Distribución Nacional por Rango de Pertinencia").font = font_section

    headers_rangos = [
        "Rango", "Denominación de Categoría", "Asignaciones", "% Universo",
        "Docentes / Reg.", "UEs", "Estudiantes"
    ]
    start_r = 9
    for col_idx, h in enumerate(headers_rangos, start=1):
        c = ws.cell(row=start_r, column=col_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    rangos_info = [
        ("PA", "1. Pertinencia académica", resumen.get("V", {})),
        ("F", "2. Flexibilización", resumen.get("A", {})),
        ("DE", "3. Designación excepcional", resumen.get("N", {})),
        ("DOP", "4. Designación excepcional de otros profesionales", resumen.get("SIN", {})),
    ]

    tot_row_rangos = start_r + 5
    curr_r = start_r + 1
    for r_code, r_denom, r_data in rangos_info:
        docs = r_data.get("docentes", 0)
        asigs = r_data.get("asignaciones", 0)
        ues = r_data.get("ues", 0)
        est = r_data.get("estudiantes_atendidos", 0)

        ws.cell(row=curr_r, column=1, value=r_code).alignment = align_center
        ws.cell(row=curr_r, column=2, value=r_denom).alignment = align_left
        ws.cell(row=curr_r, column=3, value=docs).number_format = "#,##0"
        ws.cell(row=curr_r, column=4, value=f"=C{curr_r}/$C${tot_row_rangos}").number_format = "0.0%"
        ws.cell(row=curr_r, column=5, value=asigs).number_format = "#,##0"
        ws.cell(row=curr_r, column=6, value=ues).number_format = "#,##0"
        ws.cell(row=curr_r, column=7, value=est).number_format = "#,##0"

        for c in range(1, 8):
            cell = ws.cell(row=curr_r, column=c)
            cell.font = font_data
            cell.border = border_cell
            if c >= 3:
                cell.alignment = align_right

        badge_cell = ws.cell(row=curr_r, column=1)
        badge_cell.font = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
        if r_code == "PA":
            badge_cell.fill = PatternFill(start_color=COLOR_V, end_color=COLOR_V, fill_type="solid")
        elif r_code == "F":
            badge_cell.fill = PatternFill(start_color=COLOR_A, end_color=COLOR_A, fill_type="solid")
        elif r_code == "DE":
            badge_cell.fill = PatternFill(start_color=COLOR_N, end_color=COLOR_N, fill_type="solid")
        else:
            badge_cell.fill = PatternFill(start_color=COLOR_SIN, end_color=COLOR_SIN, fill_type="solid")

        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Fila Total (Fórmulas vivas)
    ws.cell(row=curr_r, column=1, value="TOTAL").alignment = align_center
    ws.cell(row=curr_r, column=2, value="TOTAL ASIGNACIONES EVALUADAS").alignment = align_left
    ws.cell(row=curr_r, column=3, value=f"=SUM(C{start_r+1}:C{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=4, value=f"=SUM(D{start_r+1}:D{curr_r-1})").number_format = "0.0%"
    ws.cell(row=curr_r, column=5, value=f"=SUM(E{start_r+1}:E{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=6, value=totales.get("ues", 0)).number_format = "#,##0"
    ws.cell(row=curr_r, column=7, value=f"=SUM(G{start_r+1}:G{curr_r-1})").number_format = "#,##0"

    for c in range(1, 8):
        cell = ws.cell(row=curr_r, column=c)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if c >= 3:
            cell.alignment = align_right
    ws.row_dimensions[curr_r].height = 22

    add_table_footer(
        ws,
        curr_r + 1,
        7,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones y Formación: 1.166.218 registros) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs).",
        "Unidad de análisis: Asignación Cargo–UE (148.997 docentes únicos por CI). Clasificación exhaustiva: Cat. 1 + Cat. 2 + Cat. 3 + Cat. 4 = 100% del universo evaluado."
    )

    # ── Gráfico 1: PieChart de Distribución de Pertinencia (Limpio, en J8)
    chart_pie = PieChart()
    chart_pie.title = "Distribución de Docentes por Rango de Pertinencia"
    chart_pie.width = 17
    chart_pie.height = 9.5

    data_ref = Reference(ws, min_col=3, min_row=start_r, max_row=start_r + 4)
    cats_ref = Reference(ws, min_col=2, min_row=start_r + 1, max_row=start_r + 4)
    chart_pie.add_data(data_ref, titles_from_data=True)
    chart_pie.set_categories(cats_ref)

    chart_pie.dataLabels = DataLabelList()
    chart_pie.dataLabels.showPercent = True
    chart_pie.dataLabels.showVal = False

    colors = [COLOR_V, COLOR_A, COLOR_N, COLOR_SIN]
    for idx, col_hex in enumerate(colors):
        dp = DataPoint(idx=idx)
        dp.graphicalProperties.solidFill = col_hex
        chart_pie.series[0].data_points.append(dp)

    # Ubicado a la derecha de la tabla en J8 (sin solaparse con nada)
    ws.add_chart(chart_pie, "J8")

    # ── Tabla 2 en Resumen y Rangos: Pertinencia en el lugar de trabajo (3 años)
    tres_nac = data.get("tres_anios", {}).get("nacional", {})
    por_rango_3 = tres_nac.get("por_rango", {})
    if por_rango_3:
        t3_title_r = 18
        ws.cell(
            row=t3_title_r,
            column=1,
            value="2. Pertinencia en el Lugar de Trabajo (≥ 3 años en el mismo cargo)",
        ).font = font_section

        t3_headers = [
            "Rango", "Denominación de Categoría", "≥ 3 Años (SI)", "% del Total 3 Años",
            "< 3 Años (NO)", "Total Rango", "% Permanencia"
        ]
        t3_start = 19
        for col_idx, h in enumerate(t3_headers, start=1):
            c = ws.cell(row=t3_start, column=col_idx, value=h)
            c.font = font_header
            c.fill = fill_navy
            c.alignment = align_center
            c.border = border_cell
        ws.row_dimensions[t3_start].height = 22

        t3_tot_row = t3_start + 5
        t3_rows = [
            ("PA", "1. Pertinencia académica", por_rango_3.get("V", {}), COLOR_V),
            ("F", "2. Flexibilización", por_rango_3.get("A", {}), COLOR_A),
            ("DE", "3. Designación excepcional", por_rango_3.get("N", {}), COLOR_N),
            ("DOP", "4. Designación excepcional de otros profesionales", por_rango_3.get("SIN", {}), COLOR_SIN),
        ]
        r_c = t3_start + 1
        for r_code, r_denom, r_obj, r_hex in t3_rows:
            si_v = r_obj.get("si", 0)
            no_v = r_obj.get("no", 0)
            ws.cell(row=r_c, column=1, value=r_code).alignment = align_center
            ws.cell(row=r_c, column=2, value=r_denom).alignment = align_left
            ws.cell(row=r_c, column=3, value=si_v).number_format = "#,##0"
            ws.cell(row=r_c, column=4, value=f"=C{r_c}/$C${t3_tot_row}").number_format = "0.0%"
            ws.cell(row=r_c, column=5, value=no_v).number_format = "#,##0"
            ws.cell(row=r_c, column=6, value=f"=C{r_c}+E{r_c}").number_format = "#,##0"
            ws.cell(row=r_c, column=7, value=f"=C{r_c}/F{r_c}").number_format = "0.0%"

            for col_i in range(1, 8):
                cell = ws.cell(row=r_c, column=col_i)
                cell.font = font_data
                cell.border = border_cell
                if col_i >= 3:
                    cell.alignment = align_right
            badge = ws.cell(row=r_c, column=1)
            badge.font = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
            badge.fill = PatternFill(start_color=r_hex, end_color=r_hex, fill_type="solid")
            ws.row_dimensions[r_c].height = 20
            r_c += 1

        # Fila Total 3 años
        ws.cell(row=r_c, column=1, value="TOTAL").alignment = align_center
        ws.cell(row=r_c, column=2, value="TOTAL PERTINENCIA EN EL LUGAR DE TRABAJO (3 AÑOS)").alignment = align_left
        ws.cell(row=r_c, column=3, value=f"=SUM(C{t3_start+1}:C{r_c-1})").number_format = "#,##0"
        ws.cell(row=r_c, column=4, value=f"=SUM(D{t3_start+1}:D{r_c-1})").number_format = "0.0%"
        ws.cell(row=r_c, column=5, value=f"=SUM(E{t3_start+1}:E{r_c-1})").number_format = "#,##0"
        ws.cell(row=r_c, column=6, value=f"=SUM(F{t3_start+1}:F{r_c-1})").number_format = "#,##0"
        ws.cell(row=r_c, column=7, value=f"=C{r_c}/F{r_c}").number_format = "0.0%"
        for col_i in range(1, 8):
            cell = ws.cell(row=r_c, column=col_i)
            cell.font = font_bold
            cell.fill = fill_gold_light
            cell.border = border_double_bottom
            if col_i >= 3:
                cell.alignment = align_right
        ws.row_dimensions[r_c].height = 22

        chart_pie_3 = PieChart()
        chart_pie_3.title = "Pertinencia en el Lugar de Trabajo (≥3 años)"
        chart_pie_3.width = 17
        chart_pie_3.height = 9.5
        chart_pie_3.add_data(Reference(ws, min_col=3, min_row=t3_start, max_row=t3_start + 4), titles_from_data=True)
        chart_pie_3.set_categories(Reference(ws, min_col=2, min_row=t3_start + 1, max_row=t3_start + 4))
        chart_pie_3.dataLabels = DataLabelList()
        chart_pie_3.dataLabels.showPercent = True
        chart_pie_3.dataLabels.showVal = False
        for idx, col_hex in enumerate(colors):
            dp = DataPoint(idx=idx)
            dp.graphicalProperties.solidFill = col_hex
            chart_pie_3.series[0].data_points.append(dp)
        ws.add_chart(chart_pie_3, "J28")

    adjust_column_widths(ws)
    ws.column_dimensions["B"].width = 44
    ws.column_dimensions["I"].width = 4  # Columna separadora


def create_sheet_departamentos(wb, data):
    """Hoja 2: Pertinencia Territorial por Departamento con Gráfico al Lado."""
    ws = wb.create_sheet(title="2. Por Departamento")
    ws.views.sheetView[0].showGridLines = True

    deptos = data.get("por_departamento", [])

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "ESTRUCTURA DE PERTINENCIA CURRICULAR POR DEPARTAMENTO (SEP)",
        max_col=22
    )

    ws.cell(row=5, column=1, value="Distribución Territorial de Docentes por Rango de Pertinencia").font = font_section

    headers = [
        "Departamento",
        "1. Pert. Académica",
        "2. Flexibilización",
        "3. Designación Excepcional",
        "4. Otros Profesionales",
        "Total Asignaciones",
        "% PA",
        "% Vigente (PA+F)",
        "UEs"
    ]

    start_r = 6
    for c_idx, h in enumerate(headers, start=1):
        c = ws.cell(row=start_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    curr_r = start_r + 1
    for d in deptos:
        d_name = d.get("departamento", "")
        r = d.get("rangos", {})
        v_doc = r.get("V", {}).get("docentes", 0)
        a_doc = r.get("A", {}).get("docentes", 0)
        n_doc = r.get("N", {}).get("docentes", 0)
        sin_doc = r.get("SIN", {}).get("docentes", 0)
        total_d = v_doc + a_doc + n_doc + sin_doc

        ues_d = d.get("ues", max(r.get(k, {}).get("ues", 0) for k in ["V", "A", "N", "SIN"])) if total_d > 0 else 0

        ws.cell(row=curr_r, column=1, value=d_name).alignment = align_left
        ws.cell(row=curr_r, column=2, value=v_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=3, value=a_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=4, value=n_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=5, value=sin_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=6, value=f"=SUM(B{curr_r}:E{curr_r})").number_format = "#,##0"
        ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=9, value=ues_d).number_format = "#,##0"

        for col_i in range(1, 10):
            cell = ws.cell(row=curr_r, column=col_i)
            cell.font = font_data
            cell.border = border_cell
            if col_i >= 2:
                cell.alignment = align_right
            if (curr_r % 2) == 0:
                cell.fill = fill_zebra

        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Fila Total General (Fórmulas vivas)
    ws.cell(row=curr_r, column=1, value="TOTAL GENERAL NACIONAL").alignment = align_left
    ws.cell(row=curr_r, column=2, value=f"=SUM(B{start_r+1}:B{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=3, value=f"=SUM(C{start_r+1}:C{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=4, value=f"=SUM(D{start_r+1}:D{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=5, value=f"=SUM(E{start_r+1}:E{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=6, value=f"=SUM(F{start_r+1}:F{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=9, value=f"=SUM(I{start_r+1}:I{curr_r-1})").number_format = "#,##0"

    for col_i in range(1, 10):
        cell = ws.cell(row=curr_r, column=col_i)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if col_i >= 2:
            cell.alignment = align_right
    ws.row_dimensions[curr_r].height = 22

    # ── Gráfico 3: Stacked Column Chart colocado a la DERECHA en L5 (Visible inmediatamente)
    chart = BarChart()
    chart.type = "col"
    chart.grouping = "stacked"
    chart.overlap = 100
    chart.title = "Composición de Pertinencia Docente por Departamento"
    chart.width = 20
    chart.height = 11.5

    chart.legend.legendPos = "t"
    chart.x_axis.title = "Departamento"
    chart.y_axis.title = "Cantidad de Docentes"

    data_ref = Reference(ws, min_col=2, min_row=start_r, max_col=5, max_row=start_r + len(deptos))
    cats_ref = Reference(ws, min_col=1, min_row=start_r + 1, max_row=start_r + len(deptos))
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats_ref)

    colors = [COLOR_V, COLOR_A, COLOR_N, COLOR_SIN]
    for idx, s in enumerate(chart.series):
        if idx < len(colors):
            s.graphicalProperties.solidFill = colors[idx]

    # Ubicado al lado de la tabla en L5 (separador columna K)
    ws.add_chart(chart, "L5")

    adjust_column_widths(ws)
    ws.column_dimensions["A"].width = 22
    ws.column_dimensions["K"].width = 4  # Separador visual

    add_table_footer(
        ws, curr_r + 1, 9,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs) · PLANIFICACIONES (171.350 registros)",
        "Unidad de análisis: Asignación Cargo–UE (148.997 docentes únicos por CI). Gestión 2026, corte Planilla Octubre 2026. Documento Técnico Preliminar."
    )


def create_sheet_niveles(wb, data):
    """Hoja 3: Pertinencia por Nivel Educativo con Gráfico al Lado."""
    ws = wb.create_sheet(title="3. Por Nivel Educativo")
    ws.views.sheetView[0].showGridLines = True

    niveles = data.get("por_nivel", [])

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "PERTINENCIA CURRICULAR POR NIVEL Y SUBSISTEMA EDUCATIVO",
        max_col=22
    )

    ws.cell(row=5, column=1, value="Distribución por Nivel de Enseñanza").font = font_section

    headers = [
        "Nivel Educativo",
        "1. Pert. Académica",
        "2. Flexibilización",
        "3. Designación Excepcional",
        "4. Otros Profesionales",
        "Total Asignaciones",
        "% PA",
        "% Vigente (PA+F)",
        "UEs"
    ]

    start_r = 6
    for c_idx, h in enumerate(headers, start=1):
        c = ws.cell(row=start_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    curr_r = start_r + 1
    for n in niveles:
        n_name = n.get("nivel", "")
        r = n.get("rangos", {})
        v_doc = r.get("V", {}).get("docentes", 0)
        a_doc = r.get("A", {}).get("docentes", 0)
        n_doc = r.get("N", {}).get("docentes", 0)
        sin_doc = r.get("SIN", {}).get("docentes", 0)
        total_n = v_doc + a_doc + n_doc + sin_doc

        ues_n = n.get("ues", max(r.get(k, {}).get("ues", 0) for k in ["V", "A", "N", "SIN"])) if total_n > 0 else 0

        ws.cell(row=curr_r, column=1, value=n_name).alignment = align_left
        ws.cell(row=curr_r, column=2, value=v_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=3, value=a_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=4, value=n_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=5, value=sin_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=6, value=f"=SUM(B{curr_r}:E{curr_r})").number_format = "#,##0"
        ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=9, value=ues_n).number_format = "#,##0"

        for col_i in range(1, 10):
            cell = ws.cell(row=curr_r, column=col_i)
            cell.font = font_data
            cell.border = border_cell
            if col_i >= 2:
                cell.alignment = align_right
            if (curr_r % 2) == 0:
                cell.fill = fill_zebra

        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Fila Total General (Fórmulas vivas)
    tot_ues_nac = data.get("resumen", {}).get("TOTAL", {}).get("ues", 16308)

    ws.cell(row=curr_r, column=1, value="TOTAL GENERAL NACIONAL").alignment = align_left
    ws.cell(row=curr_r, column=2, value=f"=SUM(B{start_r+1}:B{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=3, value=f"=SUM(C{start_r+1}:C{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=4, value=f"=SUM(D{start_r+1}:D{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=5, value=f"=SUM(E{start_r+1}:E{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=6, value=f"=SUM(F{start_r+1}:F{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=9, value=tot_ues_nac).number_format = "#,##0"

    for col_i in range(1, 10):
        cell = ws.cell(row=curr_r, column=col_i)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if col_i >= 2:
            cell.alignment = align_right
    ws.row_dimensions[curr_r].height = 22

    # Nota técnica aclaratoria
    curr_r += 1
    ws.merge_cells(start_row=curr_r, start_column=1, end_row=curr_r, end_column=9)
    note_cell = ws.cell(row=curr_r, column=1, value="* NOTA TÉCNICA: Los establecimientos educativos en Bolivia suelen impartir múltiples niveles (Inicial, Primaria, Secundaria). La columna 'UEs' reporta los establecimientos con presencia en cada nivel; el Total Nacional corresponde a las 16.308 Unidades Educativas únicas del país (Catálogo SIE).")
    note_cell.font = Font(name="Segoe UI", size=8, italic=True, color="64748B")
    note_cell.alignment = align_left

    add_table_footer(
        ws, curr_r + 1, 9,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs) · PLANIFICACIONES (171.350 registros)",
        "Unidad de análisis: Asignación Cargo–UE (148.997 docentes únicos por CI). Gestión 2026, corte Planilla Octubre 2026. Documento Técnico Preliminar."
    )

    # ── Gráfico 4: Columna agrupada colocado a la DERECHA en L5
    chart = BarChart()
    chart.type = "col"
    chart.title = "Docentes por Nivel Educativo y Rango de Pertinencia"
    chart.width = 19
    chart.height = 10.5
    chart.legend.legendPos = "t"
    chart.x_axis.title = "Nivel Educativo"
    chart.y_axis.title = "Docentes"

    data_ref = Reference(ws, min_col=2, min_row=start_r, max_col=5, max_row=start_r + len(niveles))
    cats_ref = Reference(ws, min_col=1, min_row=start_r + 1, max_row=start_r + len(niveles))
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats_ref)

    colors = [COLOR_V, COLOR_A, COLOR_N, COLOR_SIN]
    for idx, s in enumerate(chart.series):
        if idx < len(colors):
            s.graphicalProperties.solidFill = colors[idx]

    ws.add_chart(chart, "L5")

    adjust_column_widths(ws)
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["K"].width = 4  # Separador visual


def create_sheet_especialidades(wb, data):
    """Hoja 4: Matriz Detallada por Especialidad Oficial Docente con Gráfico Top 10."""
    ws = wb.create_sheet(title="4. Por Especialidad")
    ws.views.sheetView[0].showGridLines = True

    especialidades = data.get("por_especialidad", [])

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "PERTINENCIA POR ESPECIALIDAD ACADÉMICA DEL MAGISTERIO (SEP)",
        max_col=22
    )

    ws.cell(row=5, column=1, value="Matriz Analítica de Especialidades de Egresados ESFM/Normal").font = font_section

    headers = [
        "Especialidad de Formación",
        "1. Pert. Académica",
        "2. Flexibilización",
        "3. Designación Excepcional",
        "4. Otros Profesionales",
        "Total Asignaciones",
        "% PA",
        "% Vigente (PA+F)",
        "UEs"
    ]

    start_r = 6
    for c_idx, h in enumerate(headers, start=1):
        c = ws.cell(row=start_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    curr_r = start_r + 1
    for esp in especialidades:
        esp_name = esp.get("especialidad", "")
        r = esp.get("rangos") or esp
        v_doc = r.get("V", {}).get("docentes", 0)
        a_doc = r.get("A", {}).get("docentes", 0)
        n_doc = r.get("N", {}).get("docentes", 0)
        sin_doc = r.get("SIN", {}).get("docentes", 0)
        ues_e = esp.get("ues", 0)

        ws.cell(row=curr_r, column=1, value=esp_name).alignment = align_left
        ws.cell(row=curr_r, column=2, value=v_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=3, value=a_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=4, value=n_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=5, value=sin_doc).number_format = "#,##0"
        ws.cell(row=curr_r, column=6, value=f"=SUM(B{curr_r}:E{curr_r})").number_format = "#,##0"
        ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
        ws.cell(row=curr_r, column=9, value=ues_e).number_format = "#,##0"

        for col_i in range(1, 10):
            cell = ws.cell(row=curr_r, column=col_i)
            cell.font = font_data
            cell.border = border_cell
            if col_i >= 2:
                cell.alignment = align_right
            if (curr_r % 2) == 0:
                cell.fill = fill_zebra

        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Total General (Fórmulas vivas)
    ws.cell(row=curr_r, column=1, value="TOTAL GENERAL").alignment = align_left
    ws.cell(row=curr_r, column=2, value=f"=SUM(B{start_r+1}:B{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=3, value=f"=SUM(C{start_r+1}:C{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=4, value=f"=SUM(D{start_r+1}:D{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=5, value=f"=SUM(E{start_r+1}:E{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=6, value=f"=SUM(F{start_r+1}:F{curr_r-1})").number_format = "#,##0"
    ws.cell(row=curr_r, column=7, value=f"=IF(F{curr_r}>0,B{curr_r}/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=8, value=f"=IF(F{curr_r}>0,(B{curr_r}+C{curr_r})/F{curr_r},0)").number_format = "0.0%"
    ws.cell(row=curr_r, column=9, value=f"=SUM(I{start_r+1}:I{curr_r-1})").number_format = "#,##0"

    for col_i in range(1, 10):
        cell = ws.cell(row=curr_r, column=col_i)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if col_i >= 2:
            cell.alignment = align_right
    ws.row_dimensions[curr_r].height = 22

    # ── Gráfico 5: Barras Horizontales Top 8 Especialidades por Docentes (en L5)
    chart = BarChart()
    chart.type = "bar"
    chart.title = "Top Especialidades con Mayor Volumen Docente"
    chart.width = 19
    chart.height = 13
    chart.legend = None

    chart.x_axis.title = "Docentes"
    chart.y_axis.title = "Especialidad"

    # Tomar las primeras 8 especialidades (que concentran el mayor volumen)
    max_top = min(8, len(especialidades))
    data_ref = Reference(ws, min_col=6, min_row=start_r, max_row=start_r + max_top)
    cats_ref = Reference(ws, min_col=1, min_row=start_r + 1, max_row=start_r + max_top)
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats_ref)

    chart.dataLabels = DataLabelList()
    chart.dataLabels.showVal = True

    if chart.series:
        chart.series[0].graphicalProperties.solidFill = COLOR_A

    ws.add_chart(chart, "L5")

    adjust_column_widths(ws)
    ws.column_dimensions["A"].width = 48
    ws.column_dimensions["K"].width = 4  # Separador visual

    add_table_footer(
        ws, curr_r + 1, 9,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs) · PLANIFICACIONES (171.350 registros)",
        "Unidad de análisis: Asignación Cargo–UE agrupada en 22 especialidades oficiales ESFM. Gestión 2026, corte Planilla Octubre 2026. Documento Técnico Preliminar."
    )


def create_sheet_cruzada(wb, data):
    """Hoja 5: Matriz Territorial Cruzada Especialidad x Departamento."""
    ws = wb.create_sheet(title="5. Territorial Cruzado")
    ws.views.sheetView[0].showGridLines = True

    especialidades = data.get("por_especialidad", [])
    deptos = ["BENI", "CHUQUISACA", "COCHABAMBA", "LA PAZ", "ORURO", "PANDO", "POTOSI", "SANTA CRUZ", "TARIJA"]

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "MATRIZ TERRITORIAL CRUZADA: ESPECIALIDAD VS DEPARTAMENTO (TOTAL DOCENTES)",
        max_col=12
    )

    ws.cell(row=5, column=1, value="Distribución Geográfica de Docentes por Especialidad").font = font_section

    headers = ["Especialidad de Formación"] + deptos + ["TOTAL NACIONAL"]
    start_r = 6
    for c_idx, h in enumerate(headers, start=1):
        c = ws.cell(row=start_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    totales_deptos = {d: 0 for d in deptos}
    gran_total = 0

    curr_r = start_r + 1
    for esp in especialidades:
        esp_name = esp.get("especialidad", "")
        por_dep = esp.get("por_departamento", {})

        row_total = 0
        ws.cell(row=curr_r, column=1, value=esp_name).alignment = align_left

        for idx, d in enumerate(deptos, start=2):
            val = por_dep.get(d, {}).get("total", 0)
            ws.cell(row=curr_r, column=idx, value=val).number_format = "#,##0"
            row_total += val
            totales_deptos[d] += val

        ws.cell(row=curr_r, column=len(deptos) + 2, value=row_total).number_format = "#,##0"
        gran_total += row_total

        for col_i in range(1, len(deptos) + 3):
            cell = ws.cell(row=curr_r, column=col_i)
            cell.font = font_data
            cell.border = border_cell
            if col_i >= 2:
                cell.alignment = align_right
            if (curr_r % 2) == 0:
                cell.fill = fill_zebra

        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Fila Total Departamento
    ws.cell(row=curr_r, column=1, value="TOTAL GENERAL").alignment = align_left
    for idx, d in enumerate(deptos, start=2):
        ws.cell(row=curr_r, column=idx, value=totales_deptos[d]).number_format = "#,##0"
    ws.cell(row=curr_r, column=len(deptos) + 2, value=gran_total).number_format = "#,##0"

    for col_i in range(1, len(deptos) + 3):
        cell = ws.cell(row=curr_r, column=col_i)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if col_i >= 2:
            cell.alignment = align_right
    ws.row_dimensions[curr_r].height = 22

    adjust_column_widths(ws)
    ws.column_dimensions["A"].width = 48

    add_table_footer(
        ws, curr_r + 1, len(deptos) + 2,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs)",
        "Distribución territorial de docentes por especialidad ESFM y departamento. Gestión 2026, corte Planilla Octubre 2026. Documento Técnico Preliminar."
    )


def create_sheet_ue(wb, ue_data):
    """Hoja 4: Padrón Consolidado de Pertinencia por Unidad Educativa / UA con Geolocalización."""
    ws = wb.create_sheet(title="4. Pertinencia por UE")
    ws.views.sheetView[0].showGridLines = True

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "DOCUMENTO TÉCNICO PRELIMINAR · PERTINENCIA CURRICULAR POR UNIDAD EDUCATIVA / UA (CORTE OCT. 2026)",
        max_col=28
    )

    cant_ue = f"{len(ue_data):,}".replace(",", ".")
    ws.cell(row=5, column=1, value=f"Padrón Consolidado por Unidad Educativa / UA ({cant_ue} Establecimientos)").font = font_section

    # Colores de encabezado por grupo temático
    fill_grp_pert = PatternFill(start_color="1E3A5F", end_color="1E3A5F", fill_type="solid")   # Azul oscuro - rangos
    fill_grp_prejub = PatternFill(start_color="92400E", end_color="92400E", fill_type="solid")  # Ámbar oscuro - prejub
    fill_grp_jub = PatternFill(start_color="065F46", end_color="065F46", fill_type="solid")     # Verde oscuro - a jubilar
    fill_grp_3anios = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid")  # Índigo oscuro - 3 años

    # Fila 6: Grupos de cabecera (merge)
    GRP_ROW = 6
    DATA_ROW = 7

    # Definición de grupos: (texto, col_inicio, col_fin, fill)
    grupos = [
        ("Identificación UE / UA", 1, 14, fill_navy),
        ("Rangos de Pertinencia", 15, 20, fill_grp_pert),
        ("Prejubilados por Rango", 21, 25, fill_grp_prejub),
        ("A Jubilar (≥59 años) por Rango", 26, 30, fill_grp_jub),
        ("Pertinencia en el lugar de trabajo (3 años)", 31, 35, fill_grp_3anios),
    ]
    for txt, c1, c2, fill in grupos:
        ws.merge_cells(start_row=GRP_ROW, start_column=c1, end_row=GRP_ROW, end_column=c2)
        c = ws.cell(row=GRP_ROW, column=c1, value=txt)
        c.font = font_header
        c.fill = fill
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[GRP_ROW].height = 18

    # Fila 7: Cabeceras detalladas
    headers = [
        # Identificación (1-14) - Lengua Enseñanza, Identidad Territorial y Área de Trabajo
        "Código SIE", "Departamento", "Distrito Educativo", "Unidad Educativa / UA",
        "Subsistema", "Nivel Autorizado", "1º Lengua Enseñanza", "Identidad Territorial", "Área de Trabajo", "Turno", "Dependencia", "Dirección",
        "Cord X", "Cord Y",
        # Rangos (15-20)
        "Estudiantes", "PA · Pert. Acad.", "F · Flexibiliz.", "DE · Desig. Excep.", "DOP · Otros Prof.", "Total Doc.",
        # Prejubilados (21-25)
        "Prejub. Total", "Prejub. PA", "Prejub. F", "Prejub. DE", "Prejub. DOP",
        # A Jubilar (26-30)
        "A Jubilar Total", "Jub. PA", "Jub. F", "Jub. DE", "Jub. DOP",
        # Pertinencia en el lugar de trabajo 3 años (31-35)
        "3 Años Total", "3 Años PA", "3 Años F", "3 Años DE", "3 Años DOP",
    ]
    for c_idx, h in enumerate(headers, start=1):
        c = ws.cell(row=DATA_ROW, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[DATA_ROW].height = 28
    ws.freeze_panes = f"A{DATA_ROW + 1}"

    # Totales acumuladores
    tot_est = tot_v = tot_a = tot_n = tot_sin = tot_doc = 0
    tot_pj = tot_pj_v = tot_pj_a = tot_pj_n = tot_pj_sin = 0
    tot_jb = tot_jb_v = tot_jb_a = tot_jb_n = tot_jb_sin = 0
    tot_t3 = tot_t3_v = tot_t3_a = tot_t3_n = tot_t3_sin = 0
    curr_r = DATA_ROW + 1

    for row_idx, item in enumerate(ue_data):
        fill_curr = fill_zebra if row_idx % 2 == 1 else None
        v = item.get("docentes_alta_v", 0)
        a = item.get("docentes_media_a", 0)
        n = item.get("docentes_baja_n", 0)
        sin = item.get("docentes_sin_pertinencia", 0)
        total = item.get("total_docentes", 0)
        est = item.get("estudiantes", 0)
        pj = item.get("prejubilados", 0)
        pj_v = item.get("prejub_v", 0)
        pj_a = item.get("prejub_a", 0)
        pj_n = item.get("prejub_spc", 0)
        pj_sin = item.get("prejub_sfm", 0)
        jb = item.get("a_jubilar", 0)
        jb_v = item.get("jub_v", 0)
        jb_a = item.get("jub_a", 0)
        jb_n = item.get("jub_spc", 0)
        jb_sin = item.get("jub_sfm", 0)
        t3 = item.get("tres_anios_si", 0)
        t3_v = item.get("tres_anios_pa", 0)
        t3_a = item.get("tres_anios_f", 0)
        t3_n = item.get("tres_anios_de", 0)
        t3_sin = item.get("tres_anios_dop", 0)

        tot_est += est; tot_v += v; tot_a += a; tot_n += n; tot_sin += sin; tot_doc += total
        tot_pj += pj; tot_pj_v += pj_v; tot_pj_a += pj_a; tot_pj_n += pj_n; tot_pj_sin += pj_sin
        tot_jb += jb; tot_jb_v += jb_v; tot_jb_a += jb_a; tot_jb_n += jb_n; tot_jb_sin += jb_sin
        tot_t3 += t3; tot_t3_v += t3_v; tot_t3_a += t3_a; tot_t3_n += t3_n; tot_t3_sin += t3_sin

        vals = [
            (item.get("cod_ue", ""), align_center, "@"),
            (item.get("departamento", ""), align_left, "@"),
            (item.get("distrito", ""), align_left, "@"),
            (item.get("ue", ""), align_left, "@"),
            (item.get("subsistema", "Regular"), align_left, "@"),
            (item.get("nivel_autorizado", ""), align_left, "@"),
            (item.get("lengua_ensenanza", "Sin Registro"), align_left, "@"),
            (item.get("identidad_territorial", "Sin Registro"), align_left, "@"),
            (item.get("area_trabajo", "Sin Registro"), align_center, "@"),
            (item.get("turno", ""), align_center, "@"),
            (item.get("dependencia", ""), align_center, "@"),
            (item.get("direccion", ""), align_left, "@"),
            (item.get("cord_x"), align_right, "0.0000000"),
            (item.get("cord_y"), align_right, "0.0000000"),
            # Rangos
            (est, align_right, "#,##0"),
            (v, align_right, "#,##0"),
            (a, align_right, "#,##0"),
            (n, align_right, "#,##0"),
            (sin, align_right, "#,##0"),
            (total, align_right, "#,##0"),
            # Prejubilados
            (pj, align_right, "#,##0"),
            (pj_v, align_right, "#,##0"),
            (pj_a, align_right, "#,##0"),
            (pj_n, align_right, "#,##0"),
            (pj_sin, align_right, "#,##0"),
            # A Jubilar
            (jb, align_right, "#,##0"),
            (jb_v, align_right, "#,##0"),
            (jb_a, align_right, "#,##0"),
            (jb_n, align_right, "#,##0"),
            (jb_sin, align_right, "#,##0"),
            # Pertinencia en el lugar de trabajo (3 años)
            (t3, align_right, "#,##0"),
            (t3_v, align_right, "#,##0"),
            (t3_a, align_right, "#,##0"),
            (t3_n, align_right, "#,##0"),
            (t3_sin, align_right, "#,##0"),
        ]

        for col_i, (val, al, num_fmt) in enumerate(vals, start=1):
            cell = ws.cell(row=curr_r, column=col_i, value=val)
            cell.font = font_data
            cell.alignment = al
            cell.border = border_cell
            cell.number_format = num_fmt
            if fill_curr:
                cell.fill = fill_curr

        ws.row_dimensions[curr_r].height = 18
        curr_r += 1

    # Fila de Totales
    ws.merge_cells(start_row=curr_r, start_column=1, end_row=curr_r, end_column=14)
    ws.cell(row=curr_r, column=1, value="TOTAL CONSOLIDADO NACIONAL").font = font_bold
    ws.cell(row=curr_r, column=1).alignment = align_center

    tot_vals = [
        (15, tot_est, "#,##0"),
        (16, tot_v, "#,##0"),
        (17, tot_a, "#,##0"),
        (18, tot_n, "#,##0"),
        (19, tot_sin, "#,##0"),
        (20, tot_doc, "#,##0"),
        (21, tot_pj, "#,##0"),
        (22, tot_pj_v, "#,##0"),
        (23, tot_pj_a, "#,##0"),
        (24, tot_pj_n, "#,##0"),
        (25, tot_pj_sin, "#,##0"),
        (26, tot_jb, "#,##0"),
        (27, tot_jb_v, "#,##0"),
        (28, tot_jb_a, "#,##0"),
        (29, tot_jb_n, "#,##0"),
        (30, tot_jb_sin, "#,##0"),
        (31, tot_t3, "#,##0"),
        (32, tot_t3_v, "#,##0"),
        (33, tot_t3_a, "#,##0"),
        (34, tot_t3_n, "#,##0"),
        (35, tot_t3_sin, "#,##0"),
    ]
    for c_i, val, num_fmt in tot_vals:
        cell = ws.cell(row=curr_r, column=c_i, value=val)
        cell.font = font_bold
        cell.alignment = align_right
        cell.number_format = num_fmt

    for c_i in range(1, 36):
        cell = ws.cell(row=curr_r, column=c_i)
        cell.fill = fill_gold_light
        cell.border = border_double_bottom

    ws.row_dimensions[curr_r].height = 24
    ws.auto_filter.ref = f"A{DATA_ROW}:AI{curr_r - 1}"

    add_table_footer(
        ws, curr_r + 1, 35,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (matriz_especialidad: 4.923 reglas) · SIE (17.502 UEs)",
        "Padrón consolidado por UE/UA con 1º Lengua, Identidad Territorial, Área de Trabajo, Prejubilados, A Jubilar y Pertinencia en el lugar de trabajo (3 años)."
    )

    col_widths = {
        "A": 13, "B": 15, "C": 20, "D": 34, "E": 16, "F": 24,
        "G": 22, "H": 20, "I": 18, "J": 12, "K": 14, "L": 26, "M": 14, "N": 14,
        "O": 14, "P": 13, "Q": 13, "R": 14, "S": 14, "T": 14,
        "U": 14, "V": 12, "W": 12, "X": 12, "Y": 12,
        "Z": 14, "AA": 12, "AB": 12, "AC": 12, "AD": 12,
        "AE": 14, "AF": 12, "AG": 12, "AH": 12, "AI": 12,
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width


def create_sheet_rural_urbano(wb, data: dict):
    """Crea la hoja de Pertinencia Curricular por Área Rural vs Urbana por Departamento."""
    deptos_area = data.get("por_departamento_area", [])
    por_area = data.get("por_area", {})
    if not deptos_area:
        return

    ws = wb.create_sheet(title="Rural vs Urbano")
    apply_header_banner(
        ws,
        "PERTINENCIA CURRICULAR POR ÁREA: RURAL VS URBANA POR DEPARTAMENTO",
        "Diagnóstico Comparativo de Idoneidad Curricular Docente · Sistema Educativo Plurinacional (SEP)",
        max_col=10,
    )

    # KPIs Superiores
    r_info = por_area.get("RURAL", {})
    u_info = por_area.get("URBANA", {})

    r_doc = r_info.get("docentes", 0)
    u_doc = u_info.get("docentes", 0)
    tot_doc = r_doc + u_doc

    r_alta = r_info.get("pct_alta", 0.0)
    u_alta = u_info.get("pct_alta", 0.0)
    brecha_nac = round(u_alta - r_alta, 2)

    kpis = [
        ("ÁREA RURAL NACIONAL", f"{r_doc:,.0f} doc. ({r_info.get('pct_del_total', 0)}%)", f"{r_alta}% 1. Pert. Académica", COLOR_GOLD_LIGHT),
        ("ÁREA URBANA NACIONAL", f"{u_doc:,.0f} doc. ({u_info.get('pct_del_total', 0)}%)", f"{u_alta}% 1. Pert. Académica", "EFF6FF"),
        ("BRECHA TERRITORIAL", f"{brecha_nac:+.2f} pp diferencia", "Urbana vs Rural", "F0FDF4"),
    ]

    for k_i, (k_t, k_v1, k_v2, k_bg) in enumerate(kpis):
        col_st = 1 + k_i * 3
        col_en = col_st + 2
        ws.merge_cells(start_row=5, start_column=col_st, end_row=5, end_column=col_en)
        ws.merge_cells(start_row=6, start_column=col_st, end_row=6, end_column=col_en)
        ws.merge_cells(start_row=7, start_column=col_st, end_row=7, end_column=col_en)

        c1 = ws.cell(row=5, column=col_st, value=k_t)
        c1.font = font_kpi_lbl
        c1.alignment = align_center

        c2 = ws.cell(row=6, column=col_st, value=k_v1)
        c2.font = font_kpi_num
        c2.alignment = align_center

        c3 = ws.cell(row=7, column=col_st, value=k_v2)
        c3.font = font_bold
        c3.alignment = align_center

        k_fill = PatternFill(start_color=k_bg, end_color=k_bg, fill_type="solid")
        for r_x in range(5, 8):
            for c_x in range(col_st, col_en + 1):
                cell = ws.cell(row=r_x, column=c_x)
                cell.fill = k_fill
                cell.border = border_cell

    # Tabla de Datos por Departamento
    headers = [
        "Departamento",
        "Asignaciones Evaluadas",
        "Doc. Rural",
        "% Rural",
        "1. Pert. Acad. Rural (%)",
        "Doc. Urbano",
        "% Urbano",
        "1. Pert. Acad. Urbano (%)",
        "Brecha (U - R)",
        "Prioridad Rural (Cat. 2+3)",
    ]

    start_r = 9
    for col_idx, h_text in enumerate(headers, 1):
        cell = ws.cell(row=start_r, column=col_idx, value=h_text)
        cell.font = font_header
        cell.fill = fill_navy
        cell.alignment = align_center
        cell.border = border_cell
    ws.row_dimensions[start_r].height = 24

    curr_r = start_r + 1
    for idx, d in enumerate(deptos_area):
        row_fill = fill_zebra if idx % 2 == 1 else PatternFill(fill_type=None)

        vals = [
            (d["departamento"], align_left, "@"),
            (d["total_docentes"], align_right, "#,##0"),
            (d["rural"]["docentes"], align_right, "#,##0"),
            (d["pct_rural_del_depto"] / 100.0, align_center, "0.0%"),
            (d["rural"]["pct_alta"] / 100.0, align_right, "0.0%"),
            (d["urbana"]["docentes"], align_right, "#,##0"),
            (d["pct_urbana_del_depto"] / 100.0, align_center, "0.0%"),
            (d["urbana"]["pct_alta"] / 100.0, align_right, "0.0%"),
            (d["brecha_alta_urbano_rural"], align_center, "+0.0;-0.0;0.0"),
            (d["rural"]["prioridad_formacion"], align_right, "#,##0"),
        ]

        for col_idx, (v_val, v_al, v_fmt) in enumerate(vals, 1):
            cell = ws.cell(row=curr_r, column=col_idx, value=v_val)
            cell.font = font_data
            cell.alignment = v_al
            cell.border = border_cell
            cell.number_format = v_fmt
            if row_fill.fill_type:
                cell.fill = row_fill
        ws.row_dimensions[curr_r].height = 19
        curr_r += 1

    # Fila de Totales
    total_r = curr_r
    ws.cell(row=total_r, column=1, value="TOTAL NACIONAL").font = font_bold
    ws.cell(row=total_r, column=1).alignment = align_left

    ws.cell(row=total_r, column=2, value=f"=SUM(B{start_r+1}:B{total_r-1})").number_format = "#,##0"
    ws.cell(row=total_r, column=3, value=f"=SUM(C{start_r+1}:C{total_r-1})").number_format = "#,##0"
    ws.cell(row=total_r, column=4, value=f"=C{total_r}/B{total_r}").number_format = "0.0%"
    ws.cell(row=total_r, column=5, value=r_alta / 100.0).number_format = "0.0%"
    ws.cell(row=total_r, column=6, value=f"=SUM(F{start_r+1}:F{total_r-1})").number_format = "#,##0"
    ws.cell(row=total_r, column=7, value=f"=F{total_r}/B{total_r}").number_format = "0.0%"
    ws.cell(row=total_r, column=8, value=u_alta / 100.0).number_format = "0.0%"
    ws.cell(row=total_r, column=9, value=brecha_nac).number_format = "+0.0;-0.0;0.0"
    ws.cell(row=total_r, column=10, value=f"=SUM(J{start_r+1}:J{total_r-1})").number_format = "#,##0"

    for c_i in range(1, 11):
        cell = ws.cell(row=total_r, column=c_i)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if c_i not in [1, 4, 7, 9]:
            cell.alignment = align_right
        elif c_i in [4, 7, 9]:
            cell.alignment = align_center

    ws.row_dimensions[total_r].height = 22
    ws.auto_filter.ref = f"A{start_r}:J{total_r - 1}"

    add_table_footer(
        ws, total_r + 1, 10,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · SIE (17.502 UEs con georreferencia Rural/Urbano) · PROFE (4.923 reglas)",
        "Brecha calculada en puntos porcentuales (Urbano - Rural) sobre tasa de 1. Pertinencia académica. Gestión 2026. Documento Técnico Preliminar."
    )

    # Gráfico Nativo de Excel: Barras Comparativas Rural vs Urbano (% Alta Pertinencia)
    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = "Tasa de Pertinencia Académica (Cat. 1): Rural vs Urbana por Departamento (%)"
    chart.y_axis.title = "% 1. Pert. Académica"
    chart.x_axis.title = "Departamento"
    chart.width = 19
    chart.height = 11

    # Referencias de datos: Columnas E (Alta Rural) y H (Alta Urbano)
    # Categorías: Columna A (Departamentos)
    data_ref_r = Reference(ws, min_col=5, min_row=start_r, max_row=total_r - 1)
    data_ref_u = Reference(ws, min_col=8, min_row=start_r, max_row=total_r - 1)
    cats_ref = Reference(ws, min_col=1, min_row=start_r + 1, max_row=total_r - 1)

    chart.add_data(data_ref_r, titles_from_data=True)
    chart.add_data(data_ref_u, titles_from_data=True)
    chart.set_categories(cats_ref)

    if chart.series and len(chart.series) >= 2:
        chart.series[0].graphicalProperties.solidFill = COLOR_N  # Ámbar Rural
        chart.series[1].graphicalProperties.solidFill = COLOR_A  # Azul Urbano

    ws.add_chart(chart, "B21")

    # ── Sección 2 dentro de Rural_vs_Urbano: Área de Trabajo (Rural - Urbana - Urbano-Provincial) ──
    at_data = data.get("area_trabajo", {})
    at_deptos = at_data.get("por_departamento", [])
    if at_deptos:
        at_sec_r = 44
        ws.cell(
            row=at_sec_r,
            column=1,
            value="DESGLOSE OFICIAL POR ÁREA DE TRABAJO: RURAL · URBANA · URBANO-PROVINCIAL",
        ).font = font_section
        at_hdr_r = at_sec_r + 1
        at_headers = [
            "Departamento",
            "Rural",
            "Urbana",
            "Urbano-Provincial",
            "Total Doc.",
            "% Rural",
            "% Urbana",
            "% Urb.-Prov.",
            "Cat. 1 Rural",
            "Cat. 1 Urb.-Prov.",
        ]
        ws.row_dimensions[at_hdr_r].height = 24
        for col_idx, h_text in enumerate(at_headers, 1):
            c = ws.cell(row=at_hdr_r, column=col_idx, value=h_text)
            c.font = font_header
            c.fill = fill_navy
            c.alignment = align_center
            c.border = border_cell

        at_start = at_hdr_r + 1
        for idx, d in enumerate(at_deptos):
            rr = at_start + idx
            tot_at = d.get("total", 0) or 1
            r_cnt = d.get("rural", 0)
            u_cnt = d.get("urbana", 0)
            up_cnt = d.get("urbano_provincial", 0)
            at_vals = [
                (d.get("departamento", ""), align_left, "@"),
                (r_cnt, align_right, "#,##0"),
                (u_cnt, align_right, "#,##0"),
                (up_cnt, align_right, "#,##0"),
                (d.get("total", 0), align_right, "#,##0"),
                (r_cnt / tot_at, align_center, "0.0%"),
                (u_cnt / tot_at, align_center, "0.0%"),
                (up_cnt / tot_at, align_center, "0.0%"),
                (d.get("rural_v", 0), align_right, "#,##0"),
                (d.get("urbano_provincial_v", 0), align_right, "#,##0"),
            ]
            for col_idx, (v_val, v_al, v_fmt) in enumerate(at_vals, 1):
                cell = ws.cell(row=rr, column=col_idx, value=v_val)
                cell.font = font_bold if col_idx in (1, 5) else font_data
                cell.alignment = v_al
                cell.border = border_cell
                cell.number_format = v_fmt
                if idx % 2 == 1:
                    cell.fill = fill_zebra
            ws.row_dimensions[rr].height = 19

        at_end = at_start + len(at_deptos) - 1
        at_tot_r = at_end + 1
        ws.cell(row=at_tot_r, column=1, value="TOTAL NACIONAL").font = font_bold
        ws.cell(row=at_tot_r, column=1).alignment = align_left
        for ci in [2, 3, 4, 5, 9, 10]:
            col_let = get_column_letter(ci)
            c = ws.cell(row=at_tot_r, column=ci, value=f"=SUM({col_let}{at_start}:{col_let}{at_end})")
            c.number_format = "#,##0"
            c.alignment = align_right
        for ci, src_c in [(6, "B"), (7, "C"), (8, "D")]:
            c = ws.cell(row=at_tot_r, column=ci, value=f"={src_c}{at_tot_r}/E{at_tot_r}")
            c.number_format = "0.0%"
            c.alignment = align_center
        for ci in range(1, 11):
            c = ws.cell(row=at_tot_r, column=ci)
            c.font = font_bold
            c.fill = fill_gold_light
            c.border = border_double_bottom

        chart_at = BarChart()
        chart_at.type = "col"
        chart_at.style = 10
        chart_at.title = "Docentes por Área de Trabajo: Rural vs Urbana vs Urbano-Provincial"
        chart_at.y_axis.title = "Docentes"
        chart_at.x_axis.title = "Departamento"
        chart_at.width = 20
        chart_at.height = 11
        chart_at.add_data(
            Reference(ws, min_col=2, max_col=4, min_row=at_hdr_r, max_row=at_end),
            titles_from_data=True,
        )
        chart_at.set_categories(Reference(ws, min_col=1, min_row=at_start, max_row=at_end))
        if len(chart_at.series) >= 3:
            chart_at.series[0].graphicalProperties.solidFill = COLOR_V
            chart_at.series[1].graphicalProperties.solidFill = COLOR_A
            chart_at.series[2].graphicalProperties.solidFill = COLOR_GOLD
        ws.add_chart(chart_at, f"B{at_tot_r + 2}")

    # Anchos de columna
    col_widths = {
        "A": 18,
        "B": 15,
        "C": 14,
        "D": 12,
        "E": 15,
        "F": 14,
        "G": 12,
        "H": 15,
        "I": 15,
        "J": 20,
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width


def create_sheet_jubilacion(wb, data):
    """Hoja adicional: Estadísticas de Prejubilación y Jubilación por Departamento y Distrito."""
    ws = wb.create_sheet(title="Prejubilación y Jubilación")
    ws.views.sheetView[0].showGridLines = True

    jub_data = data.get("jubilacion", {})
    nacional = jub_data.get("nacional", {})
    por_depto = jub_data.get("por_departamento", [])
    por_distrito = jub_data.get("por_distrito", [])

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "DOCUMENTO TÉCNICO PRELIMINAR · PREJUBILACIÓN Y JUBILACIÓN DOCENTE (CORTE PLANILLA OCT. 2026)",
        max_col=12
    )

    # KPIs Nacionales (fila 5-6)
    tot_nacional = nacional.get("total", 1)
    kpis = [
        ("ASIGNACIONES EVALUADAS", tot_nacional, 1, 2),
        ("EN JUBILACIÓN (SI)", nacional.get("jubilacion", 0), 3, 4),
        ("EN PREJUBILACIÓN (SI)", nacional.get("prejubilacion", 0), 5, 6),
        ("% JUBILACIÓN", round(nacional.get("jubilacion", 0) / tot_nacional * 100, 2) if tot_nacional > 0 else 0.0, 7, 8),
    ]
    for title, val, c1, c2 in kpis:
        ws.merge_cells(start_row=5, start_column=c1, end_row=5, end_column=c2)
        cell_lbl = ws.cell(row=5, column=c1, value=title)
        cell_lbl.font = font_kpi_lbl
        cell_lbl.alignment = align_center
        cell_lbl.fill = fill_gold_light

        ws.merge_cells(start_row=6, start_column=c1, end_row=6, end_column=c2)
        cell_val = ws.cell(row=6, column=c1, value=val)
        cell_val.font = font_kpi_num
        cell_val.number_format = "0.00%" if title.startswith("%") else "#,##0"
        cell_val.alignment = align_center
        cell_val.fill = fill_gold_light

        for r in range(5, 7):
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).border = border_cell

    ws.row_dimensions[5].height = 18
    ws.row_dimensions[6].height = 26

    # --- Tabla por Departamento ---
    ws.cell(row=8, column=1, value="1. Jubilación y Prejubilación por Departamento").font = font_section

    h_depto = ["Departamento", "Total Docentes", "Jubilación (SI)", "% Jubilación", "Prejubilación (SI)", "% Prejubilación", "Pendientes Jubilación"]
    start_r = 9
    for c_idx, h in enumerate(h_depto, start=1):
        c = ws.cell(row=start_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[start_r].height = 22

    curr_r = start_r + 1
    for idx, d in enumerate(por_depto):
        total_d = d.get("total", 1)
        jub_d = d.get("jubilacion", 0)
        pjub_d = d.get("prejubilacion", 0)
        pct_j = jub_d / total_d if total_d > 0 else 0.0
        pct_pj = pjub_d / total_d if total_d > 0 else 0.0
        pendiente = total_d - jub_d

        row_vals = [d.get("departamento", ""), total_d, jub_d, pct_j, pjub_d, pct_pj, pendiente]
        for c_idx, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=curr_r, column=c_idx, value=val)
            cell.font = font_data
            cell.border = border_cell
            if c_idx == 1:
                cell.alignment = align_left
            elif c_idx in [4, 6]:
                cell.number_format = "0.00%"
                cell.alignment = align_right
            else:
                cell.number_format = "#,##0"
                cell.alignment = align_right
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Fila total departamentos
    tot_jub = sum(d.get("jubilacion", 0) for d in por_depto)
    tot_pjub = sum(d.get("prejubilacion", 0) for d in por_depto)
    tot_all = nacional.get("total", 1)
    tot_row = ["TOTAL NACIONAL", tot_all, tot_jub, tot_jub / tot_all if tot_all > 0 else 0.0,
               tot_pjub, tot_pjub / tot_all if tot_all > 0 else 0.0, tot_all - tot_jub]
    for c_idx, val in enumerate(tot_row, start=1):
        cell = ws.cell(row=curr_r, column=c_idx, value=val)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        cell.alignment = align_right if c_idx > 1 else align_left
        if c_idx in [4, 6]:
            cell.number_format = "0.00%"
        elif c_idx != 1:
            cell.number_format = "#,##0"
    ws.row_dimensions[curr_r].height = 22
    depto_end_r = curr_r
    add_table_footer(
        ws, curr_r + 1, 7,
        "UIE (Planilla Octubre 2026: indicadores de Jubilación y Prejubilación) · SIE (Distritos Educativos)",
        "Cobertura nacional de docentes en edad o trámite de jubilación y prejubilación por departamento. Corte Octubre 2026."
    )
    curr_r += 4

    # --- Tabla Top 20 Distritos por Jubilación ---
    ws.cell(row=curr_r, column=1, value="2. Top 20 Distritos con Mayor Jubilación Docente").font = font_section
    curr_r += 1

    h_dist = ["Departamento", "Distrito", "Total Docentes", "Jubilación (SI)", "% Jubilación", "Prejubilación (SI)", "% Prejubilación"]
    for c_idx, h in enumerate(h_dist, start=1):
        c = ws.cell(row=curr_r, column=c_idx, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[curr_r].height = 22
    dist_start_r = curr_r
    curr_r += 1

    top20 = sorted(por_distrito, key=lambda x: x.get("jubilacion", 0), reverse=True)[:20]
    for idx, dist in enumerate(top20):
        total_dt = dist.get("total", 1)
        jub_dt = dist.get("jubilacion", 0)
        pjub_dt = dist.get("prejubilacion", 0)
        row_vals = [dist.get("departamento", ""), dist.get("distrito", ""), total_dt,
                    jub_dt, jub_dt / total_dt if total_dt > 0 else 0.0,
                    pjub_dt, pjub_dt / total_dt if total_dt > 0 else 0.0]
        for c_idx, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=curr_r, column=c_idx, value=val)
            cell.font = font_data
            cell.border = border_cell
            if c_idx in [1, 2]:
                cell.alignment = align_left
            elif c_idx in [5, 7]:
                cell.number_format = "0.00%"
                cell.alignment = align_right
            else:
                cell.number_format = "#,##0"
                cell.alignment = align_right
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    add_table_footer(
        ws, curr_r + 1, 7,
        "UIE (Planilla Octubre 2026: indicadores de Jubilación y Prejubilación) · SIE (Distritos Educativos)",
        "Top 20 distritos educativos ordenados por mayor volumen absoluto de docentes con condición de jubilación."
    )

    # --- Gráfico: Jubilación vs Prejubilación por Departamento ---
    chart = BarChart()
    chart.type = "col"
    chart.title = "Jubilación vs Prejubilación por Departamento"
    chart.y_axis.title = "Docentes"
    chart.x_axis.title = "Departamento"
    chart.width = 22
    chart.height = 12
    chart.legend.legendPos = "t"

    data_ref_j = Reference(ws, min_col=3, min_row=start_r, max_row=depto_end_r - 1)
    data_ref_pj = Reference(ws, min_col=5, min_row=start_r, max_row=depto_end_r - 1)
    cats_ref = Reference(ws, min_col=1, min_row=start_r + 1, max_row=depto_end_r - 1)
    chart.add_data(data_ref_j, titles_from_data=True)
    chart.add_data(data_ref_pj, titles_from_data=True)
    chart.set_categories(cats_ref)

    chart.dataLabels = DataLabelList()
    chart.dataLabels.showVal = True

    if len(chart.series) >= 2:
        chart.series[0].graphicalProperties.solidFill = COLOR_N    # Naranja - Jubilación
        chart.series[1].graphicalProperties.solidFill = COLOR_A    # Azul - Prejubilación

    ws.add_chart(chart, "I8")

    # Anchos de columna
    ws.column_dimensions["A"].width = 18
    ws.column_dimensions["B"].width = 28
    ws.column_dimensions["C"].width = 16
    ws.column_dimensions["D"].width = 16
    ws.column_dimensions["E"].width = 15
    ws.column_dimensions["F"].width = 18
    ws.column_dimensions["G"].width = 15
    ws.column_dimensions["H"].width = 4  # Separador


def create_sheet_prejub_genero(wb, data):
    """Hoja adicional: Análisis Estratégico de No Prejubilados x No Pertinentes y Composición de Género."""
    ws = wb.create_sheet(title="No Prejubilados y Género")
    ws.views.sheetView[0].showGridLines = True

    pj_data = data.get("prejubilacion_pertinencia", {})
    gen_data = data.get("genero", {})
    nac_pj = pj_data.get("nacional", {})
    depto_pj = pj_data.get("por_departamento", [])
    nac_gen = gen_data.get("nacional", {})
    depto_gen = gen_data.get("por_departamento", [])

    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN - ESTADO PLURINACIONAL DE BOLIVIA",
        "ANÁLISIS DE NO PREJUBILADOS X NO PERTINENTES Y COMPOSICIÓN DE GÉNERO (SEP)",
        max_col=14
    )

    tot_padron = nac_pj.get("total_docentes", 168758)
    no_prejub = nac_pj.get("no_prejubilados", {})
    prejub = nac_pj.get("prejubilados", {})
    fem = nac_gen.get("femenino", {})
    masc = nac_gen.get("masculino", {})

    # Tarjetas KPI (Filas 5-6)
    kpis = [
        ("ASIGNACIONES EVALUADAS", tot_padron, "#,##0", 1, 2),
        ("DOCENTES ACTIVOS (NO PREJUBILADOS)", no_prejub.get("total", 0), "#,##0", 3, 4),
        ("NO PREJUBILADOS EN DESIG. EXCEPCIONAL (CAT. 3+4)", nac_pj.get("no_prejubilados_no_pertinentes", 0), "#,##0", 5, 7),
        ("% NO PERTINENTE EN SERVICIO ACTIVO", nac_pj.get("pct_no_prejubilados_no_pertinentes_sobre_no_prejub", 0) / 100.0, "0.00%", 8, 9),
        ("DOCENTES MUJERES", fem.get("total", 0), "#,##0", 10, 11),
        ("DOCENTES VARONES", masc.get("total", 0), "#,##0", 12, 13)
    ]

    for title, val, num_fmt, c1, c2 in kpis:
        ws.merge_cells(start_row=5, start_column=c1, end_row=5, end_column=c2)
        cell_lbl = ws.cell(row=5, column=c1, value=title)
        cell_lbl.font = font_kpi_lbl
        cell_lbl.alignment = align_center
        cell_lbl.fill = fill_gold_light

        ws.merge_cells(start_row=6, start_column=c1, end_row=6, end_column=c2)
        cell_val = ws.cell(row=6, column=c1, value=val)
        cell_val.font = font_kpi_num
        cell_val.number_format = num_fmt
        cell_val.alignment = align_center
        cell_val.fill = fill_gold_light

        for r in range(5, 7):
            for c in range(c1, c2 + 1):
                ws.cell(row=r, column=c).border = border_cell

    ws.row_dimensions[5].height = 18
    ws.row_dimensions[6].height = 26

    # ── Tabla 1: Matriz Nacional: Condición de Prejubilación y Jubilación vs Pertinencia (Fila 8)
    curr_r = 8
    ws.cell(row=curr_r, column=1, value="1. Matriz Nacional: Condición de Prejubilación y Jubilación vs Pertinencia Curricular").font = font_section
    curr_r += 1

    en_ejercicio = nac_pj.get("en_ejercicio", {})
    cand_jub = nac_pj.get("candidatos_jubilacion", {})

    h_matriz = [
        "Condición Docente", "Total Planillas SEP", "1. Pert. Acad.", "2. Flexibiliz.", "3. Desig. Excep.", "4. Otros Prof.",
        "% 1. Pert. Académica"
    ]
    for c_i, h in enumerate(h_matriz, start=1):
        c = ws.cell(row=curr_r, column=c_i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[curr_r].height = 22
    curr_r += 1

    filas_matriz = [
        ("Docentes en Ejercicio", en_ejercicio),
        ("Docentes Candidatos a Jubilación (≥59 años)", cand_jub),
        ("Docentes en Proceso de Prejubilación", prejub),
    ]

    for label, item in filas_matriz:
        t = item.get("total", 0)
        v = item.get("V", 0)
        a = item.get("A", 0)
        n = item.get("N", 0)
        sin = item.get("SIN", 0)
        pct_v = (v / t) if t > 0 else 0.0

        vals = [label, t, v, a, n, sin, pct_v]
        for c_i, val in enumerate(vals, start=1):
            cell = ws.cell(row=curr_r, column=c_i, value=val)
            cell.font = font_data
            cell.border = border_cell
            if c_i == 1:
                cell.alignment = align_left
            elif c_i == 7:
                cell.alignment = align_right
                cell.number_format = "0.00%"
            else:
                cell.alignment = align_right
                cell.number_format = "#,##0"
        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    # Total Nacional Matriz
    t_tot = tot_padron
    v_tot = en_ejercicio.get("V", 0) + cand_jub.get("V", 0) + prejub.get("V", 0)
    a_tot = en_ejercicio.get("A", 0) + cand_jub.get("A", 0) + prejub.get("A", 0)
    n_tot = en_ejercicio.get("N", 0) + cand_jub.get("N", 0) + prejub.get("N", 0)
    sin_tot = en_ejercicio.get("SIN", 0) + cand_jub.get("SIN", 0) + prejub.get("SIN", 0)
    pct_v_tot = (v_tot / t_tot) if t_tot > 0 else 0.0

    tot_vals_m = ["TOTAL GENERAL NACIONAL", t_tot, v_tot, a_tot, n_tot, sin_tot, pct_v_tot]
    for c_i, val in enumerate(tot_vals_m, start=1):
        cell = ws.cell(row=curr_r, column=c_i, value=val)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        if c_i == 1:
            cell.alignment = align_left
        elif c_i == 7:
            cell.alignment = align_right
            cell.number_format = "0.00%"
        else:
            cell.alignment = align_right
            cell.number_format = "#,##0"
    ws.row_dimensions[curr_r].height = 22
    add_table_footer(
        ws, curr_r + 1, 7,
        "UIE (Planilla Octubre 2026: 168.758 asignaciones) · PROFE (4.923 reglas)",
        "Desglose nacional: Docentes en Ejercicio, Candidatos a Jubilación (≥59 años) y Prejubilados (trámite Compensación de Cotizaciones sin aporte a Gestora). Documento Técnico Preliminar."
    )
    curr_r += 4

    # ── Tabla 2: Prejubilados por Departamento y Rango de Pertinencia
    ws.cell(row=curr_r, column=1, value="2. Docentes en Proceso de Prejubilación por Departamento y Rango de Pertinencia").font = font_section
    curr_r += 1

    h_depto_pj = [
        "Departamento", "Total Planillas SEP", "Total Prejubilados",
        "1. Pert. Acad.", "2. Flexibiliz.", "3. Desig. Excep.", "4. Otros Prof."
    ]
    for c_i, h in enumerate(h_depto_pj, start=1):
        c = ws.cell(row=curr_r, column=c_i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[curr_r].height = 22
    start_depto_r = curr_r
    curr_r += 1

    sum_pj_tot = sum_pj_v = sum_pj_a = sum_pj_n = sum_pj_sin = 0
    for idx, d in enumerate(depto_pj):
        d_nom = d.get("departamento", "")
        tot_d = d.get("total", 0)
        pj_t = d.get("prejubilados", 0)
        pj_v = d.get("prejub_v", 0)
        pj_a = d.get("prejub_a", 0)
        pj_n = d.get("prejub_n", 0)
        pj_sin = d.get("prejub_sin", 0)

        sum_pj_tot += pj_t; sum_pj_v += pj_v; sum_pj_a += pj_a; sum_pj_n += pj_n; sum_pj_sin += pj_sin

        row_vals = [d_nom, tot_d, pj_t, pj_v, pj_a, pj_n, pj_sin]
        for c_i, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=curr_r, column=c_i, value=val)
            cell.font = font_data
            cell.border = border_cell
            cell.alignment = align_left if c_i == 1 else align_right
            if c_i > 1:
                cell.number_format = "#,##0"
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    end_depto_r = curr_r - 1

    tot_row_pj = ["TOTAL NACIONAL", tot_padron, sum_pj_tot, sum_pj_v, sum_pj_a, sum_pj_n, sum_pj_sin]
    for c_i, val in enumerate(tot_row_pj, start=1):
        cell = ws.cell(row=curr_r, column=c_i, value=val)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        cell.alignment = align_left if c_i == 1 else align_right
        if c_i > 1:
            cell.number_format = "#,##0"
    ws.row_dimensions[curr_r].height = 22
    add_table_footer(
        ws, curr_r + 1, 7,
        "UIE (Planilla Octubre 2026) · PROFE (matriz_especialidad)",
        "Prejubilados (trámite de Compensación de Cotizaciones sin aporte a Gestora) desglosados por departamento y categoría oficial (1-4)."
    )
    curr_r += 4

    # ── Tabla 3: Candidatos a Jubilación (≥59 años) por Departamento y Rango de Pertinencia
    ws.cell(row=curr_r, column=1, value="3. Docentes Candidatos a Jubilación (≥59 años) por Departamento y Rango de Pertinencia").font = font_section
    curr_r += 1

    h_depto_jb = [
        "Departamento", "Total Planillas SEP", "Total A Jubilar",
        "1. Pert. Acad.", "2. Flexibiliz.", "3. Desig. Excep.", "4. Otros Prof."
    ]
    for c_i, h in enumerate(h_depto_jb, start=1):
        c = ws.cell(row=curr_r, column=c_i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell
    ws.row_dimensions[curr_r].height = 22
    curr_r += 1

    sum_jb_tot = sum_jb_v = sum_jb_a = sum_jb_n = sum_jb_sin = 0
    for idx, d in enumerate(depto_pj):
        d_nom = d.get("departamento", "")
        tot_d = d.get("total", 0)
        jb_t = d.get("jub_total", 0)
        jb_v = d.get("jub_v", 0)
        jb_a = d.get("jub_a", 0)
        jb_n = d.get("jub_n", 0)
        jb_sin = d.get("jub_sin", 0)

        sum_jb_tot += jb_t; sum_jb_v += jb_v; sum_jb_a += jb_a; sum_jb_n += jb_n; sum_jb_sin += jb_sin

        row_vals = [d_nom, tot_d, jb_t, jb_v, jb_a, jb_n, jb_sin]
        for c_i, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=curr_r, column=c_i, value=val)
            cell.font = font_data
            cell.border = border_cell
            cell.alignment = align_left if c_i == 1 else align_right
            if c_i > 1:
                cell.number_format = "#,##0"
            if idx % 2 == 1:
                cell.fill = fill_zebra
        ws.row_dimensions[curr_r].height = 20
        curr_r += 1

    tot_row_jb = ["TOTAL NACIONAL", tot_padron, sum_jb_tot, sum_jb_v, sum_jb_a, sum_jb_n, sum_jb_sin]
    for c_i, val in enumerate(tot_row_jb, start=1):
        cell = ws.cell(row=curr_r, column=c_i, value=val)
        cell.font = font_bold
        cell.fill = fill_gold_light
        cell.border = border_double_bottom
        cell.alignment = align_left if c_i == 1 else align_right
        if c_i > 1:
            cell.number_format = "#,##0"
    ws.row_dimensions[curr_r].height = 22
    add_table_footer(
        ws, curr_r + 1, 7,
        "UIE (Planilla Octubre 2026) · PROFE (matriz_especialidad)",
        "Docentes de 59 años en adelante (A Jubilar) desglosados por departamento y categoría oficial (1-4)."
    )
    curr_r += 2

    # Gráfico de Barras: Prejubilados por Departamento (Total Prejubilados - Columna C)
    chart = BarChart()
    chart.type = "col"
    chart.title = "Docentes en Proceso de Prejubilación por Departamento"
    chart.y_axis.title = "Docentes Prejubilados"
    chart.x_axis.title = "Departamento"
    chart.width = 18
    chart.height = 10
    chart.legend = None

    data_ref_np = Reference(ws, min_col=3, min_row=start_depto_r, max_row=end_depto_r)
    cats_ref_np = Reference(ws, min_col=1, min_row=start_depto_r + 1, max_row=end_depto_r)
    chart.add_data(data_ref_np, titles_from_data=True)
    chart.set_categories(cats_ref_np)

    chart.dataLabels = DataLabelList()
    chart.dataLabels.showVal = True

    if chart.series:
        chart.series[0].graphicalProperties.solidFill = COLOR_N

    ws.add_chart(chart, "J8")

    # Anchos de columna
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 16
    ws.column_dimensions["C"].width = 16
    ws.column_dimensions["D"].width = 22
    ws.column_dimensions["E"].width = 18
    ws.column_dimensions["F"].width = 16
    ws.column_dimensions["G"].width = 16
    ws.column_dimensions["H"].width = 18
    ws.column_dimensions["I"].width = 4



def create_sheet_distritos(wb: openpyxl.Workbook, data: dict):
    """Hoja: Consolidado por Distrito Educativo (Pertinencia PA/F/DE/DOP, Permanencia 3+ Años desagregada y Lenguas)."""
    distritos = data.get("por_distrito", [])
    if not distritos:
        return

    ws = wb.create_sheet("Por_Distrito")
    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN · DGFM — CONSOLIDADO DE PERTINENCIA POR DISTRITO EDUCATIVO",
        f"Desglose de {len(distritos)} distritos educativos · Rangos PA/F/DE/DOP, Pertinencia en el lugar de trabajo (3 años) y Lenguas Originarias",
        max_col=19,
    )

    # Fila 5: Agrupadores temáticos
    fill_grp_3 = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid")
    grupos = [
        ("Identificación Territorial", 1, 5, fill_navy),
        ("Rangos de Pertinencia (PA / F / DE / DOP)", 6, 10, PatternFill(start_color="1E3A5F", end_color="1E3A5F", fill_type="solid")),
        ("Pertinencia en el lugar de trabajo (3 años)", 11, 16, fill_grp_3),
        ("Identidad Territorial y Lengua", 17, 19, PatternFill(start_color="065F46", end_color="065F46", fill_type="solid")),
    ]
    ws.row_dimensions[5].height = 19
    for txt, c1, c2, fl in grupos:
        ws.merge_cells(start_row=5, start_column=c1, end_row=5, end_column=c2)
        cg = ws.cell(row=5, column=c1, value=txt)
        cg.font = font_header
        cg.fill = fl
        cg.alignment = align_center
        cg.border = border_cell

    headers = [
        "Departamento",
        "Distrito Educativo",
        "Municipio Ref.",
        "UEs / UAs",
        "Docentes",
        "PA · 1. Pert. Acad.",
        "F · 2. Flexibiliz.",
        "DE · 3. Desig. Excep.",
        "DOP · 4. Otros Prof.",
        "% PA",
        "3 Años Total",
        "3 Años PA",
        "3 Años F",
        "3 Años DE",
        "3 Años DOP",
        "% ≥3 Años",
        "Identidad Territorial",
        "Doc. Lengua Orig.",
        "Lengua Orig. Principal",
    ]
    ws.row_dimensions[6].height = 28
    for c_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=6, column=c_idx, value=h)
        cell.font = font_header
        cell.fill = fill_navy
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border_cell

    ws.freeze_panes = "C7"

    start_r = 7
    for idx, d in enumerate(distritos):
        r = start_r + idx
        ws.row_dimensions[r].height = 19
        vals = [
            d.get("departamento", ""),
            d.get("distrito", ""),
            d.get("municipio", ""),
            d.get("ues", 0),
            d.get("docentes", 0),
            d.get("V", 0),
            d.get("A", 0),
            d.get("N", 0),
            d.get("SIN", 0),
            (d.get("pct_v", 0) or 0) / 100.0,
            d.get("tres_anios_si", 0),
            d.get("tres_anios_pa", 0),
            d.get("tres_anios_f", 0),
            d.get("tres_anios_de", 0),
            d.get("tres_anios_dop", 0),
            (d.get("pct_tres_anios", 0) or 0) / 100.0,
            d.get("identidad_territorial", "Sin Registro"),
            d.get("lengua_originaria_doc", 0),
            d.get("lengua_principal", "CASTELLANO"),
        ]
        for c_idx, val in enumerate(vals, start=1):
            c = ws.cell(row=r, column=c_idx, value=val)
            c.font = font_bold if c_idx == 2 else font_data
            c.border = border_cell
            if idx % 2 == 1:
                c.fill = fill_zebra
            if c_idx in (1, 2, 3, 17, 19):
                c.alignment = align_left
            elif c_idx in (10, 16):
                c.alignment = align_right
                c.number_format = "0.0%"
            else:
                c.alignment = align_right
                c.number_format = "#,##0"

    end_r = start_r + len(distritos) - 1
    ws.auto_filter.ref = f"A6:S{end_r}"

    # Fila total
    tot_r = end_r + 1
    ws.row_dimensions[tot_r].height = 22
    ws.cell(row=tot_r, column=1, value="TOTAL NACIONAL").font = font_header
    ws.cell(row=tot_r, column=1).fill = fill_navy
    ws.cell(row=tot_r, column=2, value=f"{len(distritos)} Distritos").font = font_header
    ws.cell(row=tot_r, column=2).fill = fill_navy
    ws.cell(row=tot_r, column=3, value="").fill = fill_navy
    for col_i in [4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 18]:
        col_let = get_column_letter(col_i)
        c = ws.cell(row=tot_r, column=col_i, value=f"=SUM({col_let}{start_r}:{col_let}{end_r})")
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_right
        c.number_format = "#,##0"
    # Porcentajes totales
    c_p1 = ws.cell(row=tot_r, column=10, value=f"=F{tot_r}/E{tot_r}")
    c_p1.font = font_header
    c_p1.fill = fill_navy
    c_p1.alignment = align_right
    c_p1.number_format = "0.0%"
    c_p3 = ws.cell(row=tot_r, column=16, value=f"=K{tot_r}/E{tot_r}")
    c_p3.font = font_header
    c_p3.fill = fill_navy
    c_p3.alignment = align_right
    c_p3.number_format = "0.0%"
    ws.cell(row=tot_r, column=17, value="").fill = fill_navy
    ws.cell(row=tot_r, column=19, value="").fill = fill_navy

    widths = [16, 28, 22, 11, 12, 14, 14, 15, 15, 10, 13, 12, 11, 12, 12, 11, 20, 15, 22]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def create_sheet_lenguas_etnias(wb: openpyxl.Workbook, data: dict):
    """Hoja: 1º Lengua de Enseñanza y Etnias / Naciones Originarias."""
    leng_data = data.get("lenguas")
    if not leng_data:
        return

    ws = wb.create_sheet("Lenguas_y_Etnias")
    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN · DGFM — 1º LENGUA DE ENSEÑANZA Y ETNIAS ORIGINARIAS",
        "Distribución lingüística y cultural en Unidades Educativas cruzada con Pertinencia y Permanencia >=3 años",
        max_col=11,
    )

    res = leng_data.get("resumen", {})
    ws.cell(row=5, column=1, value="1. RESUMEN NACIONAL DE COBERTURA LINGÜÍSTICA").font = font_section
    res_headers = ["Modalidad Lingüística", "Docentes", "% Padrón"]
    for i, h in enumerate(res_headers, start=1):
        c = ws.cell(row=6, column=i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell

    tot_l = res.get("total", 1) or 1
    res_rows = [
        ("Solo Castellano", res.get("solo_castellano", 0)),
        ("Bilingüe / Lengua Originaria (Etnias)", res.get("bilingue_originaria", 0)),
        ("Sin Registro de Lengua", res.get("sin_registro", 0)),
    ]
    for idx, (lbl, val) in enumerate(res_rows):
        r = 7 + idx
        c1 = ws.cell(row=r, column=1, value=lbl)
        c2 = ws.cell(row=r, column=2, value=val)
        c3 = ws.cell(row=r, column=3, value=val / tot_l)
        c1.font, c2.font, c3.font = font_bold, font_data, font_data
        c2.number_format, c3.number_format = "#,##0", "0.0%"
        c1.border = c2.border = c3.border = border_cell

    # Tabla 2: Desglose por Lengua / Etnia Individual
    ws.cell(row=12, column=1, value="2. DESGLOSE POR LENGUA / ETNIA DECLARADA").font = font_section
    l_headers = [
        "Lengua / Etnia",
        "Tipo",
        "Docentes",
        "UEs",
        "1. Pert. Acad.",
        "2. Flexibiliz.",
        "3. Desig. Excep.",
        "4. Otros Prof.",
        "% Cat. 1",
        ">=3 Años (SI)",
    ]
    for i, h in enumerate(l_headers, start=1):
        c = ws.cell(row=13, column=i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell

    top_lengs = leng_data.get("top_lenguas", [])
    l_start = 14
    for idx, lg in enumerate(top_lengs):
        r = l_start + idx
        vals = [
            lg.get("lengua", ""),
            "Originaria / Etnia" if lg.get("es_originaria") else "Castellano",
            lg.get("docentes", 0),
            lg.get("ues", 0),
            lg.get("V", 0),
            lg.get("A", 0),
            lg.get("N", 0),
            lg.get("SIN", 0),
            (lg.get("pct_v", 0) or 0) / 100.0,
            lg.get("tres_anios_si", 0),
        ]
        for ci, val in enumerate(vals, start=1):
            c = ws.cell(row=r, column=ci, value=val)
            c.font = font_bold if ci == 1 else font_data
            c.border = border_cell
            if idx % 2 == 1:
                c.fill = fill_zebra
            if ci in (1, 2):
                c.alignment = align_left
            elif ci == 9:
                c.alignment = align_right
                c.number_format = "0.0%"
            else:
                c.alignment = align_right
                c.number_format = "#,##0"

    # Gráfico nativo: Top 12 Lenguas Originarias (excluyendo CASTELLANO)
    orig_rows = [lg for lg in top_lengs if lg.get("es_originaria")][:12]
    if orig_rows:
        # Tabla auxiliar oculta/lateral para gráfico limpio en cols M-N
        ws.cell(row=5, column=13, value="Lengua Originaria").font = font_header
        ws.cell(row=5, column=13).fill = fill_navy
        ws.cell(row=5, column=14, value="Docentes").font = font_header
        ws.cell(row=5, column=14).fill = fill_navy
        for idx, lg in enumerate(orig_rows):
            rr = 6 + idx
            ws.cell(row=rr, column=13, value=lg.get("lengua", "")).border = border_cell
            c_val = ws.cell(row=rr, column=14, value=lg.get("docentes", 0))
            c_val.border = border_cell
            c_val.number_format = "#,##0"

        chart = BarChart()
        chart.type = "bar"
        chart.style = 10
        chart.title = f"Top {len(orig_rows)} Lenguas / Etnias Originarias en Enseñanza"
        chart.x_axis.title = "Docentes"
        chart.legend = None
        chart.add_data(Reference(ws, min_col=14, min_row=5, max_row=5 + len(orig_rows)), titles_from_data=True)
        chart.set_categories(Reference(ws, min_col=13, min_row=6, max_row=5 + len(orig_rows)))
        chart.width = 16
        chart.height = 10
        chart.dataLabels = DataLabelList()
        chart.dataLabels.showVal = True
        if chart.series:
            chart.series[0].graphicalProperties.solidFill = COLOR_V
        ws.add_chart(chart, "E5")

    widths = [26, 18, 12, 10, 14, 13, 15, 14, 10, 13, 4, 4, 24, 12]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def create_sheet_permanencia_titulo(wb: openpyxl.Workbook, data: dict):
    """Hoja: Permanencia >=3 Años en el Cargo y Fecha de Emisión del Título."""
    tres = data.get("tres_anios")
    fech = data.get("fecha_emision_titulo")
    if not tres and not fech:
        return

    ws = wb.create_sheet("Permanencia_y_Titulo")
    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN · DGFM — PERMANENCIA (>=3 AÑOS) Y EMISIÓN DE TÍTULO",
        "Análisis de 3ANIOS_TRABAJANDO en el mismo cargo y cohortes de fecha_emision del título de especialidad",
        max_col=10,
    )

    cur_r = 5
    if tres:
        ws.cell(row=cur_r, column=1, value="1. PERMANENCIA >=3 AÑOS EN EL MISMO CARGO POR DEPARTAMENTO").font = font_section
        cur_r += 1
        t_headers = [
            "Departamento",
            "Total Doc.",
            ">=3 Años (SI)",
            "<3 Años (NO)",
            "% Permanencia",
            "SI · Cat. 1",
            "SI · Cat. 2",
            "SI · Cat. 3",
            "SI · Cat. 4",
        ]
        for i, h in enumerate(t_headers, start=1):
            c = ws.cell(row=cur_r, column=i, value=h)
            c.font = font_header
            c.fill = fill_navy
            c.alignment = align_center
            c.border = border_cell

        t_start = cur_r + 1
        dept_rows = tres.get("por_departamento", [])
        for idx, d in enumerate(dept_rows):
            r = t_start + idx
            vals = [
                d.get("departamento", ""),
                d.get("total", 0),
                d.get("si", 0),
                d.get("no", 0),
                (d.get("pct_si", 0) or 0) / 100.0,
                d.get("si_v", 0),
                d.get("si_a", 0),
                d.get("si_n", 0),
                d.get("si_sin", 0),
            ]
            for ci, val in enumerate(vals, start=1):
                c = ws.cell(row=r, column=ci, value=val)
                c.font = font_bold if ci == 1 else font_data
                c.border = border_cell
                if idx % 2 == 1:
                    c.fill = fill_zebra
                if ci == 1:
                    c.alignment = align_left
                elif ci == 5:
                    c.alignment = align_right
                    c.number_format = "0.0%"
                else:
                    c.alignment = align_right
                    c.number_format = "#,##0"
        t_end = t_start + len(dept_rows) - 1

        if dept_rows:
            chart1 = BarChart()
            chart1.type = "col"
            chart1.style = 10
            chart1.title = "% Permanencia (>=3 Años en el Mismo Cargo) por Departamento"
            chart1.y_axis.title = "% SI"
            chart1.legend = None
            chart1.add_data(Reference(ws, min_col=5, min_row=cur_r, max_row=t_end), titles_from_data=True)
            chart1.set_categories(Reference(ws, min_col=1, min_row=t_start, max_row=t_end))
            chart1.width = 16
            chart1.height = 10
            chart1.dataLabels = DataLabelList()
            chart1.dataLabels.showVal = True
            if chart1.series:
                chart1.series[0].graphicalProperties.solidFill = COLOR_A
            ws.add_chart(chart1, "K6")

        cur_r = t_end + 3

    if fech:
        ws.cell(row=cur_r, column=1, value="2. COHORTES DE FECHA DE EMISIÓN DEL TÍTULO DE ESPECIALIDAD").font = font_section
        cur_r += 1
        f_headers = [
            "Cohorte Emisión",
            "Docentes",
            "1. Pert. Acad.",
            "2. Flexibiliz.",
            "3. Desig. Excep.",
            "4. Otros Prof.",
            "% Cat. 1",
            ">=3 Años (SI)",
        ]
        for i, h in enumerate(f_headers, start=1):
            c = ws.cell(row=cur_r, column=i, value=h)
            c.font = font_header
            c.fill = fill_navy
            c.alignment = align_center
            c.border = border_cell

        f_start = cur_r + 1
        cohortes = fech.get("cohortes", [])
        for idx, ch in enumerate(cohortes):
            r = f_start + idx
            vals = [
                ch.get("cohorte", ""),
                ch.get("docentes", 0),
                ch.get("V", 0),
                ch.get("A", 0),
                ch.get("N", 0),
                ch.get("SIN", 0),
                (ch.get("pct_v", 0) or 0) / 100.0,
                ch.get("tres_anios_si", 0),
            ]
            for ci, val in enumerate(vals, start=1):
                c = ws.cell(row=r, column=ci, value=val)
                c.font = font_bold if ci == 1 else font_data
                c.border = border_cell
                if idx % 2 == 1:
                    c.fill = fill_zebra
                if ci == 1:
                    c.alignment = align_left
                elif ci == 7:
                    c.alignment = align_right
                    c.number_format = "0.0%"
                else:
                    c.alignment = align_right
                    c.number_format = "#,##0"
        f_end = f_start + len(cohortes) - 1

        if cohortes:
            chart2 = BarChart()
            chart2.type = "col"
            chart2.style = 10
            chart2.title = "Docentes por Cohorte de Emisión del Título de Especialidad"
            chart2.y_axis.title = "Docentes"
            chart2.legend = None
            chart2.add_data(Reference(ws, min_col=2, min_row=cur_r, max_row=f_end), titles_from_data=True)
            chart2.set_categories(Reference(ws, min_col=1, min_row=f_start, max_row=f_end))
            chart2.width = 16
            chart2.height = 10
            chart2.dataLabels = DataLabelList()
            chart2.dataLabels.showVal = True
            if chart2.series:
                chart2.series[0].graphicalProperties.solidFill = COLOR_GOLD
            ws.add_chart(chart2, f"K{cur_r}")

    widths = [24, 13, 14, 14, 15, 14, 12, 13, 13]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def create_sheet_area_trabajo(wb: openpyxl.Workbook, data: dict):
    """Hoja: Estadística por Área de Trabajo (Rural, Urbana, Urbano-Provincial)."""
    at_data = data.get("area_trabajo")
    if not at_data:
        return

    ws = wb.create_sheet("Area_Trabajo")
    apply_header_banner(
        ws,
        "MINISTERIO DE EDUCACIÓN · DGFM — ESTADÍSTICA POR ÁREA DE TRABAJO",
        "Distribución oficial según columna area_trabajo (Rural, Urbana, Urbano-Provincial) cruzada con categorías de pertinencia (1-4)",
        max_col=10,
    )

    ws.cell(row=5, column=1, value="1. RESUMEN NACIONAL POR ÁREA DE TRABAJO").font = font_section
    headers1 = [
        "Área de Trabajo",
        "UEs / UAs",
        "Docentes",
        "% Padrón",
        "1. Pert. Acad.",
        "2. Flexibiliz.",
        "3. Desig. Excep.",
        "4. Otros Prof.",
        "% Cat. 1",
        ">=3 Años (SI)",
    ]
    for i, h in enumerate(headers1, start=1):
        c = ws.cell(row=6, column=i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell

    res_rows = at_data.get("resumen", [])
    r_start = 7
    for idx, row in enumerate(res_rows):
        r = r_start + idx
        vals = [
            row.get("area", ""),
            row.get("ues", 0),
            row.get("docentes", 0),
            (row.get("pct_del_total", 0) or 0) / 100.0,
            row.get("V", 0),
            row.get("A", 0),
            row.get("N", 0),
            row.get("SIN", 0),
            (row.get("pct_v", 0) or 0) / 100.0,
            row.get("tres_anios_si", 0),
        ]
        for ci, val in enumerate(vals, start=1):
            c = ws.cell(row=r, column=ci, value=val)
            c.font = font_bold if ci in (1, 3) else font_data
            c.border = border_cell
            if idx % 2 == 1:
                c.fill = fill_zebra
            if ci == 1:
                c.alignment = align_left
            elif ci in (4, 9):
                c.alignment = align_right
                c.number_format = "0.0%"
            else:
                c.alignment = align_right
                c.number_format = "#,##0"
    r_end = r_start + len(res_rows) - 1

    d_title_r = r_end + 3
    ws.cell(row=d_title_r, column=1, value="2. DESGLOSE DEPARTAMENTAL POR ÁREA DE TRABAJO").font = font_section
    d_hdr_r = d_title_r + 1
    headers2 = [
        "Departamento",
        "Rural",
        "Urbana",
        "Urbano-Provincial",
        "Total Doc.",
        "Rural Cat. 1",
        "Urbana Cat. 1",
        "Urb.-Prov. Cat. 1",
    ]
    for i, h in enumerate(headers2, start=1):
        c = ws.cell(row=d_hdr_r, column=i, value=h)
        c.font = font_header
        c.fill = fill_navy
        c.alignment = align_center
        c.border = border_cell

    dep_rows = at_data.get("por_departamento", [])
    d_start = d_hdr_r + 1
    for idx, d in enumerate(dep_rows):
        r = d_start + idx
        vals = [
            d.get("departamento", ""),
            d.get("rural", 0),
            d.get("urbana", 0),
            d.get("urbano_provincial", 0),
            d.get("total", 0),
            d.get("rural_v", 0),
            d.get("urbana_v", 0),
            d.get("urbano_provincial_v", 0),
        ]
        for ci, val in enumerate(vals, start=1):
            c = ws.cell(row=r, column=ci, value=val)
            c.font = font_bold if ci in (1, 5) else font_data
            c.border = border_cell
            if idx % 2 == 1:
                c.fill = fill_zebra
            c.alignment = align_left if ci == 1 else align_right
            if ci > 1:
                c.number_format = "#,##0"

    if res_rows:
        chart = BarChart()
        chart.type = "col"
        chart.style = 10
        chart.title = "Docentes por Área de Trabajo (Rural / Urbana / Urbano-Provincial)"
        chart.y_axis.title = "Docentes"
        chart.legend = None
        chart.add_data(Reference(ws, min_col=3, min_row=6, max_row=r_end), titles_from_data=True)
        chart.set_categories(Reference(ws, min_col=1, min_row=r_start, max_row=r_end))
        chart.width = 15
        chart.height = 9.5
        chart.dataLabels = DataLabelList()
        chart.dataLabels.showVal = True
        if chart.series:
            chart.series[0].graphicalProperties.solidFill = COLOR_NAVY
        ws.add_chart(chart, "J12")

    widths = [22, 12, 13, 18, 14, 13, 14, 16, 11, 13]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def main():
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    json_path = os.path.join(root_dir, "src", "data", "pertinencia_data.json")
    ue_json_path = os.path.join(root_dir, "src", "data", "pertinencia_por_ue.json")

    output_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        root_dir, "public", "exports", "Reporte_Pertinencia_Docente_Graficos.xlsx"
    )

    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    if not os.path.exists(json_path):
        print(f"Error: No se encontró el archivo de datos: {json_path}", file=sys.stderr)
        sys.exit(1)

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    wb = openpyxl.Workbook()

    # Construir hojas según disponibilidad de datos (Hoja 0: Ficha Técnica EIEE)
    create_sheet_ficha_tecnica(wb, data)
    create_sheet_resumen(wb, data)
    create_sheet_departamentos(wb, data)
    create_sheet_niveles(wb, data)

    # Hoja adicional: Jubilación y Prejubilación
    if data.get("jubilacion"):
        create_sheet_jubilacion(wb, data)

    # Hoja estratégica: No Prejubilados y Prejubilados (sin tabla 4 de Género)
    if data.get("prejubilacion_pertinencia"):
        create_sheet_prejub_genero(wb, data)

    # Hoja 4: Pertinencia por Unidad Educativa (con Área de Trabajo, Identidad Territorial y 3 Años)
    if os.path.exists(ue_json_path):
        with open(ue_json_path, "r", encoding="utf-8") as f:
            ue_data = json.load(f)
        create_sheet_ue(wb, ue_data)

    if data.get("por_especialidad"):
        create_sheet_especialidades(wb, data)
        create_sheet_cruzada(wb, data)

    if data.get("por_distrito"):
        create_sheet_distritos(wb, data)

    if data.get("lenguas"):
        create_sheet_lenguas_etnias(wb, data)

    if data.get("area_trabajo"):
        create_sheet_area_trabajo(wb, data)

    wb.save(output_path)
    print(f"Reporte generado exitosamente en: {output_path}")


if __name__ == "__main__":
    main()
