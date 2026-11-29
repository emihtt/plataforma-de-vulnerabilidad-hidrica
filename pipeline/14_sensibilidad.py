"""Paso 14. Sensibilidad del índice de prioridad hídrica comunitaria a sus pesos.

Pruebas (todas sobre los mismos rangos percentiles publicados por 06_indice.py):
  1. Dirichlet del repositorio (concentración y semilla de parametros.yaml). Es la prueba principal
     del contrato de archivos.
  2. Dirichlet con concentración alternativa (menos exigente), para ver cuánto cambia la conclusión.
  3. Rejilla gruesa: pesos múltiplos de 0.25 que suman 1 (incluye pesos en cero).
  4. Rejilla fina acotada: múltiplos de 0.05 con piso de 0.05 en cada componente.
  5. Pesos iguales y «quitar un componente a la vez».
Además: correlación entre los seis componentes (redundancia).

Productos:
  public/data/sensibilidad_indice.json   (contrato de archivos; lo lee el panel de la app)
  interno/sensibilidad_indice.md         (borrador de la media página; revisar antes de usar)

Uso (desde pipeline/, igual que los demás pasos):
  python 14_sensibilidad.py
  python 14_sensibilidad.py --top 10 --umbral 0.8 --conc-alt 30

Esto mide cuánto depende el orden de los pesos. No valida el índice.
"""
from __future__ import annotations

import argparse
import json
from itertools import combinations
from pathlib import Path

import numpy as np

from comun import cargar_localidades, parametros
from formulas import indice_ponderado, n_grupo_superior, rango_percentil, robustez

# Debe coincidir con ORIGEN de 06_indice.py (componente -> propiedad de la localidad).
ORIGEN = {
    "sin_agua_entubada": "pct_sin_agua",
    "marginacion": "marg_valor",
    "aislamiento": "dist_cabecera_km",
    "sin_almacenamiento": "pct_sin_almacenamiento_max",
    "sin_drenaje": "pct_sin_drenaje",
    "hogares_indigenas": "pct_hog_indigena",
}

RAIZ = Path(__file__).resolve().parents[1]
VERSION = "0.1"


# ---------- utilidades ----------

def rangos_promedio(x) -> np.ndarray:
    """Rangos 1..n con promedio en empates (para Spearman sin depender de scipy)."""
    x = np.asarray(x, dtype=float)
    orden = np.argsort(x, kind="stable")
    r = np.empty(len(x))
    r[orden] = np.arange(1, len(x) + 1)
    for v in np.unique(x):
        m = x == v
        r[m] = r[m].mean()
    return r


def spearman(a, b) -> float | None:
    ra, rb = rangos_promedio(a), rangos_promedio(b)
    if ra.std() == 0 or rb.std() == 0:
        return None
    return float(np.corrcoef(ra, rb)[0, 1])


def composiciones(k: int, m: int) -> np.ndarray:
    """Todos los vectores de k enteros >= 0 que suman m (estrellas y barras)."""
    total = m + k - 1
    filas = []
    for c in combinations(range(total), k - 1):
        cortes = (-1,) + c + (total,)
        filas.append([cortes[i + 1] - cortes[i] - 1 for i in range(k)])
    return np.array(filas, dtype=int)


def rejilla_pesos(k: int, m: int, piso: int = 0) -> np.ndarray:
    """Pesos múltiplos de 1/m que suman 1, con al menos `piso`/m en cada componente."""
    libre = m - k * piso
    if libre < 0:
        raise ValueError("El piso no cabe en la rejilla")
    return (composiciones(k, libre) + piso) / m


def pesos_dirichlet(w_base, concentracion: float, sims: int, semilla: int) -> np.ndarray:
    """Misma generación que formulas.robustez, para que los resultados sean comparables."""
    rng = np.random.default_rng(semilla)
    return rng.dirichlet(np.asarray(w_base, dtype=float) * concentracion, size=sims)


