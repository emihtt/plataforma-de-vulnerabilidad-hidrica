// Superficie mensual del embalse detectada por satélite.
// Dato opcional: si el archivo falta o no cumple el contrato, la tarjeta no se muestra y el resto de la app sigue igual.
// Aquí solo se dice lo que consta en el archivo y en la nota metodológica.
import { useEffect, useState } from 'react'
import { rutaDatos } from './datos'
import { dec, MESES } from './formato'

export const ARCHIVO_EMBALSE = 'embalse_superficie.json'
export const ARCHIVO_NOTA = 'nota_metodologica_espejos_0.1.md'

/**
 * Contraste de la serie con el almacenamiento promedio mensual de Conagua, tal como lo reporta
 * la nota metodológica 0.1 (apartado 6): número de meses comparados y correlación de Pearson.
 */
export const CONTRASTE_CONAGUA = { meses: 88, r: 0.981 } as const

export interface PuntoEmbalse {
  /** Mes en formato AAAA-MM */
  fecha: string
  superficie_ha: number
}

// ---------- Validación ----------

const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/

/** Devuelve la serie ordenada por mes, o null si el archivo no cumple el contrato (solo fecha y superficie_ha). */
export function normalizarEmbalse(crudo: unknown): PuntoEmbalse[] | null {
  if (!Array.isArray(crudo) || crudo.length < 2) return null
  const vistos = new Set<string>()
  const salida: PuntoEmbalse[] = []
  for (const x of crudo) {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return null
    if (Object.keys(x).some((clave) => clave !== 'fecha' && clave !== 'superficie_ha')) return null
    const { fecha, superficie_ha } = x as Record<string, unknown>
    if (typeof fecha !== 'string' || !FORMATO_MES.test(fecha) || vistos.has(fecha)) return null
    if (typeof superficie_ha !== 'number' || !Number.isFinite(superficie_ha) || superficie_ha < 0) return null
    vistos.add(fecha)
    salida.push({ fecha, superficie_ha })
  }
  return salida.sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// ---------- Fechas y textos ----------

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

// ---------- Gráfica ----------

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

let descarga: Promise<PuntoEmbalse[] | null> | null = null

async function descargar(): Promise<PuntoEmbalse[] | null> {
  const control = new AbortController()
  const limite = setTimeout(() => control.abort(), 12000)
  try {
    const r = await fetch(rutaDatos(ARCHIVO_EMBALSE), { signal: control.signal })
    if (!r.ok) return null
    if ((r.headers.get('content-type') ?? '').includes('text/html')) return null // el servidor devolvió la página en lugar del archivo
    return normalizarEmbalse(await r.json())
  } catch {
    return null
  } finally {
    clearTimeout(limite)
  }
}

/** Serie mensual del embalse; null mientras carga, si el archivo falta o si no cumple el contrato. */
export function useEmbalse(): PuntoEmbalse[] | null {
  const [valor, setValor] = useState<PuntoEmbalse[] | null>(null)
  useEffect(() => {
    let activo = true
    // Una sola descarga aunque la tarjeta se monte varias veces; si falla, la siguiente vez se intenta de nuevo.
    descarga ??= descargar().then((serie) => {
      if (serie === null) descarga = null
      return serie
    })
    void descarga.then((serie) => { if (activo) setValor(serie) })
    return () => { activo = false }
  }, [])
  return valor
}

// ---------- Nota metodológica ----------

declare const __NOTA_ESPEJOS__: boolean | undefined

/**
 * true si la nota ya estaba en public/data cuando se compiló el sitio (lo revisa vite.config.ts).
 * No se consulta desde el navegador: si la nota no existiera, esa consulta respondería 404
 * y la revisión automática de la publicación (scripts/qa_pages.py) no admite errores HTTP.
 */
export const notaDisponible: boolean = typeof __NOTA_ESPEJOS__ !== 'undefined' && __NOTA_ESPEJOS__ === true

export const rutaNota = () => rutaDatos(ARCHIVO_NOTA)

/** El archivo cuenta como nota solo si trae texto y no es una página HTML puesta en su lugar. */
export function esNotaValida(texto: string): boolean {
  return /^(?!<!doctype|<html)\S/i.test(texto.trimStart())
}
