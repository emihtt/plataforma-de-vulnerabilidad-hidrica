// Espejos de agua detectados por unidad hidrográfica y superficie mensual del embalse.
// Producto exploratorio y opcional: si un archivo falta o no cumple el contrato, esa parte no se muestra
// y el resto de la app sigue igual. Aquí solo se dice lo que consta en los archivos; el método va en la nota.
import { useEffect, useState } from 'react'
import { rutaDatos } from './datos'
import { dec, num, plural } from './formato'
import { ESCALA } from './indice'

export const ARCHIVO_NOTA = 'nota_metodologica_espejos_0.1.md'
export const ARCHIVO_ESPEJOS = 'espejos_por_unidad.json'
export const ARCHIVO_EMBALSE = 'embalse_superficie.json'
/** Año de la segunda fecha: está fijo en los nombres de columna del contrato (n_espejos_2026, ha_2026). */
export const ANIO_RECIENTE = 2026
/** Las hectáreas llegan redondeadas a milésimas: la diferencia puede variar en el último decimal. */
export const TOLERANCIA_HA = 0.01

export interface EspejosUnidad {
  id_unidad: string
  anio_base: number
  n_espejos_base: number
  ha_base: number
  n_espejos_2026: number
  ha_2026: number
  dif_n: number
  dif_ha: number
}

export interface PuntoEmbalse {
  /** Mes en formato AAAA-MM */
  fecha: string
  superficie_ha: number
}

// ---------- Validación ----------

const CAMPO_GEOMETRIA = /^(geom|geometry|geometria|geometries|geometrias|the_geom|coordinates|coordenadas|wkt|wkb|bbox|centroid|centroide|lat|latitud|latitude|lon|lng|long|longitud|longitude|x|y|poligono|polygon|features?)$/
const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const esFinito = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const esEntero = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** Una fila válida es un objeto plano: sin campos de geometría ni valores anidados (listas u objetos). */
function filaPlana(x: unknown): Record<string, unknown> | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null
  for (const [clave, valor] of Object.entries(x)) {
    if (CAMPO_GEOMETRIA.test(sinAcentos(clave.trim()))) return null
    if (typeof valor === 'object' && valor !== null) return null
  }
  return x as Record<string, unknown>
}

/** Devuelve las filas con solo los campos del contrato, o null si el archivo no lo cumple. */
export function normalizarEspejos(crudo: unknown): EspejosUnidad[] | null {
  if (!Array.isArray(crudo) || !crudo.length) return null
  const vistos = new Set<string>()
  const salida: EspejosUnidad[] = []
  for (const x of crudo) {
    const f = filaPlana(x)
    if (!f) return null
    const { id_unidad, anio_base, n_espejos_base, ha_base, n_espejos_2026, ha_2026, dif_n, dif_ha } = f
    if (typeof id_unidad !== 'string' || !id_unidad.trim() || vistos.has(id_unidad)) return null
    if (!esEntero(anio_base) || anio_base < 1900 || anio_base >= ANIO_RECIENTE) return null
    if (!esEntero(n_espejos_base) || n_espejos_base < 0 || !esEntero(n_espejos_2026) || n_espejos_2026 < 0) return null
    if (!esFinito(ha_base) || ha_base < 0 || !esFinito(ha_2026) || ha_2026 < 0) return null
    if (!esEntero(dif_n) || dif_n !== n_espejos_2026 - n_espejos_base) return null
    if (!esFinito(dif_ha) || Math.abs(dif_ha - (ha_2026 - ha_base)) > TOLERANCIA_HA) return null
    vistos.add(id_unidad)
    salida.push({ id_unidad, anio_base, n_espejos_base, ha_base, n_espejos_2026, ha_2026, dif_n, dif_ha })
  }
  return salida
}

const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/

