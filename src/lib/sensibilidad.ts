// Sensibilidad del orden de prioridad a los pesos: lectura de public/data/sensibilidad_indice.json
// (lo genera pipeline/14_sensibilidad.py). El panel es opcional: si el archivo falta o no cumple
// lo mínimo, no se muestra nada y la aplicación sigue igual.
import { useEffect, useState } from 'react'
import { rutaDatos } from './datos'
import { dec, num } from './formato'
import { COMPONENTES } from './indice'

export interface LocalidadSensibilidad {
  cve_loc: string
  nombre: string
  /** Lugar con los pesos de arranque. */
  rango_base: number
  /** Fracción (0 a 1) de simulaciones en que quedó entre las primeras `top`. */
  pct_simulaciones_en_primeras_10: number
  rango_p5: number
  rango_p95: number
}

export interface EscenarioSensibilidad {
  clave: string
  descripcion: string
  n_vectores: number
  n_primeras_10_estables: number
  correlacion_rangos_mediana: number | null
}

export interface ParRedundancia {
  a: string
  b: string
  rho: number
  n: number
}

export interface Sensibilidad {
  version: string
  estado: string
  nota: string
  parametros: {
    pesos_base: Record<string, number>
    top: number
    umbral_estable: number
    simulaciones: number
    n_localidades: number
  }
  resumen: { n_primeras_10_estables: number }
  escenarios: EscenarioSensibilidad[]
  pares: ParRedundancia[]
  /** Ordenadas por `rango_base`. */
  localidades: LocalidadSensibilidad[]
}

/** Correlación de rangos (valor absoluto) desde la que dos variables «se parecen». */
export const UMBRAL_REDUNDANCIA = 0.6
/** El intervalo de lugares que publica el pipeline va del percentil 5 al 95. */
export const PERCENTILES_INTERVALO = [5, 95] as const

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const esEntero = (x: unknown, minimo: number): x is number => esNumero(x) && Number.isInteger(x) && x >= minimo
const esFraccion = (x: unknown): x is number => esNumero(x) && x >= 0 && x <= 1
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''

function leerLocalidad(x: unknown): LocalidadSensibilidad | null {
  if (!esObjeto(x)) return null
  const { cve_loc, nombre, rango_base, pct_simulaciones_en_primeras_10: pct, rango_p5, rango_p95 } = x
  if (!esTexto(cve_loc) || !esTexto(nombre) || !esEntero(rango_base, 1) || !esFraccion(pct)) return null
  if (!esEntero(rango_p5, 1) || !esEntero(rango_p95, 1) || rango_p5 > rango_p95) return null
  return { cve_loc, nombre, rango_base, pct_simulaciones_en_primeras_10: pct, rango_p5, rango_p95 }
}

function leerEscenarios(x: unknown, top: number): EscenarioSensibilidad[] {
  if (!esObjeto(x)) return []
  return Object.entries(x).flatMap(([clave, e]) => {
    if (!esObjeto(e) || !esTexto(e.descripcion) || !esEntero(e.n_vectores, 1)) return []
    if (!esEntero(e.n_primeras_10_estables, 0) || e.n_primeras_10_estables > top) return []
    const rho = e.correlacion_rangos_mediana
    return [{
      clave,
      descripcion: e.descripcion,
      n_vectores: e.n_vectores,
      n_primeras_10_estables: e.n_primeras_10_estables,
      correlacion_rangos_mediana: esNumero(rho) && Math.abs(rho) <= 1 ? rho : null,
    }]
  })
}

function leerPares(x: unknown): ParRedundancia[] {
  if (!esObjeto(x) || !Array.isArray(x.pares)) return []
  return x.pares.flatMap((p: unknown) =>
    esObjeto(p) && esTexto(p.a) && esTexto(p.b) && esNumero(p.rho) && Math.abs(p.rho) <= 1 && esEntero(p.n, 1)
      ? [{ a: p.a, b: p.b, rho: p.rho, n: p.n }]
      : [],
  )
}

