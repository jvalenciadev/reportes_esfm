#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Optimiza public/datos/result.json (116+ MB, 344 municipios) mediante:
  1. Simplificación geométrica Ramer-Douglas-Peucker + redondeo a 5 decimales.
  2. Cruce espacial (Bounding Box + Ray-Casting) con src/data/pertinencia_por_ue.json
     para enriquecer cada municipio con UEs, Docentes, % PA y Distritos Educativos.
Salida: public/geo/municipios_bolivia.geojson (~1-3 MB, listo para Leaflet Canvas).
"""

import json
import math
import os
from collections import Counter
from typing import Any, Dict, List, Tuple


def point_line_dist(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    dx = x2 - x1
    dy = y2 - y1
    if dx == 0.0 and dy == 0.0:
        return math.hypot(px - x1, py - y1)
    t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def rdp(points: List[List[float]], epsilon: float) -> List[List[float]]:
    """Simplificación iterativa Ramer-Douglas-Peucker para evitar recursión profunda."""
    n = len(points)
    if n <= 3:
        return points
    keep = [False] * n
    keep[0] = True
    keep[-1] = True
    stack: List[Tuple[int, int]] = [(0, n - 1)]

    while stack:
        start, end = stack.pop()
        if end - start <= 1:
            continue
        x1, y1 = points[start][0], points[start][1]
        x2, y2 = points[end][0], points[end][1]
        max_d = -1.0
        max_i = -1
        for i in range(start + 1, end):
            d = point_line_dist(points[i][0], points[i][1], x1, y1, x2, y2)
            if d > max_d:
                max_d = d
                max_i = i
        if max_d > epsilon and max_i != -1:
            keep[max_i] = True
            stack.append((start, max_i))
            stack.append((max_i, end))

    return [pt for pt, k in zip(points, keep) if k]


def simplify_ring(ring: List[List[float]], epsilon: float) -> List[List[float]]:
    if len(ring) < 4:
        return []
    # Descerrar para RDP sobre polilínea abierta y volver a cerrar
    is_closed = ring[0][0] == ring[-1][0] and ring[0][1] == ring[-1][1]
    pts = ring[:-1] if is_closed else ring
    if len(pts) <= 4:
        simp = pts
    else:
        mid = len(pts) // 2
        part1 = rdp(pts[: mid + 1], epsilon)
        part2 = rdp(pts[mid:], epsilon)
        simp = part1[:-1] + part2

    rounded = [[round(p[0], 5), round(p[1], 5)] for p in simp]
    # Eliminar duplicados consecutivos tras redondeo
    cleaned: List[List[float]] = []
    for p in rounded:
        if not cleaned or p[0] != cleaned[-1][0] or p[1] != cleaned[-1][1]:
            cleaned.append(p)
    if len(cleaned) < 3:
        return []
    if cleaned[0] != cleaned[-1]:
        cleaned.append(cleaned[0])
    if len(cleaned) < 4:
        return []
    return cleaned


def point_in_ring(x: float, y: float, ring: List[List[float]]) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def point_in_polygon(x: float, y: float, rings: List[List[List[float]]]) -> bool:
    if not rings or not point_in_ring(x, y, rings[0]):
        return False
    # Excluir huecos interiores
    for hole in rings[1:]:
        if point_in_ring(x, y, hole):
            return False
    return True


def normalize_depto(dep: str) -> str:
    s = (dep or "").strip().upper()
    s = (
        s.replace("Á", "A")
        .replace("É", "E")
        .replace("Í", "I")
        .replace("Ó", "O")
        .replace("Ú", "U")
        .replace("Ü", "U")
    )
    return " ".join(s.split())


def normalize_muni(m: str) -> str:
    s = normalize_depto(m)
    s = s.replace("Ñ", "N")
    return s


def main() -> None:
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    src_geo = os.path.join(root, "public", "datos", "result.json")
    src_ues = os.path.join(root, "src", "data", "pertinencia_por_ue.json")
    out_geo = os.path.join(root, "public", "geo", "municipios_bolivia.geojson")

    os.makedirs(os.path.dirname(out_geo), exist_ok=True)

    print(f"Cargando {src_geo}...")
    with open(src_geo, "r", encoding="utf-8") as f:
        geo = json.load(f)

    print(f"Cargando {src_ues}...")
    with open(src_ues, "r", encoding="utf-8") as f:
        ues = json.load(f)

    # Preparar puntos UE válidos (cord_x = lat, cord_y = lng)
    ue_points = []
    for u in ues:
        lat = u.get("cord_x")
        lng = u.get("cord_y")
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
            if -24.0 <= lat <= -8.0 and -71.0 <= lng <= -56.0:
                ue_points.append((lng, lat, u))

    print(f"UEs georreferenciadas válidas: {len(ue_points)}")

    epsilon = 0.002  # ~220m de tolerancia, excelente balance peso/precisión
    features_out: List[Dict[str, Any]] = []

    # Pre-simplificar geometrías y calcular BBox para Spatial Join rápido
    parsed_polys = []
    for feat in geo.get("features", []):
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates") or []
        props = feat.get("properties") or {}

        raw_polys = [coords] if gtype == "Polygon" else (coords if gtype == "MultiPolygon" else [])
        simp_polys: List[List[List[List[float]]]] = []
        min_x, min_y, max_x, max_y = 999.0, 999.0, -999.0, -999.0

        for poly in raw_polys:
            if not poly:
                continue
            outer = simplify_ring(poly[0], epsilon)
            if not outer:
                # Si un islote pequeño se colapsa con epsilon=0.002, reintentar con menor tolerancia
                outer = simplify_ring(poly[0], 0.0004)
            if not outer:
                continue
            rings_out = [outer]
            for hole in poly[1:]:
                h_simp = simplify_ring(hole, epsilon)
                if h_simp:
                    rings_out.append(h_simp)
            for pt in outer:
                if pt[0] < min_x:
                    min_x = pt[0]
                if pt[0] > max_x:
                    max_x = pt[0]
                if pt[1] < min_y:
                    min_y = pt[1]
                if pt[1] > max_y:
                    max_y = pt[1]
            simp_polys.append(rings_out)

        if not simp_polys:
            continue

        parsed_polys.append({
            "props": props,
            "polys": simp_polys,
            "bbox": (min_x, min_y, max_x, max_y),
        })

    print(f"Municipios simplificados: {len(parsed_polys)}. Ejecutando cruce espacial...")

    # Spatial Join
    stats = [
        {
            "ues": 0,
            "est": 0,
            "doc": 0,
            "pa": 0,
            "f": 0,
            "de": 0,
            "dop": 0,
            "np": 0,
            "prejub": 0,
            "jub": 0,
            "t3": 0,
            "t3_pa": 0,
            "t3_f": 0,
            "t3_de": 0,
            "t3_dop": 0,
            "distritos": Counter(),
            "identidades": Counter(),
            "lenguas": Counter(),
        }
        for _ in range(len(parsed_polys))
    ]

    # Índice oficial por (departamento, municipio) para asignación exacta y coincidencia parcial dentro del depto
    muni_by_key: Dict[Tuple[str, str], int] = {}
    muni_list_by_depto: Dict[str, List[Tuple[str, int]]] = {}
    for idx, mp in enumerate(parsed_polys):
        pr = mp["props"]
        dk = normalize_depto(pr.get("departamen", ""))
        mk = normalize_muni(pr.get("municipio", ""))
        if dk and mk:
            muni_by_key[(dk, mk)] = idx
            muni_list_by_depto.setdefault(dk, []).append((mk, idx))

    # Pasada 1: identificar qué municipios tienen asignación directa por columna oficial municipio
    def resolve_name_idx(u_dep: str, u_mun: str) -> int | None:
        idx = muni_by_key.get((u_dep, u_mun))
        if idx is None and u_dep and u_mun and u_mun not in ("DESCONOCIDO", "SIN REGISTRO"):
            candidates = [
                c_idx for mk, c_idx in muni_list_by_depto.get(u_dep, [])
                if u_mun in mk or mk in u_mun
            ]
            if len(candidates) == 1:
                idx = candidates[0]
        return idx

    def resolve_geo_idx(u: Dict[str, Any]) -> int | None:
        lat = u.get("cord_x")
        lng = u.get("cord_y")
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)) and -24.0 <= lat <= -8.0 and -71.0 <= lng <= -56.0:
            for idx, mp in enumerate(parsed_polys):
                bx0, by0, bx1, by1 = mp["bbox"]
                if lng < bx0 or lng > bx1 or lat < by0 or lat > by1:
                    continue
                for rings in mp["polys"]:
                    if point_in_polygon(lng, lat, rings):
                        return idx
        return None

    name_counts = Counter()
    pre_resolved = []
    for u in ues:
        u_dep = normalize_depto(u.get("departamento", ""))
        u_mun = normalize_muni(u.get("municipio", ""))
        n_idx = resolve_name_idx(u_dep, u_mun)
        if n_idx is not None:
            name_counts[n_idx] += 1
        pre_resolved.append((u, n_idx))

    # Pasada 2: si el GPS cae dentro de un municipio sin nombre directo en planilla (ej. Santos Mercado,
    # Villa Nueva, Bella Flor, agrupados bajo otro municipio/distrito), usar ubicación GPS real;
    # en caso contrario, respetar columna oficial municipio para evitar contaminación fronteriza.
    matched_by_name = 0
    matched_by_geo = 0
    for u, n_idx in pre_resolved:
        g_idx = resolve_geo_idx(u)
        if g_idx is not None and name_counts[g_idx] == 0:
            target_idx = g_idx
            matched_by_geo += 1
        elif n_idx is not None:
            target_idx = n_idx
            matched_by_name += 1
        else:
            target_idx = g_idx
            if target_idx is not None:
                matched_by_geo += 1

        if target_idx is not None:
            st = stats[target_idx]
            st["ues"] += 1
            st["est"] += int(u.get("estudiantes", 0) or 0)
            st["doc"] += int(u.get("total_docentes", 0) or 0)
            st["pa"] += int(u.get("docentes_alta_v", 0) or 0)
            st["f"] += int(u.get("docentes_media_a", 0) or 0)
            st["de"] += int(u.get("docentes_baja_n", 0) or 0)
            st["dop"] += int(u.get("docentes_sin_pertinencia", 0) or 0)
            st["prejub"] += int(u.get("prejubilados", 0) or 0)
            st["jub"] += int(u.get("a_jubilar", 0) or 0)
            st["t3"] += int(u.get("tres_anios_si", 0) or 0)
            st["t3_pa"] += int(u.get("tres_anios_pa", 0) or 0)
            st["t3_f"] += int(u.get("tres_anios_f", 0) or 0)
            st["t3_de"] += int(u.get("tres_anios_de", 0) or 0)
            st["t3_dop"] += int(u.get("tres_anios_dop", 0) or 0)
            no_pj = int(u.get("docentes_baja_n", 0) or 0) + int(u.get("docentes_sin_pertinencia", 0) or 0) - (int(u.get("prejub_spc", 0) or 0) + int(u.get("prejub_sfm", 0) or 0))
            st["np"] += max(0, no_pj)
            dist = (u.get("distrito") or "").strip().upper()
            if dist:
                st["distritos"][dist] += 1
            ident = (u.get("identidad_territorial") or "").strip().upper()
            if ident and ident != "SIN REGISTRO":
                st["identidades"][ident] += 1
            leng = (u.get("lengua_ensenanza") or "").strip().upper()
            if leng and leng != "SIN REGISTRO":
                st["lenguas"][leng] += 1

    matched_ues = matched_by_name + matched_by_geo
    print(f"Cruce completado: {matched_by_name} por columna oficial municipio + {matched_by_geo} por GPS respaldo.")

    for idx, mp in enumerate(parsed_polys):
        props = mp["props"]
        st = stats[idx]
        doc = st["doc"]
        pct_pa = round((st["pa"] / doc) * 100, 1) if doc > 0 else 0.0
        t3_tot = st["t3"]
        pct_t3_pa = round((st["t3_pa"] / t3_tot) * 100, 1) if t3_tot > 0 else 0.0
        top_dists = [d for d, _ in st["distritos"].most_common(5)]
        top_ident = ", ".join(k for k, _ in st["identidades"].most_common(3)) or "Sin Registro"
        top_leng = ", ".join(k for k, _ in st["lenguas"].most_common(2)) or "Sin Registro"

        new_props = {
            "c_ut": props.get("c_ut", ""),
            "depto": normalize_depto(props.get("departamen", "")),
            "depto_lbl": props.get("departamen", ""),
            "provincia": props.get("provincia", ""),
            "municipio": props.get("municipio", ""),
            "capital": props.get("capital", ""),
            "ues": st["ues"],
            "est": st["est"],
            "doc": doc,
            "pa": st["pa"],
            "f": st["f"],
            "de": st["de"],
            "dop": st["dop"],
            "pct_pa": pct_pa,
            "np": st["np"],
            "prejub": st["prejub"],
            "jub": st["jub"],
            "t3": t3_tot,
            "t3_pa": st["t3_pa"],
            "t3_f": st["t3_f"],
            "t3_de": st["t3_de"],
            "t3_dop": st["t3_dop"],
            "pct_t3_pa": pct_t3_pa,
            "identidad": top_ident,
            "lengua": top_leng,
            "distritos": top_dists,
        }

        geom_out = (
            {"type": "Polygon", "coordinates": mp["polys"][0]}
            if len(mp["polys"]) == 1
            else {"type": "MultiPolygon", "coordinates": mp["polys"]}
        )
        features_out.append({
            "type": "Feature",
            "properties": new_props,
            "geometry": geom_out,
        })

    out_fc = {"type": "FeatureCollection", "features": features_out}
    with open(out_geo, "w", encoding="utf-8") as f:
        json.dump(out_fc, f, ensure_ascii=False, separators=(",", ":"))

    size_mb = round(os.path.getsize(out_geo) / (1024 * 1024), 2)
    print(f"Generado: {out_geo} ({size_mb} MB, {len(features_out)} municipios, {matched_ues} UEs cruzadas)")


if __name__ == "__main__":
    main()