/** Devuelve la serie ordenada por mes, o null si el archivo no cumple el contrato. */
export function normalizarEmbalse(crudo: unknown): PuntoEmbalse[] | null {
  if (!Array.isArray(crudo) || crudo.length < 2) return null
  const vistos = new Set<string>()
  const salida: PuntoEmbalse[] = []
  for (const x of crudo) {
    const f = filaPlana(x)
    if (!f) return null
    const { fecha, superficie_ha } = f
    if (typeof fecha !== 'string' || !FORMATO_MES.test(fecha) || vistos.has(fecha)) return null
    if (!esFinito(superficie_ha) || superficie_ha < 0) return null
    vistos.add(fecha)
    salida.push({ fecha, superficie_ha })
  }
  return salida.sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// ---------- Fechas y textos ----------

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Meses transcurridos desde el año 0: sirve para saber si dos fechas AAAA-MM son consecutivas. */
export function indiceMes(fecha: string): number {
  const [a, m] = fecha.split('-').map(Number)
  return a * 12 + (m - 1)
}

/** '2026-10' -> 'octubre de 2026' */
export function mesLargo(fecha: string): string {
  const [a, m] = fecha.split('-').map(Number)
  return `${MESES[m - 1]} de ${a}`
}

export function hectareas(x: number): string {
  return `${dec(x)} ha`
}

export function conteoEspejos(n: number): string {
  return `${num(n)} ${plural(n, 'espejo', 'espejos')}`
}

/** Número con signo explícito para la diferencia observada entre fechas: '+31', '−221.1', '0'. */
export function conSigno(x: number, formato: (x: number) => string = dec): string {
  const texto = formato(Math.abs(x))
  if (x === 0 || texto === formato(0)) return texto
  return `${x > 0 ? '+' : '−'}${texto}`
}

// ---------- Mapa: clases de superficie detectada por unidad ----------

export const CLASES_SUPERFICIE = [
  { rotulo: 'Menos de 5 ha', desde: 0, color: ESCALA[0] },
  { rotulo: '5 a 50 ha', desde: 5, color: ESCALA[1] },
  { rotulo: '50 a 500 ha', desde: 50, color: ESCALA[2] },
  { rotulo: '500 ha o más', desde: 500, color: ESCALA[3] },
] as const
export const COLOR_SIN_DATO = '#FFFFFF'

export function claseSuperficie(ha: number): number {
  let clase = 0
  while (clase < CLASES_SUPERFICIE.length - 1 && ha >= CLASES_SUPERFICIE[clase + 1].desde) clase++
  return clase
}

/** Color de cada unidad según su superficie detectada en el año reciente. */
export function coloresPorUnidad(filas: EspejosUnidad[]): Map<string, string> {
  return new Map(filas.map((f) => [f.id_unidad, CLASES_SUPERFICIE[claseSuperficie(f.ha_2026)].color]))
}

// ---------- Gráfica del embalse ----------

/** Serie para la gráfica. Si falta un mes, se inserta un hueco para que la línea no una los vecinos. */
export function serieEmbalse(puntos: PuntoEmbalse[]): { t: number; ha: number | null }[] {
  const aTiempo = (i: number) => Date.UTC(Math.floor(i / 12), i % 12, 1)
  const salida: { t: number; ha: number | null }[] = []
  let previo: number | null = null
  for (const p of puntos) {
    const i = indiceMes(p.fecha)
    if (previo !== null && i - previo > 1) salida.push({ t: aTiempo(previo + 1), ha: null })
    salida.push({ t: aTiempo(i), ha: p.superficie_ha })
    previo = i
  }
  return salida
}

/** Eje vertical en números redondos que encierra la serie sin obligarla a empezar en cero. */
export function ejeHectareas(valores: number[]): { min: number; max: number; marcas: number[] } {
  const menor = Math.min(...valores)
  const mayor = Math.max(...valores)
  for (const paso of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]) {
    const min = Math.max(0, Math.floor(menor / paso) * paso)
    let max = Math.ceil(mayor / paso) * paso
    if (max <= min) max = min + paso
    const tramos = Math.round((max - min) / paso)
    if (tramos <= 5) return { min, max, marcas: Array.from({ length: tramos + 1 }, (_, i) => min + i * paso) }
  }
  return { min: 0, max: mayor, marcas: [0, mayor] }
}

// ---------- Descarga ----------

const descargas = new Map<string, Promise<unknown>>()

async function descargar(archivo: string): Promise<unknown> {
  const control = new AbortController()
  const limite = setTimeout(() => control.abort(), 12000)
  try {
    const r = await fetch(rutaDatos(archivo), { signal: control.signal })
    if (!r.ok) return null
    if ((r.headers.get('content-type') ?? '').includes('text/html')) return null // el servidor devolvió la página en lugar del archivo
    return (await r.json()) as unknown
  } catch {
    return null
  } finally {
    clearTimeout(limite)
  }
}

/** Una sola descarga por archivo aunque lo pidan varias vistas; si falla, la siguiente vista lo intenta de nuevo. */
function traerOpcional(archivo: string): Promise<unknown> {
  let p = descargas.get(archivo)
  if (!p) {
    p = descargar(archivo)
    descargas.set(archivo, p)
    void p.then((valor) => { if (valor === null) descargas.delete(archivo) })
  }
  return p
}

function useOpcional<T>(archivo: string, normalizar: (crudo: unknown) => T | null): T | null {
  const [valor, setValor] = useState<T | null>(null)
  useEffect(() => {
    let activo = true
    void traerOpcional(archivo).then((crudo) => { if (activo) setValor(crudo === null ? null : normalizar(crudo)) })
    return () => { activo = false }
  }, [archivo, normalizar])
  return valor
}

/** Espejos por unidad; null mientras carga, si el archivo falta o si no cumple el contrato. */
export function useEspejos(): EspejosUnidad[] | null {
  return useOpcional(ARCHIVO_ESPEJOS, normalizarEspejos)
}

/** Serie mensual del embalse; null mientras carga, si el archivo falta o si no cumple el contrato. */
export function useEmbalse(): PuntoEmbalse[] | null {
  return useOpcional(ARCHIVO_EMBALSE, normalizarEmbalse)
}

// ---------- Nota metodológica ----------

declare const __NOTA_ESPEJOS__: boolean | undefined

/**
 * true si la nota ya estaba en public/data cuando se compiló el sitio (lo revisa vite.config.ts).
 * No se consulta desde el navegador: mientras la nota no exista, esa consulta respondería 404
 * y la revisión automática de la publicación (scripts/qa_pages.py) no admite errores HTTP.
 */
export const notaDisponible: boolean = typeof __NOTA_ESPEJOS__ !== 'undefined' && __NOTA_ESPEJOS__ === true

export const rutaNota = () => rutaDatos(ARCHIVO_NOTA)

/** El archivo cuenta como nota solo si trae texto y no es una página HTML puesta en su lugar. */
export function esNotaValida(texto: string): boolean {
  return /^(?!<!doctype|<html)\S/i.test(texto.trimStart())
}
