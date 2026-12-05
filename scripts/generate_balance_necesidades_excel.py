#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador de Excel de Necesidades (2027-2031) — Balance Predictivo de Admisión ESFM 2031.
Genera únicamente las columnas solicitadas por departamento y especialidad:
  ESPECIALIDAD OFICIAL (SEP) | [2027..2031: NECESIDAD BRUTA ARIMA | EGRESADOS 20XX | NECESIDAD NETA 20XX]
Incluye:
  - Hoja 1: Consolidado Deptos (todos los departamentos ordenados + Nacional)
  - Hojas individuales: NACIONAL y cada uno de los 9 departamentos
Con fórmulas dinámicas de Excel (=Bruta - Egresados, =SUM(...)), colores diferenciados y diseño listo para impresión.
"""

import json
import os
import sys
import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ANIOS = [2027, 2028, 2029, 2030, 2031]

# Paleta institucional y semántica de columnas (alineada al formato del usuario)
COLOR_NAVY = "0F172A"
COLOR_SLATE_DARK = "1E293B"
COLOR_GOLD = "C9A751"
COLOR_DEPT_BG = "FEF9C3"       # Amarillo suave para cabecera de Departamento
COLOR_ESP_HDR_BG = "F8FAFC"    # Gris muy claro para encabezado Especialidad

# Colores de encabezados de métricas
COLOR_HDR_BRUTA = "CFE8F7"     # Celeste
COLOR_HDR_EGR = "FEF3C7"       # Amarillo crema
COLOR_HDR_NETA = "F5D0E6"      # Rosa/magenta suave

# Colores de celdas de datos
COLOR_DATA_BRUTA = "E6F4FC"    # Celeste suave
COLOR_DATA_EGR = "FFFBEB"      # Amarillo muy suave
COLOR_DATA_NETA = "FDF2F8"     # Rosa muy suave (2027-2030)
COLOR_DATA_NETA_2031_POS = "C55A11"  # Terracota/naranja para déficit neto 2031 (> 0)
COLOR_DATA_NETA_2031_NEG = "DCFCE7"  # Verde suave para superávit/cubierto 2031 (<= 0)

# Tintes sutiles por nivel educativo en la columna de especialidad (columna A)
NIVEL_ROW_COLORS = {
    "INICIAL": "FFF1F2",     # Rosa muy sutil
    "PRIMARIA": "EFF6FF",    # Azul muy sutil
    "SECUNDARIA": "F0FDF4",  # Verde muy sutil
    "TECNICA": "FFFBEB",     # Ámbar muy sutil
    "ESPECIAL": "FAF5FF",    # Púrpura muy sutil
}

COLOR_BORDER_THIN = "94A3B8"
COLOR_BORDER_MED = "334155"

thin_side = Side(border_style="thin", color=COLOR_BORDER_THIN)
med_side = Side(border_style="medium", color=COLOR_BORDER_MED)
double_bottom = Side(border_style="double", color=COLOR_BORDER_MED)

BORDER_CELL = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
BORDER_HDR = Border(left=thin_side, right=thin_side, top=med_side, bottom=thin_side)
BORDER_SUBHDR = Border(left=thin_side, right=thin_side, top=thin_side, bottom=med_side)
BORDER_TOTAL = Border(left=thin_side, right=thin_side, top=med_side, bottom=double_bottom)

FONT_BANNER_TITLE = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
FONT_BANNER_SUB = Font(name="Calibri", size=9, bold=False, color="E2E8F0")
FONT_DEPT_HDR = Font(name="Calibri", size=11, bold=True, color="0F172A")
FONT_ESP_HDR = Font(name="Calibri", size=10, bold=True, color="0F172A")
FONT_SUBHDR_BRUTA = Font(name="Calibri", size=8.5, bold=True, color="0C4A6E")
FONT_SUBHDR_EGR = Font(name="Calibri", size=8.5, bold=True, color="713F12")
FONT_SUBHDR_NETA = Font(name="Calibri", size=8.5, bold=True, color="831843")

FONT_ESP_NAME = Font(name="Calibri", size=9.5, bold=True, color="0F172A")
FONT_NUM = Font(name="Calibri", size=9.5, bold=False, color="0F172A")
FONT_NUM_NETA = Font(name="Calibri", size=9.5, bold=True, color="831843")
FONT_NUM_NETA_NEG = Font(name="Calibri", size=9.5, bold=True, color="166534")
FONT_NUM_2031_POS = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
FONT_NUM_2031_NEG = Font(name="Calibri", size=10, bold=True, color="14532D")
FONT_TOTAL = Font(name="Calibri", size=10, bold=True, color="FFFFFF")

FILL_NAVY = PatternFill("solid", fgColor=COLOR_NAVY)
FILL_SLATE_DARK = PatternFill("solid", fgColor=COLOR_SLATE_DARK)
FILL_GOLD = PatternFill("solid", fgColor=COLOR_GOLD)
FILL_DEPT_BG = PatternFill("solid", fgColor=COLOR_DEPT_BG)
FILL_ESP_HDR = PatternFill("solid", fgColor=COLOR_ESP_HDR_BG)

FILL_HDR_BRUTA = PatternFill("solid", fgColor=COLOR_HDR_BRUTA)
FILL_HDR_EGR = PatternFill("solid", fgColor=COLOR_HDR_EGR)
FILL_HDR_NETA = PatternFill("solid", fgColor=COLOR_HDR_NETA)

FILL_DATA_BRUTA = PatternFill("solid", fgColor=COLOR_DATA_BRUTA)
FILL_DATA_EGR = PatternFill("solid", fgColor=COLOR_DATA_EGR)
FILL_DATA_NETA = PatternFill("solid", fgColor=COLOR_DATA_NETA)
FILL_DATA_2031_POS = PatternFill("solid", fgColor=COLOR_DATA_NETA_2031_POS)
FILL_DATA_2031_NEG = PatternFill("solid", fgColor=COLOR_DATA_NETA_2031_NEG)

ALIGN_CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
ALIGN_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=False)
ALIGN_RIGHT = Alignment(horizontal="right", vertical="center")

NUM_FMT = "#,##0;-#,##0;0"


def build_subtitle(config: dict) -> str:
    asignacion = "Radicación Real (Retorno a Depto)" if config.get("tipoAsignacionEgresados") == "radicacion" else "Sede Física (Formados en ESFM)"
    arima_txt = "ARIMA Híbrido Activo" if config.get("aplicarArima", True) else "Sin ARIMA (0%)"
    media_txt = "Incluye Pert. Media" if config.get("reemplazarMedia", False) else "Solo Baja + Sin Pert."
    return (
        f"Parámetros: Titulación {config.get('factorTit', 82)}% | "
        f"Jubilación {config.get('tasaJubilacion', 20)}% | "
        f"Prejubilación {config.get('tasaPrejubilacion', 10)}% | "
        f"No Pert. {config.get('tasaReemplazoNoPert', 30)}% ({media_txt}) | "
        f"BTH {config.get('pctAbsorcionBth', 70)}% | "
        f"Egresados: {asignacion} | {arima_txt}"
    )


def apply_banner(ws, subtitle: str):
    max_col = 16  # A..P
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max_col)
    c1 = ws.cell(row=1, column=1, value="BALANCE PREDICTIVO DE ADMISIÓN ESFM 2031 — NECESIDADES POR DEPARTAMENTO Y ESPECIALIDAD (2027–2031)")
    c1.font = FONT_BANNER_TITLE
    c1.fill = FILL_NAVY
    c1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max_col)
    c2 = ws.cell(row=2, column=1, value=subtitle)
    c2.font = FONT_BANNER_SUB
    c2.fill = FILL_NAVY
    c2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 18

    ws.merge_cells(start_row=3, start_column=1, end_row=3, end_column=max_col)
    c3 = ws.cell(row=3, column=1)
    c3.fill = FILL_GOLD
    ws.row_dimensions[3].height = 3


def write_department_block(ws, start_row: int, dept_data: dict) -> int:
    """
    Escribe un bloque completo para un departamento (2 filas de cabecera + 22 filas de especialidad + 1 fila total).
    Retorna la siguiente fila disponible después del bloque.
    """
    etiqueta = dept_data["etiqueta"]
    especialidades = dept_data["especialidades"]

    r_hdr1 = start_row
    r_hdr2 = start_row + 1

    # Cabecera A1:A2 = ESPECIALIDAD OFICIAL (SEP)
    ws.merge_cells(start_row=r_hdr1, start_column=1, end_row=r_hdr2, end_column=1)
    c_esp = ws.cell(row=r_hdr1, column=1, value="ESPECIALIDAD OFICIAL (SEP)")
    c_esp.font = FONT_ESP_HDR
    c_esp.fill = FILL_ESP_HDR
    c_esp.alignment = ALIGN_CENTER
    ws.cell(row=r_hdr1, column=1).border = BORDER_HDR
    ws.cell(row=r_hdr2, column=1).border = BORDER_SUBHDR

    # Cabecera B1:P1 = Nombre del Departamento
    ws.merge_cells(start_row=r_hdr1, start_column=2, end_row=r_hdr1, end_column=16)
    c_dep = ws.cell(row=r_hdr1, column=2, value=etiqueta)
    c_dep.font = FONT_DEPT_HDR
    c_dep.fill = FILL_DEPT_BG
    c_dep.alignment = ALIGN_CENTER
    for col in range(2, 17):
        cell = ws.cell(row=r_hdr1, column=col)
        cell.fill = FILL_DEPT_BG
        cell.border = BORDER_HDR

    ws.row_dimensions[r_hdr1].height = 22
    ws.row_dimensions[r_hdr2].height = 28

    # Subcabecera fila 2: 5 bloques de 3 columnas (2027..2031)
    for idx, anio in enumerate(ANIOS):
        c_base = 2 + idx * 3
        h1 = ws.cell(row=r_hdr2, column=c_base, value="NECESIDAD BRUTA\nARIMA")
        h1.font = FONT_SUBHDR_BRUTA
        h1.fill = FILL_HDR_BRUTA
        h1.alignment = ALIGN_CENTER
        h1.border = BORDER_SUBHDR

        h2 = ws.cell(row=r_hdr2, column=c_base + 1, value=f"EGRESADOS\n{anio}")
        h2.font = FONT_SUBHDR_EGR
        h2.fill = FILL_HDR_EGR
        h2.alignment = ALIGN_CENTER
        h2.border = BORDER_SUBHDR

        h3 = ws.cell(row=r_hdr2, column=c_base + 2, value=f"NECESIDAD NETA\n{anio}")
        h3.font = FONT_SUBHDR_NETA
        h3.fill = FILL_HDR_NETA
        h3.alignment = ALIGN_CENTER
        h3.border = BORDER_SUBHDR

    first_data_row = r_hdr2 + 1
    curr_row = first_data_row

    for esp in especialidades:
        ws.row_dimensions[curr_row].height = 19
        nivel_codigo = esp.get("nivelCodigo", "SECUNDARIA")
        esp_fill = PatternFill("solid", fgColor=NIVEL_ROW_COLORS.get(nivel_codigo, "FFFFFF"))

        c_name = ws.cell(row=curr_row, column=1, value=esp["nombre"])
        c_name.font = FONT_ESP_NAME
        c_name.fill = esp_fill
        c_name.alignment = ALIGN_LEFT
        c_name.border = BORDER_CELL

        por_anio = esp["porAnio"]
        for idx, anio in enumerate(ANIOS):
            c_base = 2 + idx * 3
            col_bruta_letter = get_column_letter(c_base)
            col_egr_letter = get_column_letter(c_base + 1)

            row_data = por_anio[str(anio)]
            val_bruta = int(row_data["necesidadBrutaArima"])
            val_egr = int(row_data["egresados"])
            val_neta = val_bruta - val_egr

            c_b = ws.cell(row=curr_row, column=c_base, value=val_bruta)
            c_b.font = FONT_NUM
            c_b.fill = FILL_DATA_BRUTA
            c_b.alignment = ALIGN_CENTER
            c_b.number_format = NUM_FMT
            c_b.border = BORDER_CELL

            c_e = ws.cell(row=curr_row, column=c_base + 1, value=val_egr)
            c_e.font = FONT_NUM
            c_e.fill = FILL_DATA_EGR
            c_e.alignment = ALIGN_CENTER
            c_e.number_format = NUM_FMT
            c_e.border = BORDER_CELL

            # Fórmula dinámica de Excel: Bruta - Egresados
            c_n = ws.cell(row=curr_row, column=c_base + 2, value=f"={col_bruta_letter}{curr_row}-{col_egr_letter}{curr_row}")
            c_n.alignment = ALIGN_CENTER
            c_n.number_format = NUM_FMT
            c_n.border = BORDER_CELL

            if anio == 2031:
                if val_neta > 0:
                    c_n.fill = FILL_DATA_2031_POS
                    c_n.font = FONT_NUM_2031_POS
                else:
                    c_n.fill = FILL_DATA_2031_NEG
                    c_n.font = FONT_NUM_2031_NEG
            else:
                c_n.fill = FILL_DATA_NETA
                c_n.font = FONT_NUM_NETA if val_neta > 0 else FONT_NUM_NETA_NEG

        curr_row += 1

    last_data_row = curr_row - 1

    # Fila TOTAL del bloque
    ws.row_dimensions[curr_row].height = 22
    c_tot_lbl = ws.cell(row=curr_row, column=1, value=f"TOTAL {etiqueta}")
    c_tot_lbl.font = FONT_TOTAL
    c_tot_lbl.fill = FILL_SLATE_DARK
    c_tot_lbl.alignment = ALIGN_LEFT
    c_tot_lbl.border = BORDER_TOTAL

    for col in range(2, 17):
        col_letter = get_column_letter(col)
        c_tot = ws.cell(
            row=curr_row,
            column=col,
            value=f"=SUM({col_letter}{first_data_row}:{col_letter}{last_data_row})",
        )
        c_tot.font = FONT_TOTAL
        c_tot.fill = FILL_SLATE_DARK
        c_tot.alignment = ALIGN_CENTER
        c_tot.number_format = NUM_FMT
        c_tot.border = BORDER_TOTAL

    return curr_row + 1


def configure_sheet_layout(ws, freeze_cell: str = "B7"):
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = freeze_cell
    ws.column_dimensions["A"].width = 48
    for col in range(2, 17):
        col_letter = get_column_letter(col)
        ws.column_dimensions[col_letter].width = 13.5

    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.paperSize = ws.PAPERSIZE_LETTER
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0


def sanitize_sheet_title(title: str) -> str:
    invalid = ['\\', '/', '*', '?', ':', '[', ']']
    out = title
    for ch in invalid:
        out = out.replace(ch, "")
    return out[:31]


def generate_workbook(payload: dict, output_path: str):
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    wb = openpyxl.Workbook()
    subtitle = build_subtitle(payload.get("config", {}))

    # 1. Hoja Consolidada (Todos los Departamentos + Nacional)
    ws_all = wb.active
    ws_all.title = "Consolidado Deptos"
    apply_banner(ws_all, subtitle)

    next_row = 5
    for dept in payload["departamentos"]:
        next_row = write_department_block(ws_all, next_row, dept)
        next_row += 1  # Fila en blanco separadora entre departamentos

    # Bloque Nacional al final del consolidado
    write_department_block(ws_all, next_row, payload["nacional"])
    configure_sheet_layout(ws_all, freeze_cell="B5")

    # 2. Hoja Nacional individual
    ws_nac = wb.create_sheet(title="NACIONAL")
    apply_banner(ws_nac, subtitle)
    write_department_block(ws_nac, 5, payload["nacional"])
    configure_sheet_layout(ws_nac, freeze_cell="B7")

    # 3. Una hoja dedicada por Departamento
    for dept in payload["departamentos"]:
        sheet_name = sanitize_sheet_title(dept["etiqueta"])
        ws_dep = wb.create_sheet(title=sheet_name)
        apply_banner(ws_dep, subtitle)
        write_department_block(ws_dep, 5, dept)
        configure_sheet_layout(ws_dep, freeze_cell="B7")

    wb.save(output_path)


def main():
    if len(sys.argv) < 3:
        print("Uso: generate_balance_necesidades_excel.py <input_json_path> <output_xlsx_path>", file=sys.stderr)
        sys.exit(1)

    input_json_path = sys.argv[1]
    output_xlsx_path = sys.argv[2]

    with open(input_json_path, "r", encoding="utf-8") as f:
        payload = json.load(f)

    generate_workbook(payload, output_xlsx_path)


if __name__ == "__main__":
    main()
