#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de procesamiento de Pertinencia Curricular Docente - Corte Oficial Definitivo.
Fuente: public/datos/Pertinencia_oficial - copia.xlsx (168,758 registros, 30 columnas).
Genera:
  - src/data/pertinencia_data.json (Métricas agregadas, cruce No Prejubilados x No Pertinentes, género)
  - src/data/pertinencia_por_ue.json (Consolidado por UE / UA con coordenadas, subsistema, nivel, turno, mapa)
  - src/data/ue_jubilacion_data.json (Lookup rápido de jubilación por UE)
"""

import os
import json
import openpyxl
import sqlite3
from collections import defaultdict, Counter

ESPECIALIDADES_22_OFICIALES = [
    (1, "EDUCACIÓN INICIAL EN FAMILIA COMUNITARIA"),
    (2, "EDUCACIÓN PRIMARIA COMUNITARIA VOCACIONAL"),
    (3, "ARTES PLÁSTICAS Y VISUALES"),
    (4, "CIENCIAS NATURALES: BIOLOGÍA - GEOGRAFÍA"),
    (5, "CIENCIAS NATURALES: FÍSICA - QUÍMICA"),
    (6, "CIENCIAS SOCIALES"),
    (7, "COMUNICACIÓN Y LENGUAJES: LENGUA CASTELLANA"),
    (8, "COMUNICACIÓN Y LENGUAJES: LENGUA EXTRANJERA (INGLÉS)"),
    (9, "COSMOVISIONES, FILOSOFÍAS Y SICOLOGÍA"),
    (10, "EDUCACIÓN FÍSICA Y DEPORTES"),
    (11, "EDUCACIÓN MUSICAL"),
    (12, "MATEMÁTICA"),
    (13, "VALORES, ESPIRITUALIDAD Y RELIGIONES"),
    (14, "AGROPECUARIA"),
    (15, "CARPINTERÍA INDUSTRIAL EN MADERA Y METAL"),
    (16, "ELECTRICIDAD Y ELECTRÓNICA"),
    (17, "ELECTROMECÁNICA"),
    (18, "INDUSTRIA TEXTIL Y CONFECCIÓN"),
    (19, "MECÁNICA AUTOMOTRIZ"),
    (20, "MECÁNICA INDUSTRIAL"),
    (21, "TRANSFORMACIÓN DE ALIMENTOS Y GASTRONOMÍA"),
    (22, "EDUCACIÓN ESPECIAL PARA PERSONAS CON DISCAPACIDAD"),
]


def normalize_especialidad_22(esp_raw: str) -> tuple[int, str] | None:
    """Normaliza la especialidad de formación a una de las 22 especialidades oficiales ESFM."""
    s = (esp_raw or "").strip().upper()
    if not s or s == "SIN ESPECIALIDAD ESPECIFICADA":
        return None
    if any(k in s for k in ["DISCAPACIDAD", "ED ESPECIAL", "ED. ESPECIAL", "EDUCACIÓN ESPECIAL", "EDUCACION ESPECIAL", "AUDITIVA", "INTELECTUAL"]):
        return (22, "EDUCACIÓN ESPECIAL PARA PERSONAS CON DISCAPACIDAD")
    if any(k in s for k in ["AGROPEC", "AGRONOM", "VETERINAR"]):
        return (14, "AGROPECUARIA")
    if any(k in s for k in ["CARPINTER", "MADERA Y METAL", "EBANISTER"]):
        return (15, "CARPINTERÍA INDUSTRIAL EN MADERA Y METAL")
    if "ELECTROMEC" in s:
        return (17, "ELECTROMECÁNICA")
    if any(k in s for k in ["ELECTRIC", "ELECTRÓNIC", "ELECTRONIC"]):
        return (16, "ELECTRICIDAD Y ELECTRÓNICA")
    if any(k in s for k in ["TEXTIL", "CONFECC", "COSTURA", "SASTRER"]):
        return (18, "INDUSTRIA TEXTIL Y CONFECCIÓN")
    if "AUTOMOT" in s:
        return (19, "MECÁNICA AUTOMOTRIZ")
    if "MECÁNICA IND" in s or "MECANICA IND" in s:
        return (20, "MECÁNICA INDUSTRIAL")
    if any(k in s for k in ["ALIMENT", "GASTRONOM", "NUTRIC"]):
        return (21, "TRANSFORMACIÓN DE ALIMENTOS Y GASTRONOMÍA")
    if any(k in s for k in ["ARTES PLÁST", "ARTES PLAST", "PLÁSTICAS", "PLASTICAS", "VISUALES", "DIBUJO"]):
        return (3, "ARTES PLÁSTICAS Y VISUALES")
    if any(k in s for k in ["FÍSICA Y DEP", "FISICA Y DEP", "ED. FISICA", "ED FISICA", "EDUCACIÓN FÍSICA", "EDUCACION FISICA", "DEPORTE"]):
        return (10, "EDUCACIÓN FÍSICA Y DEPORTES")
    if any(k in s for k in ["MUSICAL", "MÚSICA", "MUSICA"]):
        return (11, "EDUCACIÓN MUSICAL")
    if any(k in s for k in ["VALORES", "ESPIRITUAL", "RELIGION"]):
        return (13, "VALORES, ESPIRITUALIDAD Y RELIGIONES")
    if any(k in s for k in ["COSMOVIS", "FILOSOF", "SICOLOG", "PSICOLOG"]):
        return (9, "COSMOVISIONES, FILOSOFÍAS Y SICOLOGÍA")
    if any(k in s for k in ["EXTRANJ", "INGLÉS", "INGLES", "FRANCÉS", "FRANCES"]):
        return (8, "COMUNICACIÓN Y LENGUAJES: LENGUA EXTRANJERA (INGLÉS)")
    if any(k in s for k in ["CASTELLAN", "LITERATURA", "LENGUAJE", "LENGUAS", "COMUNICACIÓN", "COMUNICACION"]):
        return (7, "COMUNICACIÓN Y LENGUAJES: LENGUA CASTELLANA")
    if any(k in s for k in ["FÍSICA - QUÍMICA", "FISICA - QUIMICA", "FÍSICA Y QUÍMICA", "FISICA Y QUIMICA", "QUÍMICA", "QUIMICA", "FÍSICA", "FISICA"]):
        return (5, "CIENCIAS NATURALES: FÍSICA - QUÍMICA")
    if any(k in s for k in ["BIOLOG", "GEOGRAF", "CIENCIAS NATURALES"]):
        return (4, "CIENCIAS NATURALES: BIOLOGÍA - GEOGRAFÍA")
    if any(k in s for k in ["CIENCIAS SOCIALES", "HISTORIA", "CÍVICA", "CIVICA", "ESTUDIOS SOCIALES"]):
        return (6, "CIENCIAS SOCIALES")
    if "MATEMÁT" in s or "MATEMAT" in s:
        return (12, "MATEMÁTICA")
    if any(k in s for k in ["INICIAL", "PARVULAR", "PREESCOLAR"]):
        return (1, "EDUCACIÓN INICIAL EN FAMILIA COMUNITARIA")
    if any(k in s for k in ["PRIMARIA", "BÁSICA", "BASICA", "PRIMER Y SEGUNDO", "MAESTRO DE AULA", "PROFESOR DE CURSO"]):
        return (2, "EDUCACIÓN PRIMARIA COMUNITARIA VOCACIONAL")
    return None


def build_pertinencia_oficial():
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    xlsx_path = os.path.join(root_dir, "public", "datos", "Pertinencia_oficial - copia.xlsx")
    pert_xlsx_path = os.path.join(root_dir, "public", "datos", "pertinencia.xlsx")
    db_path = os.path.join(root_dir, "src", "data", "sie_materia.db")
    out_json_path = os.path.join(root_dir, "src", "data", "pertinencia_data.json")
    out_ue_json_path = os.path.join(root_dir, "src", "data", "pertinencia_por_ue.json")
    out_ue_jub_path = os.path.join(root_dir, "src", "data", "ue_jubilacion_data.json")

    # 1. Cargar Mapeo de Área Rural / Urbana de apoyo
    print("Cargando catálogo territorial Rural/Urbano...")
    ue_area_map = {}
    dist_area_map = {}
    if os.path.exists(pert_xlsx_path):
        wb_p = openpyxl.load_workbook(pert_xlsx_path, read_only=True)
        ws_p = wb_p.active
        for r in ws_p.iter_rows(min_row=2, values_only=True):
            dep = str(r[0] or '').strip().upper()
            dist = str(r[1] or '').strip().upper()
            ue = str(r[2] or '').strip().upper()
            area = str(r[14] or '').strip().upper()
            if area in ['RURAL', 'URBANA']:
                ue_area_map[(dep, dist, ue)] = area
                dist_area_map[(dep, dist)] = area
        wb_p.close()

    sie_ue_areas = {}
    if os.path.exists(db_path):
        conn = sqlite3.connect(db_path)
        c = conn.cursor()
        sie_ue_areas = {r[0]: ('URBANA' if r[1] == 'U' else 'RURAL') for r in c.execute('SELECT DISTINCT cod_ue, area FROM sie_deficit_materia').fetchall()}
        conn.close()

    print(f"Catálogo cargado: {len(ue_area_map)} UEs de pertinencia y {len(sie_ue_areas)} UEs de SIE.")

    print(f"Cargando datos oficiales desde: {xlsx_path}...")
    wb = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    sheet_name = wb.sheetnames[0]
    ws = wb[sheet_name]
    print(f"Procesando hoja: {sheet_name}")

    resumen_rangos = {
        'V': {'rango': 'V', 'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0},
        'A': {'rango': 'A', 'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0},
        'N': {'rango': 'N', 'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0},
        'SIN': {'rango': 'SIN', 'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0},
    }
    tot_ues_all = set()
    tot_horas_all = 0.0

    # Desglose por Área (RURAL / URBANA)
    area_resumen = {
        'RURAL': {
            'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0,
            'rangos': {
                'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            }
        },
        'URBANA': {
            'docentes': 0, 'asignaciones': 0, 'ues': set(), 'horas_total': 0.0,
            'rangos': {
                'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
                'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            }
        }
    }

    # Desglose Departamento x Área
    deptos_area_data = defaultdict(lambda: {
        'RURAL': {
            'docentes': 0, 'ues': set(), 'horas': 0.0,
            'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        },
        'URBANA': {
            'docentes': 0, 'ues': set(), 'horas': 0.0,
            'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
            'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        }
    })

    deptos_data = defaultdict(lambda: {
        'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
    })

    niveles_data = defaultdict(lambda: {
        'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
    })

    condiciones_data = defaultdict(lambda: {
        'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
    })

    casos_data = defaultdict(lambda: {
        'V': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'A': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'N': {'docentes': 0, 'ues': set(), 'horas': 0.0},
        'SIN': {'docentes': 0, 'ues': set(), 'horas': 0.0},
    })

    # Especialidades
    especialidades_data = defaultdict(lambda: {
        'docentes': 0,
        'ues': set(),
        'V': 0, 'A': 0, 'N': 0, 'SIN': 0,
        'por_departamento': defaultdict(lambda: {'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'total': 0})
    })

    desalineacion_counts = {
        'fuera_especialidad': 0,
        'fuera_nivel': 0,
        'fuera_ambos': 0,
        'total': 0
    }

    deptos_orden = ["BENI", "CHUQUISACA", "COCHABAMBA", "LA PAZ", "ORURO", "PANDO", "POTOSI", "SANTA CRUZ", "TARIJA"]

    # Estructuras para Jubilación y Prejubilación
    jub_por_depto = defaultdict(lambda: {'jubilacion': 0, 'prejubilacion': 0, 'total': 0})
    jub_por_distrito = defaultdict(lambda: {'jubilacion': 0, 'prejubilacion': 0, 'total': 0})
    jub_nacional = {'jubilacion': 0, 'prejubilacion': 0, 'total': 0}

    # NUEVO: Estructura Cruzada No Prejubilados x No Pertinentes
    # Prejubilacion (SI / NO) x Rango (V, A, N, SIN)
    prejub_pert_nac = {
        'prejubilados': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_pertinentes': 0},
        'no_prejubilados': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_pertinentes': 0},
        'candidatos_jubilacion': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_pertinentes': 0},
        'en_ejercicio': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_pertinentes': 0},
    }
    prejub_pert_depto = defaultdict(lambda: {
        'total': 0,
        'prejubilados': 0,
        'no_prejubilados': 0,
        'prejub_v': 0, 'prejub_a': 0, 'prejub_n': 0, 'prejub_sin': 0, 'prejub_no_pert': 0,
        'no_prejub_v': 0, 'no_prejub_a': 0, 'no_prejub_n': 0, 'no_prejub_sin': 0, 'no_prejub_no_pert': 0,
        'jub_total': 0, 'jub_v': 0, 'jub_a': 0, 'jub_n': 0, 'jub_sin': 0,
    })

    # NUEVO: Estructura de Género (Femenino / Masculino / Otro)
    genero_nac = {
        'femenino': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'prejub': 0, 'no_prejub_no_pert': 0},
        'masculino': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'prejub': 0, 'no_prejub_no_pert': 0},
        'otro': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'prejub': 0, 'no_prejub_no_pert': 0}
    }
    genero_depto = defaultdict(lambda: {
        'femenino': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_prejub_no_pert': 0},
        'masculino': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'no_prejub_no_pert': 0},
    })

    # Acumuladores nuevos: 3ANIOS_TRABAJANDO, Lenguas/Etnias, Fecha Emisión Título, Distritos
    tres_anios_nac = {
        'si': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0},
        'no': {'total': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0},
    }
    tres_anios_depto = defaultdict(lambda: {
        'si': 0, 'no': 0, 'total': 0,
        'si_v': 0, 'si_a': 0, 'si_n': 0, 'si_sin': 0,
        'no_v': 0, 'no_a': 0, 'no_n': 0, 'no_sin': 0,
    })

    lenguas_resumen = {
        'solo_castellano': 0,
        'bilingue_originaria': 0,
        'sin_registro': 0,
        'ues_con_originaria': set(),
    }
    lenguas_ind = defaultdict(lambda: {
        'docentes': 0, 'ues': set(), 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'tres_anios_si': 0,
    })
    lenguas_depto = defaultdict(lambda: {
        'solo_castellano': 0, 'bilingue_originaria': 0, 'sin_registro': 0, 'total': 0, 'orig_counter': Counter(),
    })

    COHORTES_ORDEN = [
        'Antes de 2000',
        '2000–2009',
        '2010–2015',
        '2016–2020',
        '2021–2026',
        'Sin fecha / No titulado',
    ]
    fecha_cohortes = defaultdict(lambda: {
        'docentes': 0, 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'tres_anios_si': 0,
    })
    fecha_depto = defaultdict(lambda: {
        'con_fecha': 0, 'sin_fecha': 0, 'antes_2010': 0, 'd2010_2015': 0, 'd2016_2020': 0, 'd2021_2026': 0,
    })

    distritos_agg = defaultdict(lambda: {
        'municipios': Counter(),
        'identidades': Counter(),
        'ues': set(),
        'docentes': 0,
        'V': 0, 'A': 0, 'N': 0, 'SIN': 0,
        'tres_anios_si': 0,
        'tres_anios_v': 0, 'tres_anios_a': 0, 'tres_anios_n': 0, 'tres_anios_sin': 0,
        'lengua_orig_doc': 0,
        'lenguas': Counter(),
        'prejub': 0,
        'a_jubilar': 0,
    })

    area_trabajo_agg = defaultdict(lambda: {
        'docentes': 0, 'ues': set(), 'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'tres_anios_si': 0,
    })
    area_trabajo_depto = defaultdict(lambda: {
        'Rural': 0, 'Urbana': 0, 'Urbano-Provincial': 0, 'total': 0,
        'Rural_V': 0, 'Urbana_V': 0, 'Urbano-Provincial_V': 0,
    })

    # Acumulador unívoco para UE / UA
    ue_map = defaultdict(lambda: {
        'depto': '',
        'distrito': '',
        'distritos': Counter(),
        'municipios': Counter(),
        'identidades': Counter(),
        'ue': '',
        'lenguas': Counter(),
        'subsistema': '',
        'subsistemas': Counter(),
        'turno': '',
        'turnos': Counter(),
        'nivel_autorizado': '',
        'direccion': '',
        'cord_x': None,
        'cord_y': None,
        'dependencia': 'FISCAL',
        'dependencias': Counter(),
        'area_trabajo': Counter(),
        'estudiantes': 0,
        'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'total': 0,
        'prejubilados': 0,
        'prejub_v': 0, 'prejub_a': 0, 'prejub_n': 0, 'prejub_sin': 0,
        'a_jubilar': 0,
        'jub_v': 0, 'jub_a': 0, 'jub_n': 0, 'jub_sin': 0,
        'no_prejub_no_pert': 0,
        'tres_anios_si': 0,
        'tres_anios_v': 0, 'tres_anios_a': 0, 'tres_anios_n': 0, 'tres_anios_sin': 0,
        'genero_fem': 0,
        'genero_masc': 0
    })

    ue_fixed_area = {}
    ue_matr_stats = defaultdict(lambda: {
        'V': 0, 'A': 0, 'N': 0, 'SIN': 0, 'total': 0,
        'estudiantes': 0, 'area': ''
    })

    total_filas = 0

    rows_iter = ws.iter_rows(min_row=1, values_only=True)
    header_row = next(rows_iter)
    col_map = {str(h).strip(): idx for idx, h in enumerate(header_row) if h is not None}

    def gcol(row, name: str, default_idx: int):
        idx = col_map.get(name, default_idx)
        return row[idx] if idx < len(row) else None

    for r in rows_iter:
        total_filas += 1
        raw_dep = gcol(r, 'departamento', 1)
        raw_dist = gcol(r, 'distrito', 3)
        raw_mun = gcol(r, 'municipio', 4)
        raw_ident = gcol(r, 'IDENTIDAD TERRITORIAL', 5)
        raw_id_ue = gcol(r, 'ID_UE', 6)
        raw_ue = gcol(r, 'ue', 7)
        raw_leng = gcol(r, 'LENGUA ENSEÑANDA UE,CEE,CEA', col_map.get('1º LENGUA ENSEÑANZA', 8))
        raw_est = gcol(r, 'cantidad_est', 9)
        raw_dep_tipo = gcol(r, 'Dependencia', 10)
        raw_sub = gcol(r, 'Subsistema', 11)
        raw_turno = gcol(r, 'Turno', 13)
        raw_niv_aut = gcol(r, 'Nivel Autorizado', 14)
        raw_dir = gcol(r, 'Dirección', 15)
        raw_cx = gcol(r, 'Cord X', 16)
        raw_cy = gcol(r, 'Cord Y', 17)
        raw_area_trab = gcol(r, 'area_trabajo', 20)
        raw_sexo = gcol(r, 'sexo', 22)
        raw_anios = gcol(r, 'años', 23)
        raw_cargo = gcol(r, 'cargo', 25)
        raw_esp = gcol(r, 'especialidad_formacion', 27)
        raw_fecha_em = gcol(r, 'fecha_emision', 28)
        raw_cond = gcol(r, 'condicion_formacion', 29)
        raw_caso = gcol(r, 'caso_aplicado', 30)
        raw_pert = gcol(r, 'pertinencia', 32)
        raw_niv = gcol(r, 'nivel', 33)
        raw_jub = gcol(r, 'Jubilacion', 34)
        raw_prejub = gcol(r, 'PreJubilacion', 35)
        raw_3anios = gcol(r, '3ANIOS_TRABAJANDO', 36)

        depto = str(raw_dep).strip().upper() if raw_dep else 'DESCONOCIDO'
        distrito = str(raw_dist).strip().upper() if raw_dist else 'DESCONOCIDO'
        municipio = str(raw_mun).strip().upper() if raw_mun else distrito
        identidad_territorial = str(raw_ident).strip().upper() if raw_ident else ''
        id_ue = int(raw_id_ue) if raw_id_ue and str(raw_id_ue).isdigit() else (raw_id_ue or 0)
        ue = str(raw_ue).strip().upper() if raw_ue else 'SIN NOMBRE'
        lengua_ensenanza = str(raw_leng).strip().upper() if raw_leng else ''
        cantidad_est = int(raw_est) if raw_est and str(raw_est).isdigit() else (int(raw_est) if isinstance(raw_est, (int, float)) else 0)
        dependencia = str(raw_dep_tipo).strip() if raw_dep_tipo else 'FISCAL'
        subsistema = str(raw_sub).strip() if raw_sub else 'Regular'
        turno = str(raw_turno).strip() if raw_turno else 'Mañana'
        nivel_aut = str(raw_niv_aut).strip() if raw_niv_aut else ''
        direccion = str(raw_dir).strip() if raw_dir else ''
        cord_x = raw_cx if isinstance(raw_cx, (int, float)) else None
        cord_y = raw_cy if isinstance(raw_cy, (int, float)) else None

        # Género (1: Masculino, 2: Femenino)
        sexo_raw = str(raw_sexo).strip() if raw_sexo is not None else ''
        if sexo_raw in ['2', 'F', 'FEMENINO']:
            gen_key = 'femenino'
        elif sexo_raw in ['1', 'M', 'MASCULINO']:
            gen_key = 'masculino'
        else:
            gen_key = 'otro'

        cargo = str(raw_cargo).strip().upper() if raw_cargo else ''
        esp_form = str(raw_esp).strip().upper() if raw_esp else 'SIN ESPECIALIDAD ESPECIFICADA'
        condicion = str(raw_cond).strip().upper() if raw_cond else 'OTRO'
        caso = str(raw_caso).strip() if raw_caso else 'SIN CASO'
        pert_raw = str(raw_pert).strip().upper() if raw_pert else 'SIN PERTINENCIA'
        nivel = str(raw_niv).strip() if raw_niv else 'OTRO'
        # Jubilación: Padrón Oficial (=IF(edad>=60, "SI", "NO"))
        is_jub = False
        jub_val = str(raw_jub).strip().upper() if raw_jub is not None else ''
        if jub_val == 'SI':
            is_jub = True
        else:
            try:
                if raw_anios is not None and float(raw_anios) >= 60:
                    is_jub = True
            except (ValueError, TypeError):
                pass
        jubilacion = 'SI' if is_jub else 'NO'
        prejubilacion = str(raw_prejub).strip().upper() if raw_prejub is not None else 'NO'
        tres_anios_si = (str(raw_3anios).strip().upper() == 'SI') if raw_3anios is not None else False
        area_trab_raw = str(raw_area_trab).strip() if raw_area_trab else 'Sin Registro'
        if area_trab_raw.upper() == 'RURAL':
            area_trab = 'Rural'
        elif area_trab_raw.upper() == 'URBANA':
            area_trab = 'Urbana'
        elif 'PROVINCIAL' in area_trab_raw.upper():
            area_trab = 'Urbano-Provincial'
        else:
            area_trab = area_trab_raw

        # Mapeo oficial de rangos
        if 'ALTA' in pert_raw or pert_raw == 'V':
            color = 'V'
        elif 'MEDIA' in pert_raw or pert_raw == 'A':
            color = 'A'
        elif 'BAJA' in pert_raw or pert_raw == 'N':
            color = 'N'
        else:
            color = 'SIN'

        is_prejub = (prejubilacion == 'SI')
        is_no_pert = color in ['N', 'SIN']

        # Acumular Jubilación tradicional
        jub_key_d = depto
        jub_key_dist = (depto, distrito)
        jub_nacional['total'] += 1
        jub_por_depto[jub_key_d]['total'] += 1
        jub_por_distrito[jub_key_dist]['total'] += 1
        if jubilacion == 'SI':
            jub_nacional['jubilacion'] += 1
            jub_por_depto[jub_key_d]['jubilacion'] += 1
            jub_por_distrito[jub_key_dist]['jubilacion'] += 1
        if is_prejub:
            jub_nacional['prejubilacion'] += 1
            jub_por_depto[jub_key_d]['prejubilacion'] += 1
            jub_por_distrito[jub_key_dist]['prejubilacion'] += 1

        # Acumular Prejubilación x Pertinencia
        if is_prejub:
            prejub_pert_nac['prejubilados']['total'] += 1
            prejub_pert_nac['prejubilados'][color] += 1
            if is_no_pert:
                prejub_pert_nac['prejubilados']['no_pertinentes'] += 1

            prejub_pert_depto[depto]['total'] += 1
            prejub_pert_depto[depto]['prejubilados'] += 1
            prejub_pert_depto[depto][f'prejub_{color.lower()}'] += 1
            if is_no_pert:
                prejub_pert_depto[depto]['prejub_no_pert'] += 1
        else:
            prejub_pert_nac['no_prejubilados']['total'] += 1
            prejub_pert_nac['no_prejubilados'][color] += 1
            if is_no_pert:
                prejub_pert_nac['no_prejubilados']['no_pertinentes'] += 1

            prejub_pert_depto[depto]['total'] += 1
            prejub_pert_depto[depto]['no_prejubilados'] += 1
            prejub_pert_depto[depto][f'no_prejub_{color.lower()}'] += 1
            if is_no_pert:
                prejub_pert_depto[depto]['no_prejub_no_pert'] += 1

            if jubilacion == 'SI':
                prejub_pert_nac['candidatos_jubilacion']['total'] += 1
                prejub_pert_nac['candidatos_jubilacion'][color] += 1
                if is_no_pert:
                    prejub_pert_nac['candidatos_jubilacion']['no_pertinentes'] += 1
                prejub_pert_depto[depto]['jub_total'] += 1
                prejub_pert_depto[depto][f'jub_{color.lower()}'] += 1
            else:
                prejub_pert_nac['en_ejercicio']['total'] += 1
                prejub_pert_nac['en_ejercicio'][color] += 1
                if is_no_pert:
                    prejub_pert_nac['en_ejercicio']['no_pertinentes'] += 1

        # Acumular Género
        genero_nac[gen_key]['total'] += 1
        genero_nac[gen_key][color] += 1
        if is_prejub:
            genero_nac[gen_key]['prejub'] += 1
        if not is_prejub and is_no_pert:
            genero_nac[gen_key]['no_prejub_no_pert'] += 1

        if gen_key in ['femenino', 'masculino']:
            genero_depto[depto][gen_key]['total'] += 1
            genero_depto[depto][gen_key][color] += 1
            if not is_prejub and is_no_pert:
                genero_depto[depto][gen_key]['no_prejub_no_pert'] += 1

        # Acumular Especialidad (normalizada a las 22 Especialidades Oficiales ESFM)
        norm_esp = normalize_especialidad_22(esp_form)
        if norm_esp:
            _, esp_canon = norm_esp
            especialidades_data[esp_canon]['docentes'] += 1
            especialidades_data[esp_canon][color] += 1
            if id_ue:
                especialidades_data[esp_canon]['ues'].add(id_ue)
            especialidades_data[esp_canon]['por_departamento'][depto][color] += 1
            especialidades_data[esp_canon]['por_departamento'][depto]['total'] += 1

        # Acumular area_trabajo (Rural / Urbana / Urbano-Provincial)
        at_rec = area_trabajo_agg[area_trab]
        at_rec['docentes'] += 1
        at_rec[color] += 1
        if id_ue:
            at_rec['ues'].add(id_ue)
        if tres_anios_si:
            at_rec['tres_anios_si'] += 1
        if area_trab in ('Rural', 'Urbana', 'Urbano-Provincial'):
            area_trabajo_depto[depto][area_trab] += 1
            area_trabajo_depto[depto]['total'] += 1
            if color == 'V':
                area_trabajo_depto[depto][f'{area_trab}_V'] += 1

        # Acumular 3ANIOS_TRABAJANDO
        t3_key = 'si' if tres_anios_si else 'no'
        tres_anios_nac[t3_key]['total'] += 1
        tres_anios_nac[t3_key][color] += 1
        tres_anios_depto[depto][t3_key] += 1
        tres_anios_depto[depto]['total'] += 1
        tres_anios_depto[depto][f'{t3_key}_{color.lower()}'] += 1

        # Acumular Lengua de Enseñanza / Etnias Originarias
        leng_tokens = [tok.strip() for tok in lengua_ensenanza.split(',') if tok.strip()]
        has_originaria = any(tok != 'CASTELLANO' for tok in leng_tokens)
        lenguas_depto[depto]['total'] += 1
        if not leng_tokens:
            lenguas_resumen['sin_registro'] += 1
            lenguas_depto[depto]['sin_registro'] += 1
        elif has_originaria:
            lenguas_resumen['bilingue_originaria'] += 1
            lenguas_depto[depto]['bilingue_originaria'] += 1
            if id_ue:
                lenguas_resumen['ues_con_originaria'].add(id_ue)
        else:
            lenguas_resumen['solo_castellano'] += 1
            lenguas_depto[depto]['solo_castellano'] += 1

        for tok in set(leng_tokens):
            lenguas_ind[tok]['docentes'] += 1
            lenguas_ind[tok][color] += 1
            if id_ue:
                lenguas_ind[tok]['ues'].add(id_ue)
            if tres_anios_si:
                lenguas_ind[tok]['tres_anios_si'] += 1
            if tok != 'CASTELLANO':
                lenguas_depto[depto]['orig_counter'][tok] += 1

        # Acumular Fecha de Emisión del Título de Especialidad
        anio_em = None
        if raw_fecha_em is not None:
            if hasattr(raw_fecha_em, 'year'):
                anio_em = int(raw_fecha_em.year)
            else:
                s_fe = str(raw_fecha_em).strip()
                if len(s_fe) >= 4 and s_fe[:4].isdigit():
                    anio_em = int(s_fe[:4])
        if anio_em is None or anio_em < 1950 or anio_em > 2027:
            cohorte_lbl = 'Sin fecha / No titulado'
            fecha_depto[depto]['sin_fecha'] += 1
        else:
            fecha_depto[depto]['con_fecha'] += 1
            if anio_em < 2000:
                cohorte_lbl = 'Antes de 2000'
                fecha_depto[depto]['antes_2010'] += 1
            elif anio_em <= 2009:
                cohorte_lbl = '2000–2009'
                fecha_depto[depto]['antes_2010'] += 1
            elif anio_em <= 2015:
                cohorte_lbl = '2010–2015'
                fecha_depto[depto]['d2010_2015'] += 1
            elif anio_em <= 2020:
                cohorte_lbl = '2016–2020'
                fecha_depto[depto]['d2016_2020'] += 1
            else:
                cohorte_lbl = '2021–2026'
                fecha_depto[depto]['d2021_2026'] += 1

        fecha_cohortes[cohorte_lbl]['docentes'] += 1
        fecha_cohortes[cohorte_lbl][color] += 1
        if tres_anios_si:
            fecha_cohortes[cohorte_lbl]['tres_anios_si'] += 1

        # Acumular por Distrito Educativo
        d_rec = distritos_agg[(depto, distrito)]
        d_rec['docentes'] += 1
        d_rec[color] += 1
        if id_ue:
            d_rec['ues'].add(id_ue)
        if municipio:
            d_rec['municipios'][municipio] += 1
        if identidad_territorial:
            d_rec['identidades'][identidad_territorial] += 1
        if tres_anios_si:
            d_rec['tres_anios_si'] += 1
            d_rec[f'tres_anios_{color.lower()}'] += 1
        if has_originaria:
            d_rec['lengua_orig_doc'] += 1
        for tok in set(leng_tokens):
            if tok != 'CASTELLANO':
                d_rec['lenguas'][tok] += 1
        if is_prejub:
            d_rec['prejub'] += 1
        if jubilacion == 'SI':
            d_rec['a_jubilar'] += 1

        # Acumular datos enriquecidos por UE / UA
        u_rec = ue_map[id_ue]
        u_rec['depto'] = depto
        u_rec['distritos'][distrito] += 1
        if municipio:
            u_rec['municipios'][municipio] += 1
        if identidad_territorial:
            u_rec['identidades'][identidad_territorial] += 1
        u_rec['ue'] = ue
        u_rec['total'] += 1
        u_rec[color] += 1
        if tres_anios_si:
            u_rec['tres_anios_si'] += 1
            u_rec[f'tres_anios_{color.lower()}'] += 1
        if area_trab:
            u_rec['area_trabajo'][area_trab] += 1
        u_rec['estudiantes'] = cantidad_est
        if lengua_ensenanza: u_rec['lenguas'][lengua_ensenanza] += 1
        if subsistema: u_rec['subsistemas'][subsistema] += 1
        if turno: u_rec['turnos'][turno] += 1
        if dependencia: u_rec['dependencias'][dependencia] += 1
        if nivel_aut and not u_rec['nivel_autorizado']: u_rec['nivel_autorizado'] = nivel_aut
        if direccion and not u_rec['direccion']: u_rec['direccion'] = direccion
        if cord_x is not None and u_rec['cord_x'] is None: u_rec['cord_x'] = cord_x
        if cord_y is not None and u_rec['cord_y'] is None: u_rec['cord_y'] = cord_y
        if is_prejub:
            u_rec['prejubilados'] += 1
            u_rec[f'prejub_{color.lower()}'] += 1
        if jubilacion == 'SI':
            u_rec['a_jubilar'] += 1
            u_rec[f'jub_{color.lower()}'] += 1
        if not is_prejub and is_no_pert: u_rec['no_prejub_no_pert'] += 1
        if gen_key == 'femenino': u_rec['genero_fem'] += 1
        elif gen_key == 'masculino': u_rec['genero_masc'] += 1

        # Determinar Área Rural / Urbana
        if id_ue in ue_fixed_area:
            area = ue_fixed_area[id_ue]
        else:
            k_ue = (depto, distrito, ue)
            if k_ue in ue_area_map:
                area = ue_area_map[k_ue]
            elif id_ue in sie_ue_areas:
                area = sie_ue_areas[id_ue]
            elif (depto, distrito) in dist_area_map:
                area = dist_area_map[(depto, distrito)]
            else:
                area = 'RURAL' if any(w in distrito for w in ['RURAL', 'CANTON', 'PROVINCIA', 'SEGUNDA', 'TERCERA', 'CUARTA']) else 'URBANA'
            ue_fixed_area[id_ue] = area

        # Acumular estadística para cálculo exacto de estudiantes
        u_stat = ue_matr_stats[id_ue]
        u_stat['area'] = area
        u_stat['estudiantes'] = cantidad_est
        u_stat['total'] += 1
        u_stat[color] += 1

        horas = 96.0

        # Resumen general
        resumen_rangos[color]['docentes'] += 1
        resumen_rangos[color]['asignaciones'] += 1
        resumen_rangos[color]['horas_total'] += horas
        if id_ue:
            resumen_rangos[color]['ues'].add(id_ue)
            tot_ues_all.add(id_ue)
        tot_horas_all += horas

        # Por Área general
        area_resumen[area]['docentes'] += 1
        area_resumen[area]['asignaciones'] += 1
        area_resumen[area]['horas_total'] += horas
        if id_ue:
            area_resumen[area]['ues'].add(id_ue)
            area_resumen[area]['rangos'][color]['ues'].add(id_ue)
        area_resumen[area]['rangos'][color]['docentes'] += 1
        area_resumen[area]['rangos'][color]['horas'] += horas

        # Por Departamento x Área
        deptos_area_data[depto][area]['docentes'] += 1
        deptos_area_data[depto][area]['horas'] += horas
        deptos_area_data[depto][area][color]['docentes'] += 1
        deptos_area_data[depto][area][color]['horas'] += horas
        if id_ue:
            deptos_area_data[depto][area]['ues'].add(id_ue)
            deptos_area_data[depto][area][color]['ues'].add(id_ue)

        # Por departamento
        deptos_data[depto][color]['docentes'] += 1
        deptos_data[depto][color]['horas'] += horas
        if id_ue:
            deptos_data[depto][color]['ues'].add(id_ue)

        # Por nivel
        niveles_data[nivel][color]['docentes'] += 1
        niveles_data[nivel][color]['horas'] += horas
        if id_ue:
            niveles_data[nivel][color]['ues'].add(id_ue)

        # Por condición
        condiciones_data[condicion][color]['docentes'] += 1
        condiciones_data[condicion][color]['horas'] += horas
        if id_ue:
            condiciones_data[condicion][color]['ues'].add(id_ue)

        # Por caso aplicado
        casos_data[caso][color]['docentes'] += 1
        casos_data[caso][color]['horas'] += horas

        # Desalineación
        if color == 'N':
            desalineacion_counts['fuera_especialidad'] += 1
            desalineacion_counts['total'] += 1
        elif color == 'SIN':
            desalineacion_counts['fuera_ambos'] += 1
            desalineacion_counts['total'] += 1

    wb.close()
    print(f"Lectura completa finalizada: {total_filas} registros procesados.")

    # Cálculo exacto de estudiantes según columna oficial cantidad_Est por UE
    estudiantes_por_rango_calc = {'V': 0.0, 'A': 0.0, 'N': 0.0, 'SIN': 0.0}
    estudiantes_por_area_calc = {'RURAL': 0, 'URBANA': 0}
    total_estudiantes_nacional = 0

    for id_ue, uinfo in ue_matr_stats.items():
        est_ue = uinfo['estudiantes']
        total_estudiantes_nacional += est_ue
        area_ue = uinfo['area']
        if area_ue in estudiantes_por_area_calc:
            estudiantes_por_area_calc[area_ue] += est_ue
        tot_d = uinfo['total']
        if tot_d > 0:
            for rk in ['V', 'A', 'N', 'SIN']:
                estudiantes_por_rango_calc[rk] += est_ue * (uinfo[rk] / tot_d)

    est_rango_enteros = {k: int(round(v)) for k, v in estudiantes_por_rango_calc.items()}
    diff_redondeo = total_estudiantes_nacional - sum(est_rango_enteros.values())
    if diff_redondeo != 0:
        est_rango_enteros['V'] += diff_redondeo

    resumen_json = {}
    for k in ['V', 'A', 'N', 'SIN']:
        v = resumen_rangos[k]
        resumen_json[k] = {
            'rango': k,
            'docentes': v['docentes'],
            'asignaciones': v['asignaciones'],
            'ues': len(v['ues']),
            'horas_total': int(round(v['horas_total'])),
            'estudiantes_atendidos': est_rango_enteros[k]
        }

    resumen_json['TOTAL'] = {
        'docentes': total_filas,
        'asignaciones': total_filas,
        'ues': len(tot_ues_all),
        'horas_total': int(round(tot_horas_all)),
        'estudiantes_atendidos': total_estudiantes_nacional
    }

    pct_esp = round((desalineacion_counts['fuera_especialidad'] / total_filas) * 100, 2)
    pct_ambos = round((desalineacion_counts['fuera_ambos'] / total_filas) * 100, 2)
    desalineacion_json = {
        'total_asignaciones_desalineadas': desalineacion_counts['total'],
        'docentes_unicos_afectados': desalineacion_counts['total'],
        'fuera_especialidad': desalineacion_counts['fuera_especialidad'],
        'fuera_nivel': 0,
        'fuera_ambos': desalineacion_counts['fuera_ambos'],
        'pct_fuera_especialidad': pct_esp,
        'pct_fuera_ambos': pct_ambos,
        'pct_fuera_nivel': 0.0
    }

    all_deptos = sorted(deptos_data.keys(), key=lambda d: deptos_orden.index(d) if d in deptos_orden else 99)
    por_depto_list = []
    for d in all_deptos:
        total_ues_depto = len(
            deptos_data[d]['V']['ues'] |
            deptos_data[d]['A']['ues'] |
            deptos_data[d]['N']['ues'] |
            deptos_data[d]['SIN']['ues']
        )
        d_dict = {'departamento': d, 'ues': total_ues_depto, 'rangos': {}}
        for rk in ['V', 'A', 'N', 'SIN']:
            d_dict['rangos'][rk] = {
                'docentes': deptos_data[d][rk]['docentes'],
                'ues': len(deptos_data[d][rk]['ues']),
                'horas': int(round(deptos_data[d][rk]['horas']))
            }
        por_depto_list.append(d_dict)

    por_nivel_list = []
    for n in sorted(niveles_data.keys()):
        ues_unicas_nivel = len(
            niveles_data[n]['V']['ues'] |
            niveles_data[n]['A']['ues'] |
            niveles_data[n]['N']['ues'] |
            niveles_data[n]['SIN']['ues']
        )
        n_dict = {'nivel': n, 'ues': ues_unicas_nivel, 'rangos': {}}
        for rk in ['V', 'A', 'N', 'SIN']:
            n_dict['rangos'][rk] = {
                'docentes': niveles_data[n][rk]['docentes'],
                'ues': len(niveles_data[n][rk]['ues']),
                'horas': int(round(niveles_data[n][rk]['horas']))
            }
        por_nivel_list.append(n_dict)

    # Estructura por Área
    por_area_json = {}
    for a_key in ['RURAL', 'URBANA']:
        a_info = area_resumen[a_key]
        a_tot = a_info['docentes']
        a_v = a_info['rangos']['V']['docentes']
        a_a = a_info['rangos']['A']['docentes']
        a_n = a_info['rangos']['N']['docentes']
        a_sin = a_info['rangos']['SIN']['docentes']

        por_area_json[a_key] = {
            'area': a_key,
            'docentes': a_tot,
            'pct_del_total': round((a_tot / total_filas) * 100, 2) if total_filas > 0 else 0.0,
            'ues': len(a_info['ues']),
            'horas_total': int(round(a_info['horas_total'])),
            'estudiantes_atendidos': estudiantes_por_area_calc.get(a_key, 0),
            'pct_alta': round((a_v / a_tot) * 100, 2) if a_tot > 0 else 0.0,
            'pct_media': round((a_a / a_tot) * 100, 2) if a_tot > 0 else 0.0,
            'pct_baja': round((a_n / a_tot) * 100, 2) if a_tot > 0 else 0.0,
            'pct_sin': round((a_sin / a_tot) * 100, 2) if a_tot > 0 else 0.0,
            'desalineados': a_n + a_sin,
            'pct_desalineados': round(((a_n + a_sin) / a_tot) * 100, 2) if a_tot > 0 else 0.0,
            'prioridad_formacion': a_a + a_n,
            'rangos': {
                rk: {
                    'rango': rk,
                    'docentes': a_info['rangos'][rk]['docentes'],
                    'pct': round((a_info['rangos'][rk]['docentes'] / a_tot) * 100, 2) if a_tot > 0 else 0.0,
                    'ues': len(a_info['rangos'][rk]['ues']),
                    'horas': int(round(a_info['rangos'][rk]['horas']))
                }
                for rk in ['V', 'A', 'N', 'SIN']
            }
        }

    # Estructura Departamento x Área
    por_depto_area_list = []
    for d in all_deptos:
        d_rural = deptos_area_data[d]['RURAL']
        d_urb = deptos_area_data[d]['URBANA']

        tot_r = d_rural['docentes']
        tot_u = d_urb['docentes']
        tot_d = tot_r + tot_u

        v_r = d_rural['V']['docentes']
        a_r = d_rural['A']['docentes']
        n_r = d_rural['N']['docentes']
        sin_r = d_rural['SIN']['docentes']

        v_u = d_urb['V']['docentes']
        a_u = d_urb['A']['docentes']
        n_u = d_urb['N']['docentes']
        sin_u = d_urb['SIN']['docentes']

        pct_alta_r = round((v_r / tot_r) * 100, 2) if tot_r > 0 else 0.0
        pct_alta_u = round((v_u / tot_u) * 100, 2) if tot_u > 0 else 0.0
        brecha_alta = round(pct_alta_u - pct_alta_r, 2)

        desal_r = n_r + sin_r
        desal_u = n_u + sin_u
        pct_desal_r = round((desal_r / tot_r) * 100, 2) if tot_r > 0 else 0.0
        pct_desal_u = round((desal_u / tot_u) * 100, 2) if tot_u > 0 else 0.0

        por_depto_area_list.append({
            'departamento': d,
            'total_docentes': tot_d,
            'total_ues': len(deptos_data[d]['V']['ues'] | deptos_data[d]['A']['ues'] | deptos_data[d]['N']['ues'] | deptos_data[d]['SIN']['ues']),
            'pct_rural_del_depto': round((tot_r / tot_d) * 100, 2) if tot_d > 0 else 0.0,
            'pct_urbana_del_depto': round((tot_u / tot_d) * 100, 2) if tot_d > 0 else 0.0,
            'brecha_alta_urbano_rural': brecha_alta,
            'brecha_desalineacion': round(pct_desal_r - pct_desal_u, 2),
            'rural': {
                'docentes': tot_r,
                'ues': len(d_rural['ues']),
                'horas': int(round(d_rural['horas'])),
                'pct_del_depto': round((tot_r / tot_d) * 100, 2) if tot_d > 0 else 0.0,
                'pct_alta': pct_alta_r,
                'pct_media': round((a_r / tot_r) * 100, 2) if tot_r > 0 else 0.0,
                'pct_baja': round((n_r / tot_r) * 100, 2) if tot_r > 0 else 0.0,
                'pct_sin': round((sin_r / tot_r) * 100, 2) if tot_r > 0 else 0.0,
                'desalineados': desal_r,
                'pct_desalineados': pct_desal_r,
                'prioridad_formacion': a_r + n_r,
                'V': {'docentes': v_r, 'pct': pct_alta_r, 'ues': len(d_rural['V']['ues'])},
                'A': {'docentes': a_r, 'pct': round((a_r / tot_r) * 100, 2) if tot_r > 0 else 0.0, 'ues': len(d_rural['A']['ues'])},
                'N': {'docentes': n_r, 'pct': round((n_r / tot_r) * 100, 2) if tot_r > 0 else 0.0, 'ues': len(d_rural['N']['ues'])},
                'SIN': {'docentes': sin_r, 'pct': round((sin_r / tot_r) * 100, 2) if tot_r > 0 else 0.0, 'ues': len(d_rural['SIN']['ues'])},
            },
            'urbana': {
                'docentes': tot_u,
                'ues': len(d_urb['ues']),
                'horas': int(round(d_urb['horas'])),
                'pct_del_depto': round((tot_u / tot_d) * 100, 2) if tot_d > 0 else 0.0,
                'pct_alta': pct_alta_u,
                'pct_media': round((a_u / tot_u) * 100, 2) if tot_u > 0 else 0.0,
                'pct_baja': round((n_u / tot_u) * 100, 2) if tot_u > 0 else 0.0,
                'pct_sin': round((sin_u / tot_u) * 100, 2) if tot_u > 0 else 0.0,
                'desalineados': desal_u,
                'pct_desalineados': pct_desal_u,
                'prioridad_formacion': a_u + n_u,
                'V': {'docentes': v_u, 'pct': pct_alta_u, 'ues': len(d_urb['V']['ues'])},
                'A': {'docentes': a_u, 'pct': round((a_u / tot_u) * 100, 2) if tot_u > 0 else 0.0, 'ues': len(d_urb['A']['ues'])},
                'N': {'docentes': n_u, 'pct': round((n_u / tot_u) * 100, 2) if tot_u > 0 else 0.0, 'ues': len(d_urb['N']['ues'])},
                'SIN': {'docentes': sin_u, 'pct': round((sin_u / tot_u) * 100, 2) if tot_u > 0 else 0.0, 'ues': len(d_urb['SIN']['ues'])},
            }
        })

    # 22 Especialidades Oficiales ESFM
    top_esp_list = []
    for esp_id, esp_nom in ESPECIALIDADES_22_OFICIALES:
        esp_val = especialidades_data[esp_nom]
        tot_esp = esp_val['docentes']
        dept_dict = {}
        for d_name in deptos_orden:
            dept_dict[d_name] = dict(esp_val['por_departamento'][d_name])
        top_esp_list.append({
            'especialidad': esp_nom,
            'docentes': tot_esp,
            'total_docentes': tot_esp,
            'ues': len(esp_val['ues']),
            'pct_alta': round((esp_val['V'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0,
            'pct_alta_pertinencia': round((esp_val['V'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0,
            'V': {'docentes': esp_val['V'], 'pct': round((esp_val['V'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0},
            'A': {'docentes': esp_val['A'], 'pct': round((esp_val['A'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0},
            'N': {'docentes': esp_val['N'], 'pct': round((esp_val['N'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0},
            'SIN': {'docentes': esp_val['SIN'], 'pct': round((esp_val['SIN'] / tot_esp) * 100, 2) if tot_esp > 0 else 0.0},
            'por_departamento': dept_dict
        })

    # Jubilación por depto y distrito
    jubilacion_json = {
        'nacional': jub_nacional,
        'por_departamento': [
            {'departamento': d, **v}
            for d, v in sorted(jub_por_depto.items(), key=lambda x: deptos_orden.index(x[0]) if x[0] in deptos_orden else 99)
        ],
        'por_distrito': [
            {'departamento': k[0], 'distrito': k[1], **v}
            for k, v in sorted(jub_por_distrito.items())
        ]
    }

    # NUEVO: Serializar No Prejubilados x No Pertinentes
    tot_no_prejub = prejub_pert_nac['no_prejubilados']['total']
    tot_no_prejub_no_pert = prejub_pert_nac['no_prejubilados']['no_pertinentes']
    tot_prejub = prejub_pert_nac['prejubilados']['total']
    tot_prejub_no_pert = prejub_pert_nac['prejubilados']['no_pertinentes']

    prejubilacion_pertinencia_json = {
        'nacional': {
            'total_docentes': total_filas,
            'prejubilados': {
                'total': tot_prejub,
                'pct_del_padron': round((tot_prejub / total_filas) * 100, 2) if total_filas > 0 else 0.0,
                'V': prejub_pert_nac['prejubilados']['V'],
                'A': prejub_pert_nac['prejubilados']['A'],
                'N': prejub_pert_nac['prejubilados']['N'],
                'SIN': prejub_pert_nac['prejubilados']['SIN'],
                'no_pertinentes': tot_prejub_no_pert,
                'pct_no_pertinentes': round((tot_prejub_no_pert / tot_prejub) * 100, 2) if tot_prejub > 0 else 0.0,
                'pct_alta': round((prejub_pert_nac['prejubilados']['V'] / tot_prejub) * 100, 2) if tot_prejub > 0 else 0.0
            },
            'no_prejubilados': {
                'total': tot_no_prejub,
                'pct_del_padron': round((tot_no_prejub / total_filas) * 100, 2) if total_filas > 0 else 0.0,
                'V': prejub_pert_nac['no_prejubilados']['V'],
                'A': prejub_pert_nac['no_prejubilados']['A'],
                'N': prejub_pert_nac['no_prejubilados']['N'],
                'SIN': prejub_pert_nac['no_prejubilados']['SIN'],
                'no_pertinentes': tot_no_prejub_no_pert,
                'pct_no_pertinentes': round((tot_no_prejub_no_pert / tot_no_prejub) * 100, 2) if tot_no_prejub > 0 else 0.0,
                'pct_alta': round((prejub_pert_nac['no_prejubilados']['V'] / tot_no_prejub) * 100, 2) if tot_no_prejub > 0 else 0.0
            },
            'candidatos_jubilacion': {
                'total': prejub_pert_nac['candidatos_jubilacion']['total'],
                'V': prejub_pert_nac['candidatos_jubilacion']['V'],
                'A': prejub_pert_nac['candidatos_jubilacion']['A'],
                'N': prejub_pert_nac['candidatos_jubilacion']['N'],
                'SIN': prejub_pert_nac['candidatos_jubilacion']['SIN'],
                'no_pertinentes': prejub_pert_nac['candidatos_jubilacion']['no_pertinentes'],
                'pct_alta': round((prejub_pert_nac['candidatos_jubilacion']['V'] / prejub_pert_nac['candidatos_jubilacion']['total']) * 100, 2) if prejub_pert_nac['candidatos_jubilacion']['total'] > 0 else 0.0,
            },
            'en_ejercicio': {
                'total': prejub_pert_nac['en_ejercicio']['total'],
                'V': prejub_pert_nac['en_ejercicio']['V'],
                'A': prejub_pert_nac['en_ejercicio']['A'],
                'N': prejub_pert_nac['en_ejercicio']['N'],
                'SIN': prejub_pert_nac['en_ejercicio']['SIN'],
                'no_pertinentes': prejub_pert_nac['en_ejercicio']['no_pertinentes'],
                'pct_alta': round((prejub_pert_nac['en_ejercicio']['V'] / prejub_pert_nac['en_ejercicio']['total']) * 100, 2) if prejub_pert_nac['en_ejercicio']['total'] > 0 else 0.0,
            },
            'no_prejubilados_no_pertinentes': tot_no_prejub_no_pert,
            'pct_no_prejubilados_no_pertinentes_sobre_total': round((tot_no_prejub_no_pert / total_filas) * 100, 2) if total_filas > 0 else 0.0,
            'pct_no_prejubilados_no_pertinentes_sobre_no_prejub': round((tot_no_prejub_no_pert / tot_no_prejub) * 100, 2) if tot_no_prejub > 0 else 0.0,
        },
        'por_departamento': [
            {
                'departamento': d,
                'total': prejub_pert_depto[d]['total'],
                'prejubilados': prejub_pert_depto[d]['prejubilados'],
                'no_prejubilados': prejub_pert_depto[d]['no_prejubilados'],
                'prejub_no_pert': prejub_pert_depto[d]['prejub_no_pert'],
                'prejub_v': prejub_pert_depto[d]['prejub_v'],
                'prejub_a': prejub_pert_depto[d]['prejub_a'],
                'prejub_n': prejub_pert_depto[d]['prejub_n'],
                'prejub_sin': prejub_pert_depto[d]['prejub_sin'],
                'no_prejub_no_pert': prejub_pert_depto[d]['no_prejub_no_pert'],
                'pct_no_prejub_no_pert': round((prejub_pert_depto[d]['no_prejub_no_pert'] / prejub_pert_depto[d]['no_prejubilados']) * 100, 2) if prejub_pert_depto[d]['no_prejubilados'] > 0 else 0.0,
                'no_prejub_v': prejub_pert_depto[d]['no_prejub_v'],
                'no_prejub_a': prejub_pert_depto[d]['no_prejub_a'],
                'no_prejub_n': prejub_pert_depto[d]['no_prejub_n'],
                'no_prejub_sin': prejub_pert_depto[d]['no_prejub_sin'],
                'jub_total': prejub_pert_depto[d]['jub_total'],
                'jub_v': prejub_pert_depto[d]['jub_v'],
                'jub_a': prejub_pert_depto[d]['jub_a'],
                'jub_n': prejub_pert_depto[d]['jub_n'],
                'jub_sin': prejub_pert_depto[d]['jub_sin'],
            }
            for d in all_deptos
        ]
    }

    # NUEVO: Serializar Métricas por Género
    tot_fem = genero_nac['femenino']['total']
    tot_masc = genero_nac['masculino']['total']
    genero_json = {
        'nacional': {
            'total_docentes': total_filas,
            'femenino': {
                'total': tot_fem,
                'pct_del_padron': round((tot_fem / total_filas) * 100, 2) if total_filas > 0 else 0.0,
                'V': genero_nac['femenino']['V'],
                'A': genero_nac['femenino']['A'],
                'N': genero_nac['femenino']['N'],
                'SIN': genero_nac['femenino']['SIN'],
                'pct_alta': round((genero_nac['femenino']['V'] / tot_fem) * 100, 2) if tot_fem > 0 else 0.0,
                'no_prejub_no_pert': genero_nac['femenino']['no_prejub_no_pert'],
            },
            'masculino': {
                'total': tot_masc,
                'pct_del_padron': round((tot_masc / total_filas) * 100, 2) if total_filas > 0 else 0.0,
                'V': genero_nac['masculino']['V'],
                'A': genero_nac['masculino']['A'],
                'N': genero_nac['masculino']['N'],
                'SIN': genero_nac['masculino']['SIN'],
                'pct_alta': round((genero_nac['masculino']['V'] / tot_masc) * 100, 2) if tot_masc > 0 else 0.0,
                'no_prejub_no_pert': genero_nac['masculino']['no_prejub_no_pert'],
            }
        },
        'por_departamento': [
            {
                'departamento': d,
                'total_femenino': genero_depto[d]['femenino']['total'],
                'pct_femenino_alta': round((genero_depto[d]['femenino']['V'] / genero_depto[d]['femenino']['total']) * 100, 2) if genero_depto[d]['femenino']['total'] > 0 else 0.0,
                'femenino_no_prejub_no_pert': genero_depto[d]['femenino']['no_prejub_no_pert'],
                'total_masculino': genero_depto[d]['masculino']['total'],
                'pct_masculino_alta': round((genero_depto[d]['masculino']['V'] / genero_depto[d]['masculino']['total']) * 100, 2) if genero_depto[d]['masculino']['total'] > 0 else 0.0,
                'masculino_no_prejub_no_pert': genero_depto[d]['masculino']['no_prejub_no_pert'],
            }
            for d in all_deptos
        ]
    }

    tres_anios_json = {
        'nacional': {
            'si': tres_anios_nac['si']['total'],
            'no': tres_anios_nac['no']['total'],
            'total': total_filas,
            'pct_si': round((tres_anios_nac['si']['total'] / total_filas) * 100, 2) if total_filas > 0 else 0.0,
            'por_rango': {
                rk: {'si': tres_anios_nac['si'][rk], 'no': tres_anios_nac['no'][rk]}
                for rk in ['V', 'A', 'N', 'SIN']
            },
        },
        'por_departamento': [
            {
                'departamento': d,
                'si': tres_anios_depto[d]['si'],
                'no': tres_anios_depto[d]['no'],
                'total': tres_anios_depto[d]['total'],
                'pct_si': round((tres_anios_depto[d]['si'] / tres_anios_depto[d]['total']) * 100, 2) if tres_anios_depto[d]['total'] > 0 else 0.0,
                'si_v': tres_anios_depto[d]['si_v'],
                'si_a': tres_anios_depto[d]['si_a'],
                'si_n': tres_anios_depto[d]['si_n'],
                'si_sin': tres_anios_depto[d]['si_sin'],
                'no_v': tres_anios_depto[d]['no_v'],
                'no_a': tres_anios_depto[d]['no_a'],
                'no_n': tres_anios_depto[d]['no_n'],
                'no_sin': tres_anios_depto[d]['no_sin'],
            }
            for d in all_deptos
        ],
    }

    lenguas_list = sorted(
        [
            {
                'lengua': l_name,
                'es_originaria': (l_name != 'CASTELLANO'),
                'docentes': lv['docentes'],
                'ues': len(lv['ues']),
                'V': lv['V'],
                'A': lv['A'],
                'N': lv['N'],
                'SIN': lv['SIN'],
                'pct_v': round((lv['V'] / lv['docentes']) * 100, 2) if lv['docentes'] > 0 else 0.0,
                'tres_anios_si': lv['tres_anios_si'],
            }
            for l_name, lv in lenguas_ind.items()
        ],
        key=lambda x: x['docentes'],
        reverse=True,
    )

    lenguas_json = {
        'resumen': {
            'solo_castellano': lenguas_resumen['solo_castellano'],
            'bilingue_originaria': lenguas_resumen['bilingue_originaria'],
            'sin_registro': lenguas_resumen['sin_registro'],
            'total': total_filas,
            'ues_con_originaria': len(lenguas_resumen['ues_con_originaria']),
        },
        'top_lenguas': lenguas_list,
        'por_departamento': [
            {
                'departamento': d,
                'solo_castellano': lenguas_depto[d]['solo_castellano'],
                'bilingue_originaria': lenguas_depto[d]['bilingue_originaria'],
                'sin_registro': lenguas_depto[d]['sin_registro'],
                'total': lenguas_depto[d]['total'],
                'lenguas_originarias_top': ', '.join(
                    f"{k} ({v})" for k, v in lenguas_depto[d]['orig_counter'].most_common(4)
                ) or 'Solo Castellano',
            }
            for d in all_deptos
        ],
    }

    fecha_emision_json = {
        'cohortes': [
            {
                'cohorte': c_lbl,
                'docentes': fecha_cohortes[c_lbl]['docentes'],
                'V': fecha_cohortes[c_lbl]['V'],
                'A': fecha_cohortes[c_lbl]['A'],
                'N': fecha_cohortes[c_lbl]['N'],
                'SIN': fecha_cohortes[c_lbl]['SIN'],
                'pct_v': round((fecha_cohortes[c_lbl]['V'] / fecha_cohortes[c_lbl]['docentes']) * 100, 2) if fecha_cohortes[c_lbl]['docentes'] > 0 else 0.0,
                'tres_anios_si': fecha_cohortes[c_lbl]['tres_anios_si'],
            }
            for c_lbl in COHORTES_ORDEN
        ],
        'por_departamento': [
            {
                'departamento': d,
                'con_fecha': fecha_depto[d]['con_fecha'],
                'sin_fecha': fecha_depto[d]['sin_fecha'],
                'antes_2010': fecha_depto[d]['antes_2010'],
                'd2010_2015': fecha_depto[d]['d2010_2015'],
                'd2016_2020': fecha_depto[d]['d2016_2020'],
                'd2021_2026': fecha_depto[d]['d2021_2026'],
            }
            for d in all_deptos
        ],
    }

    por_distrito_list = []
    for (d_dep, d_dist), dv in distritos_agg.items():
        tot_dist = dv['docentes']
        mun_main = dv['municipios'].most_common(1)[0][0] if dv['municipios'] else d_dist
        ident_main = dv['identidades'].most_common(1)[0][0] if dv['identidades'] else 'Sin Registro'
        leng_main = dv['lenguas'].most_common(1)[0][0] if dv['lenguas'] else 'CASTELLANO'
        por_distrito_list.append({
            'departamento': d_dep,
            'distrito': d_dist,
            'municipio': mun_main,
            'identidad_territorial': ident_main,
            'ues': len(dv['ues']),
            'docentes': tot_dist,
            'V': dv['V'],
            'A': dv['A'],
            'N': dv['N'],
            'SIN': dv['SIN'],
            'pct_v': round((dv['V'] / tot_dist) * 100, 2) if tot_dist > 0 else 0.0,
            'tres_anios_si': dv['tres_anios_si'],
            'tres_anios_pa': dv['tres_anios_v'],
            'tres_anios_f': dv['tres_anios_a'],
            'tres_anios_de': dv['tres_anios_n'],
            'tres_anios_dop': dv['tres_anios_sin'],
            'pct_tres_anios': round((dv['tres_anios_si'] / tot_dist) * 100, 2) if tot_dist > 0 else 0.0,
            'lengua_originaria_doc': dv['lengua_orig_doc'],
            'lengua_principal': leng_main,
            'prejub': dv['prejub'],
            'a_jubilar': dv['a_jubilar'],
        })
    por_distrito_list.sort(
        key=lambda x: (deptos_orden.index(x['departamento']) if x['departamento'] in deptos_orden else 99, -x['docentes'])
    )

    AREA_TRAB_ORDEN = ['Rural', 'Urbana', 'Urbano-Provincial']
    area_trabajo_json = {
        'resumen': [
            {
                'area': at_key,
                'docentes': area_trabajo_agg[at_key]['docentes'],
                'ues': len(area_trabajo_agg[at_key]['ues']),
                'V': area_trabajo_agg[at_key]['V'],
                'A': area_trabajo_agg[at_key]['A'],
                'N': area_trabajo_agg[at_key]['N'],
                'SIN': area_trabajo_agg[at_key]['SIN'],
                'pct_v': round((area_trabajo_agg[at_key]['V'] / area_trabajo_agg[at_key]['docentes']) * 100, 2) if area_trabajo_agg[at_key]['docentes'] > 0 else 0.0,
                'pct_del_total': round((area_trabajo_agg[at_key]['docentes'] / total_filas) * 100, 2) if total_filas > 0 else 0.0,
                'tres_anios_si': area_trabajo_agg[at_key]['tres_anios_si'],
            }
            for at_key in sorted(
                area_trabajo_agg.keys(),
                key=lambda k: AREA_TRAB_ORDEN.index(k) if k in AREA_TRAB_ORDEN else 99,
            )
        ],
        'por_departamento': [
            {
                'departamento': d,
                'rural': area_trabajo_depto[d]['Rural'],
                'urbana': area_trabajo_depto[d]['Urbana'],
                'urbano_provincial': area_trabajo_depto[d]['Urbano-Provincial'],
                'total': area_trabajo_depto[d]['total'],
                'rural_v': area_trabajo_depto[d]['Rural_V'],
                'urbana_v': area_trabajo_depto[d]['Urbana_V'],
                'urbano_provincial_v': area_trabajo_depto[d]['Urbano-Provincial_V'],
            }
            for d in all_deptos
        ],
    }

    final_payload = {
        'resumen': resumen_json,
        'desalineacion': desalineacion_json,
        'por_area': por_area_json,
        'por_departamento': por_depto_list,
        'por_departamento_area': por_depto_area_list,
        'por_nivel': por_nivel_list,
        'por_especialidad': top_esp_list,
        'jubilacion': jubilacion_json,
        'prejubilacion_pertinencia': prejubilacion_pertinencia_json,
        'genero': genero_json,
        'tres_anios': tres_anios_json,
        'lenguas': lenguas_json,
        'fecha_emision_titulo': fecha_emision_json,
        'por_distrito': por_distrito_list,
        'area_trabajo': area_trabajo_json,
    }

    os.makedirs(os.path.dirname(out_json_path), exist_ok=True)
    with open(out_json_path, 'w', encoding='utf-8') as f:
        json.dump(final_payload, f, ensure_ascii=False, indent=2)
    print(f"pertinencia_data.json guardado exitosamente.")

    # Construir lista completa de Unidades Educativas / Unidades Académicas (UA)
    ue_list = []
    ue_jub_out = {}

    for id_ue, counts in ue_map.items():
        v = counts['V']
        a = counts['A']
        n = counts['N']
        sin = counts['SIN']
        total = counts['total']
        pct_alta = round((v / total) * 100, 1) if total > 0 else 0.0

        if v == total:
            diagnostico = "Pertinencia Académica Óptima (100%)"
        elif pct_alta >= 75.0:
            diagnostico = "Pertinencia Académica General (≥75%)"
        elif pct_alta >= 50.0:
            diagnostico = "Flexibilización / Moderada (50%–74%)"
        elif (n + sin) > v:
            diagnostico = "Designación Excepcional Prioritaria"
        else:
            diagnostico = "Requiere Nivelación (<50%)"

        distrito_principal = max(counts['distritos'].items(), key=lambda x: x[1])[0] if counts['distritos'] else 'DESCONOCIDO'
        municipio_principal = max(counts['municipios'].items(), key=lambda x: x[1])[0] if counts['municipios'] else distrito_principal
        identidad_principal = max(counts['identidades'].items(), key=lambda x: x[1])[0] if counts['identidades'] else 'Sin Registro'
        lengua_principal = max(counts['lenguas'].items(), key=lambda x: x[1])[0] if counts['lenguas'] else 'Sin Registro'
        subsistema_principal = max(counts['subsistemas'].items(), key=lambda x: x[1])[0] if counts['subsistemas'] else 'Regular'
        turno_principal = max(counts['turnos'].items(), key=lambda x: x[1])[0] if counts['turnos'] else 'Mañana'
        dependencia_principal = max(counts['dependencias'].items(), key=lambda x: x[1])[0] if counts['dependencias'] else 'Fiscal'
        area_trabajo_principal = max(counts['area_trabajo'].items(), key=lambda x: x[1])[0] if counts['area_trabajo'] else 'Sin Registro'

        cord_x = counts['cord_x']
        cord_y = counts['cord_y']
        url_ubicacion = f"https://www.google.com/maps?q={cord_x},{cord_y}" if (cord_x is not None and cord_y is not None) else ""

        ue_item = {
            'cod_ue': id_ue,
            'departamento': counts['depto'],
            'distrito': distrito_principal,
            'municipio': municipio_principal,
            'ue': counts['ue'],
            'lengua_ensenanza': lengua_principal,
            'identidad_territorial': identidad_principal,
            'subsistema': subsistema_principal,
            'nivel_autorizado': counts['nivel_autorizado'] or 'Sin Registro',
            'turno': turno_principal,
            'dependencia': dependencia_principal,
            'area_trabajo': area_trabajo_principal,
            'direccion': counts['direccion'] or 'Sin Dirección Registrada',
            'cord_x': cord_x,
            'cord_y': cord_y,
            'url_ubicacion': url_ubicacion,
            'estudiantes': counts['estudiantes'],
            'docentes_alta_v': v,
            'docentes_media_a': a,
            'docentes_baja_n': n,
            'docentes_sin_pertinencia': sin,
            'total_docentes': total,
            'pct_alta_pertinencia': pct_alta,
            'prejubilados': counts['prejubilados'],
            'prejub_v': counts['prejub_v'],
            'prejub_a': counts['prejub_a'],
            'prejub_spc': counts['prejub_n'],
            'prejub_sfm': counts['prejub_sin'],
            'a_jubilar': counts['a_jubilar'],
            'jub_v': counts['jub_v'],
            'jub_a': counts['jub_a'],
            'jub_spc': counts['jub_n'],
            'jub_sfm': counts['jub_sin'],
            'genero_femenino': counts['genero_fem'],
            'genero_masculino': counts['genero_masc'],
            'tres_anios_si': counts['tres_anios_si'],
            'tres_anios_pa': counts['tres_anios_v'],
            'tres_anios_f': counts['tres_anios_a'],
            'tres_anios_de': counts['tres_anios_n'],
            'tres_anios_dop': counts['tres_anios_sin'],
            'diagnostico': diagnostico
        }
        ue_list.append(ue_item)

        ue_jub_out[str(id_ue)] = {
            'jubilacion': counts['a_jubilar'],
            'prejubilacion': counts['prejubilados'],
            'estudiantes': counts['estudiantes'],
            'dependencia': dependencia_principal
        }

    def sort_key(item):
        d = item['departamento']
        d_idx = deptos_orden.index(d) if d in deptos_orden else 99
        return (d_idx, item['distrito'], item['ue'])

    ue_list.sort(key=sort_key)

    with open(out_ue_json_path, 'w', encoding='utf-8') as f:
        json.dump(ue_list, f, ensure_ascii=False, indent=1)
    print(f"pertinencia_por_ue.json guardado con {len(ue_list)} UEs / UAs con coordenadas y campos completos.")

    with open(out_ue_jub_path, 'w', encoding='utf-8') as f:
        json.dump(ue_jub_out, f, ensure_ascii=False, indent=1)
    print(f"ue_jubilacion_data.json guardado.")

    print("==================================================")
    print(f"PROCESAMIENTO EXITOSO:")
    print(f"Docentes evaluados: {total_filas}")
    print(f"Alta (V): {resumen_rangos['V']['docentes']}")
    print(f"Media (A): {resumen_rangos['A']['docentes']}")
    print(f"Baja (N): {resumen_rangos['N']['docentes']}")
    print(f"Sin Pertinencia (SIN): {resumen_rangos['SIN']['docentes']}")
    print(f"No Prejubilados No Pertinentes: {tot_no_prejub_no_pert}")
    print(f"Docentes Femenino: {tot_fem} | Masculino: {tot_masc}")
    print(f"Total UEs consolidadas: {len(ue_list)}")
    print("==================================================")

if __name__ == "__main__":
    build_pertinencia_oficial()