def indices_por_pesos(W: np.ndarray, matriz: np.ndarray) -> np.ndarray:
    """Índice por vector de pesos (filas de W) y localidad. Reparte el peso de lo que falta.
    Queda NaN si la localidad solo tiene datos en componentes con peso 0 (artefacto de la rejilla)."""
    presente = ~np.isnan(matriz)
    r = np.where(presente, matriz, 0.0)
    numer = W @ r.T
    denom = W @ presente.T.astype(float)
    with np.errstate(invalid="ignore", divide="ignore"):
        idx = numer / denom
    idx[denom <= 1e-12] = np.nan
    return idx


def rangos_de_indices(idx: np.ndarray) -> tuple[np.ndarray, int]:
    """Lugar 1..n por fila (desempate por posición original, como 06_indice.py).
    Devuelve (rangos, número de vectores con algún índice indefinido)."""
    indef = int(np.isnan(idx).any(axis=1).sum())
    seguro = np.where(np.isnan(idx), -np.inf, idx)
    orden = np.argsort(-seguro, axis=1, kind="stable")
    n = idx.shape[1]
    rangos = np.empty_like(orden)
    np.put_along_axis(rangos, orden, np.tile(np.arange(1, n + 1), (idx.shape[0], 1)), axis=1)
    return rangos, indef


def evaluar(nombre, descripcion, W, matriz, rango_base, top, umbral):
    idx = indices_por_pesos(W, matriz)
    rangos, indef = rangos_de_indices(idx)
    pct = (rangos <= top).mean(axis=0)
    mediana = np.median(rangos, axis=0)
    base_top = rango_base <= top
    fuera = pct[~base_top]
    res = {
        "nombre": nombre,
        "descripcion": descripcion,
        "n_vectores": int(W.shape[0]),
        "n_primeras_10_estables": int((pct[base_top] >= umbral).sum()),
        "pct_minimo_entre_primeras_10_base": round(float(pct[base_top].min()), 4),
        "pct_maximo_fuera_de_primeras_10_base": round(float(fuera.max()), 4) if fuera.size else None,
        "correlacion_rangos_mediana": _redondea(spearman(rango_base, mediana)),
        "vectores_con_indice_indefinido": indef,
    }
    return res, rangos, pct, mediana


def _redondea(x, d=4):
    return None if x is None else round(float(x), d)


def correlaciones_componentes(matriz: np.ndarray, comps: list[str]):
    """Correlación entre rangos percentiles, solo con localidades que tienen ambos componentes."""
    k = len(comps)
    mat = [[None] * k for _ in range(k)]
    pares = []
    for i in range(k):
        for j in range(k):
            ok = ~np.isnan(matriz[:, i]) & ~np.isnan(matriz[:, j])
            if ok.sum() < 3 or matriz[ok, i].std() == 0 or matriz[ok, j].std() == 0:
                continue
            rho = float(np.corrcoef(matriz[ok, i], matriz[ok, j])[0, 1])
            mat[i][j] = round(rho, 3)
            if i < j:
                pares.append({"a": comps[i], "b": comps[j], "rho": round(rho, 3), "n": int(ok.sum())})
    pares.sort(key=lambda p: -abs(p["rho"]))
    return mat, pares


# ---------- texto ----------

def pct_txt(x):
    return "—" if x is None else f"{100 * x:.0f} %"