/**
 * Valida y normaliza el JSON. Devuelve `null` si falta algo de lo que el panel afirma:
 * parámetros, pesos de arranque, las `top` primeras localidades o un resumen que no
 * coincide con las filas. Los escenarios y la redundancia son opcionales.
 */
export function leerSensibilidad(crudo: unknown): Sensibilidad | null {
  if (!esObjeto(crudo) || !esObjeto(crudo.parametros) || !esObjeto(crudo.resumen) || !Array.isArray(crudo.localidades)) return null
  const { top, umbral_estable, simulaciones, pesos_base } = crudo.parametros
  if (!esEntero(top, 1) || !esFraccion(umbral_estable) || umbral_estable === 0 || !esEntero(simulaciones, 1)) return null
  if (!esObjeto(pesos_base)) return null
  const pesos = Object.entries(pesos_base)
  if (!pesos.length || !pesos.every(([, v]) => esNumero(v) && v >= 0) || !pesos.some(([, v]) => (v as number) > 0)) return null

  const localidades: LocalidadSensibilidad[] = []
  for (const fila of crudo.localidades) {
    const l = leerLocalidad(fila)
    if (!l) return null
    localidades.push(l)
  }
  localidades.sort((a, b) => a.rango_base - b.rango_base)
  // Lugares 1..n sin repetir y claves únicas: así las primeras `top` filas son exactamente las `top` primeras.
  if (localidades.length < top || localidades.some((l, i) => l.rango_base !== i + 1)) return null
  if (new Set(localidades.map((l) => l.cve_loc)).size !== localidades.length) return null

  const estables = crudo.resumen.n_primeras_10_estables
  const contadas = localidades.slice(0, top).filter((l) => l.pct_simulaciones_en_primeras_10 >= umbral_estable).length
  if (!esEntero(estables, 0) || estables !== contadas) return null

  return {
    version: typeof crudo.version === 'string' ? crudo.version : '',
    estado: typeof crudo.estado === 'string' ? crudo.estado : '',
    nota: typeof crudo.nota === 'string' ? crudo.nota : '',
    parametros: { pesos_base: Object.fromEntries(pesos) as Record<string, number>, top, umbral_estable, simulaciones, n_localidades: localidades.length },
    resumen: { n_primeras_10_estables: estables },
    escenarios: leerEscenarios(crudo.escenarios, top),
    pares: leerPares(crudo.redundancia),
    localidades,
  }
}

/** El análisis solo describe la app si se hizo con los mismos pesos de arranque. */
export function correspondeAPesosBase(s: Sensibilidad, pesosBase: Record<string, number>): boolean {
  const claves = new Set([...Object.keys(s.parametros.pesos_base), ...Object.keys(pesosBase)])
  return [...claves].every((k) => Math.abs((s.parametros.pesos_base[k] ?? 0) - (pesosBase[k] ?? 0)) < 1e-6)
}

/** Fracción (0 a 1) como porcentaje con un decimal: 0.999 no se redondea a «100 %». */
export function pctFino(x: number): string {
  return `${dec(x * 100)} %`
}

export interface FilaSensibilidad extends LocalidadSensibilidad {
  seMantiene: boolean
}

/** Las `top` primeras localidades con los pesos de arranque. */
export function filasPrincipales(s: Sensibilidad): FilaSensibilidad[] {
  const { top, umbral_estable } = s.parametros
  return s.localidades.slice(0, top).map((l) => ({ ...l, seMantiene: l.pct_simulaciones_en_primeras_10 >= umbral_estable }))
}

export function frasePrincipal(s: Sensibilidad): string {
  const { top, umbral_estable, simulaciones } = s.parametros
  const n = s.resumen.n_primeras_10_estables
  const sujeto = n === 0 ? `Ninguna de las ${num(top)}` : `${num(n)} de las ${num(top)}`
  const verbo = n <= 1 ? 'se mantiene' : 'se mantienen'
  return `${sujeto} localidades con mayor prioridad ${verbo} entre las ${num(top)} primeras en al menos ${pctFino(umbral_estable)} de ${num(simulaciones)} simulaciones con pesos distintos.`
}