def redactar_md(meta, escenarios, locs_top, pares, umbral, top):
    p = escenarios["dirichlet_repo"]
    lineas = [
        "# Sensibilidad del índice de prioridad a los pesos (borrador)",
        "",
        f"_Versión {VERSION}. Generado por `14_sensibilidad.py`. Revisar y ajustar antes de usarlo._",
        "",
        "## Qué se hizo",
        "",
        f"Se variaron los seis pesos del índice (pesos base: {meta['pesos_base_txt']}) y se recalculó el orden de "
        f"las {meta['n_localidades']} localidades en cada caso, con los rangos percentiles publicados. Se usaron dos "
        f"tipos de prueba: (1) {meta['sims']} vectores de pesos aleatorios (distribución Dirichlet, concentración "
        f"{meta['conc']}, semilla {meta['semilla']}) y (2) rejillas sistemáticas de pesos que suman 1. Los pesos base "
        "son un supuesto por validar; esta prueba mide cuánto depende el orden de ellos, no si el índice es válido.",
        "",
        "## Resultado principal",
        "",
        f"De las {top} localidades con mayor prioridad con los pesos base, **{p['n_primeras_10_estables']}** "
        f"se mantienen entre las {top} primeras en al menos {int(umbral * 100)} % de las simulaciones Dirichlet. "
        f"La correlación de rangos (Spearman) entre el orden base y el orden mediano simulado es "
        f"{p['correlacion_rangos_mediana']}. La localidad menos estable del grupo aparece en "
        f"{pct_txt(p['pct_minimo_entre_primeras_10_base'])} de las simulaciones; la que más entra desde fuera del grupo, "
        f"en {pct_txt(p['pct_maximo_fuera_de_primeras_10_base'])}.",
        "",
        "| Lugar base | Localidad | % Dirichlet en primeras " + str(top) + " | % rejilla fina | Rango p5–p95 (Dirichlet) |",
        "| --- | --- | --- | --- | --- |",
    ]
    for l in locs_top:
        lineas.append(f"| {l['rango_base']} | {l['nombre']} | {pct_txt(l['pct_simulaciones_en_primeras_10'])} | "
                      f"{pct_txt(l['pct_rejilla_fina_en_primeras_10'])} | {l['rango_p5']}–{l['rango_p95']} |")
    lineas += ["", "## Contraste con otras pruebas", "",
               f"| Prueba | Vectores | Estables de las {top} (≥ {int(umbral * 100)} %) | Spearman con orden base |",
               "| --- | --- | --- | --- |"]
    for e in escenarios.values():
        lineas.append(f"| {e['descripcion']} | {e['n_vectores']} | {e['n_primeras_10_estables']} | "
                      f"{e['correlacion_rangos_mediana']} |")
    lineas += ["",
               "En las pruebas de un solo vector (pesos iguales, quitar un componente) «estables» es cuántas de las "
               f"{top} base siguen en las {top} primeras. En las rejillas el porcentaje es la fracción de combinaciones, "
               "no una probabilidad: todas las combinaciones pesan igual y algunas (con pesos en cero) son poco "
               "plausibles.", "", "## Variables redundantes", ""]
    altos = [q for q in pares if abs(q["rho"]) >= 0.6]
    if altos:
        lineas.append("Pares de componentes con correlación de rangos de al menos 0.6 en valor absoluto "
                      "(cuentan parcialmente lo mismo):")
        lineas.append("")
        for q in altos:
            lineas.append(f"- {q['a']} y {q['b']}: {q['rho']} (n = {q['n']})")
    else:
        lineas.append("Ningún par de componentes alcanza una correlación de rangos de 0.6 en valor absoluto. "
                      f"La mayor es {pares[0]['a']} y {pares[0]['b']}: {pares[0]['rho']}." if pares else
                      "No hubo datos suficientes para calcular correlaciones.")
    lineas += ["", "## Límites", "",
               "- Solo se prueban los pesos; no la elección de los componentes, el uso de rangos percentiles ni el "
               "tratamiento de las localidades con componentes sin dato (su peso se reparte entre los demás).",
               "- La concentración Dirichlet y el paso de la rejilla son decisiones del equipo; por eso se reportan varias.",
               "- Resultados exploratorios, por validar con quienes usarán el orden de prioridad.", ""]
    return "\n".join(lineas)


# ---------- principal ----------

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--top", type=int, default=10, help="tamaño del grupo prioritario (por defecto 10)")
    ap.add_argument("--umbral", type=float, default=0.8, help="fracción para llamar «estable» (0.8)")
    ap.add_argument("--conc-alt", type=float, default=30.0, help="concentración Dirichlet alternativa (30)")
    ap.add_argument("--salida-json", type=Path, default=RAIZ / "public" / "data" / "sensibilidad_indice.json")
    ap.add_argument("--salida-md", type=Path, default=RAIZ / "interno" / "sensibilidad_indice.md")
    a = ap.parse_args()

    par = parametros()
    pesos = par["indice_prioridad"]["pesos"]
    assert abs(sum(pesos.values()) - 1) < 1e-9, "Los pesos del índice deben sumar 1"
    assert set(pesos) == set(ORIGEN), "ORIGEN no coincide con los pesos de parametros.yaml"
    comps = list(pesos)
    k = len(comps)
    w_base = np.array([pesos[c] for c in comps], dtype=float)

    props = [f["properties"] for f in cargar_localidades()["features"] if not f["properties"]["enmascarada"]]
    n = len(props)
    assert n > a.top, "Hay menos localidades que el tamaño del grupo prioritario"

    # Mismos rangos (redondeados a 4 decimales) que 06_indice.py
    rangos = {c: [None if r is None else round(r, 4) for r in rango_percentil([p.get(ORIGEN[c]) for p in props])]
              for c in comps}
    matriz = np.array([[np.nan if rangos[c][i] is None else rangos[c][i] for c in comps] for i in range(n)])

    # Orden base: exactamente la lógica de 06_indice.py
    indices = [indice_ponderado({c: rangos[c][i] for c in comps}, pesos)[0] for i in range(n)]
    assert all(v is not None for v in indices), "Hay localidades sin ningún componente con dato"
    orden = sorted(range(n), key=lambda i: (-indices[i], i))
    rango_base = np.empty(n, dtype=int)
    for pos, i in enumerate(orden):
        rango_base[i] = pos + 1

    avisos = []
    if all("iphc_lugar" in p for p in props):
        if not np.array_equal(rango_base, np.array([p["iphc_lugar"] for p in props])):
            avisos.append("El orden base recalculado no coincide con iphc_lugar de las localidades. "
                          "¿Se corrió 06_indice.py con los mismos parámetros?")

    rb = par["robustez"]
    sims, conc, semilla = rb["simulaciones"], rb["concentracion_dirichlet"], rb["semilla"]

    # Verificación contra formulas.robustez (grupo superior = ceil(n/5)); debe coincidir exactamente.
    W_rep = pesos_dirichlet(w_base, conc, sims, semilla)
    rg_rep, _ = rangos_de_indices(indices_por_pesos(W_rep, matriz))
    pct_grupo = (rg_rep <= n_grupo_superior(n)).mean(axis=0)
    if not np.allclose(pct_grupo, robustez(matriz, w_base, sims, conc, semilla)):
        avisos.append("La simulación no reproduce formulas.robustez; revisar antes de publicar.")

    # Escenarios
    esc_def = [
        ("dirichlet_repo", f"Dirichlet del repositorio (concentración {conc}, {sims} sim.)", W_rep),
        ("dirichlet_alt", f"Dirichlet más cercano al base (concentración {a.conc_alt:g}, {sims} sim.)",
         pesos_dirichlet(w_base, a.conc_alt, sims, semilla)),
        ("rejilla_gruesa", "Rejilla de paso 0.25 (incluye pesos en cero)", rejilla_pesos(k, 4)),
        ("rejilla_fina", "Rejilla de paso 0.05 con piso de 0.05 por componente", rejilla_pesos(k, 20, piso=1)),
        ("pesos_iguales", "Pesos iguales (1/6 cada uno)", np.full((1, k), 1 / k)),
    ]
    for j, c in enumerate(comps):
        w = w_base.copy()
        w[j] = 0.0
        esc_def.append((f"sin_{c}", f"Sin «{c}» (pesos restantes reescalados)", (w / w.sum())[None, :]))
    for _, _, W in esc_def:
        assert np.allclose(W.sum(axis=1), 1), "Pesos que no suman 1"

    escenarios, resultados = {}, {}
    for nombre, desc, W in esc_def:
        res, rg, pct, med = evaluar(nombre, desc, W, matriz, rango_base, a.top, a.umbral)
        escenarios[nombre] = res
        resultados[nombre] = (rg, pct, med)

    rg_d, pct_d, med_d = resultados["dirichlet_repo"]
    p5 = np.percentile(rg_d, 5, axis=0)
    p95 = np.percentile(rg_d, 95, axis=0)
    pct_fina = resultados["rejilla_fina"][1]
    pct_gruesa = resultados["rejilla_gruesa"][1]

    corr_mat, pares = correlaciones_componentes(matriz, comps)

    # --- JSON (contrato de archivos + extras) ---
    locs = []
    for pos in orden:
        p = props[pos]
        locs.append({
            "cve_loc": p["cvegeo"],            # CONFIRMAR con Emi y Alan el nombre del identificador
            "nombre": p["nombre"],
            "rango_base": int(rango_base[pos]),
            "pct_simulaciones_en_primeras_10": round(float(pct_d[pos]), 4),
            "pct_rejilla_gruesa_en_primeras_10": round(float(pct_gruesa[pos]), 4),
            "pct_rejilla_fina_en_primeras_10": round(float(pct_fina[pos]), 4),
            "rango_mediano": float(med_d[pos]),
            "rango_p5": int(round(p5[pos])),
            "rango_p95": int(round(p95[pos])),
        })
    prin = escenarios["dirichlet_repo"]
    salida = {
        "version": VERSION,
        "estado": "exploratorio",
        "nota": "Mide cuánto depende el orden de los pesos. No valida el índice. Pesos base: supuesto por validar.",
        "parametros": {
            "pesos_base": pesos, "top": a.top, "umbral_estable": a.umbral, "simulaciones": sims,
            "concentracion_dirichlet": conc, "concentracion_alternativa": a.conc_alt, "semilla": semilla,
            "n_localidades": n,
        },
        "resumen": {
            "n_primeras_10_estables": prin["n_primeras_10_estables"],
            "correlacion_rangos_mediana": prin["correlacion_rangos_mediana"],
            "pct_minimo_entre_primeras_10_base": prin["pct_minimo_entre_primeras_10_base"],
            "pct_maximo_fuera_de_primeras_10_base": prin["pct_maximo_fuera_de_primeras_10_base"],
        },
        "escenarios": escenarios,
        "redundancia": {"componentes": comps, "matriz_correlacion_rangos": corr_mat, "pares": pares},
        "localidades": locs,
    }
    a.salida_json.parent.mkdir(parents=True, exist_ok=True)
    a.salida_json.write_text(json.dumps(salida, ensure_ascii=False, indent=1), encoding="utf-8")

    # --- Markdown ---
    meta = {"n_localidades": n, "sims": sims, "conc": conc, "semilla": semilla,
            "pesos_base_txt": ", ".join(f"{c} {w:.2f}" for c, w in pesos.items())}
    a.salida_md.parent.mkdir(parents=True, exist_ok=True)
    a.salida_md.write_text(redactar_md(meta, escenarios, locs[:a.top], pares, a.umbral, a.top), encoding="utf-8")

    print(f"Escrito {a.salida_json}")
    print(f"Escrito {a.salida_md}")
    print(f"Dirichlet (conc. {conc}): {prin['n_primeras_10_estables']} de {a.top} estables "
          f"(≥ {int(a.umbral * 100)} %); Spearman con la mediana {prin['correlacion_rangos_mediana']}")
    for nombre in ("dirichlet_alt", "rejilla_gruesa", "rejilla_fina", "pesos_iguales"):
        e = escenarios[nombre]
        print(f"  {nombre}: {e['n_primeras_10_estables']} estables; Spearman {e['correlacion_rangos_mediana']}")
    for av in avisos:
        print("AVISO:", av)


if __name__ == "__main__":
    main()