/** Lo que el número principal no dice: qué tan lejos queda el resto y quién entra desde fuera. */
export function fraseContraste(s: Sensibilidad): string {
  const { top } = s.parametros
  const filas = filasPrincipales(s)
  const resto = filas.filter((f) => !f.seMantiene)
  const partes: string[] = []
  if (resto.length === 1) {
    partes.push(`La otra depende más de los pesos: queda entre las ${num(top)} primeras en ${pctFino(resto[0].pct_simulaciones_en_primeras_10)} de las simulaciones.`)
  } else if (resto.length > 1) {
    const minimo = Math.min(...resto.map((f) => f.pct_simulaciones_en_primeras_10))
    partes.push(`Las otras ${num(resto.length)} dependen más de los pesos: la que menos se mantiene queda entre las ${num(top)} primeras en ${pctFino(minimo)} de las simulaciones.`)
  }
  const fuera = s.localidades.slice(top)
  if (fuera.length) {
    const mayor = fuera.reduce((a, b) => (b.pct_simulaciones_en_primeras_10 > a.pct_simulaciones_en_primeras_10 ? b : a))
    if (mayor.pct_simulaciones_en_primeras_10 > 0) {
      partes.push(`Fuera de ese grupo, la que más veces entra es ${mayor.nombre} (lugar ${num(mayor.rango_base)} con los pesos de arranque): ${pctFino(mayor.pct_simulaciones_en_primeras_10)}.`)
    }
  }
  return partes.join(' ')
}

export function fraseMetodo(s: Sensibilidad): string {
  const { top, simulaciones } = s.parametros
  return `Se repitió el cálculo ${num(simulaciones)} veces con pesos al azar cercanos a los pesos de arranque y se contó en cuántas quedó cada localidad entre las primeras ${num(top)}.`
}

/** «lugares 1 a 4», o «lugar 1» si no se movió. */
export function intervaloLugares(l: LocalidadSensibilidad): string {
  return l.rango_p5 === l.rango_p95 ? `lugar ${num(l.rango_p5)}` : `lugares ${num(l.rango_p5)} a ${num(l.rango_p95)}`
}

export function nombreComponente(clave: string): string {
  return COMPONENTES.find((c) => c.clave === clave)?.nombre ?? clave
}

/** Cambia las claves internas («sin_drenaje») de un texto del pipeline por su nombre en la app. */
export function descripcionLegible(texto: string): string {
  return [...COMPONENTES]
    .sort((a, b) => b.clave.length - a.clave.length)
    .reduce((t, c) => t.split(c.clave).join(c.nombre), texto)
}

export function paresRedundantes(s: Sensibilidad, umbral = UMBRAL_REDUNDANCIA): ParRedundancia[] {
  return s.pares.filter((p) => Math.abs(p.rho) >= umbral).sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho))
}

/** Correlación con tres decimales: con dos, 0.999 se leería «1.00». */
export function rhoTexto(x: number | null): string {
  return x === null ? 'sin dato' : x.toFixed(3)
}

let memoria: Sensibilidad | null = null

/** Descarga el análisis una vez por sesión. `null` mientras carga, si falta o si es inválido. */
export function useSensibilidad(): Sensibilidad | null {
  const [s, setS] = useState<Sensibilidad | null>(memoria)
  useEffect(() => {
    if (memoria) return
    let activo = true
    const control = new AbortController()
    const limite = setTimeout(() => control.abort(), 12000)
    fetch(rutaDatos('sensibilidad_indice.json'), { signal: control.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => {
        const leido = leerSensibilidad(j)
        if (leido) memoria = leido
        if (activo) setS(leido)
      })
      .catch(() => {}) // sin archivo, sin conexión o con otro formato: el panel no aparece
      .finally(() => clearTimeout(limite))
    return () => { activo = false; clearTimeout(limite); control.abort() }
  }, [])
  return s
}
