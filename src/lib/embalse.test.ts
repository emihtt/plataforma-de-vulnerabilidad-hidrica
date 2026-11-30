import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ARCHIVO_EMBALSE, ARCHIVO_NOTA, CONTRASTE_CONAGUA,
  ejeHectareas, esNotaValida, hectareas, indiceMes, mesLargo, normalizarEmbalse, notaDisponible, serieEmbalse,
} from './embalse'

const leer = (ruta: string) => readFileSync(ruta, 'utf-8')
const crudoEmbalse = JSON.parse(leer(`public/data/${ARCHIVO_EMBALSE}`)) as Record<string, unknown>[]
const RUTA_NOTA = `public/data/${ARCHIVO_NOTA}`

describe('superficie mensual del embalse', () => {
  it('el archivo real cumple el contrato y se conserva tal cual', () => {
    const serie = normalizarEmbalse(crudoEmbalse)
    expect(serie).not.toBeNull()
    expect(serie).toEqual(crudoEmbalse)
  })

  it('las fechas son AAAA-MM, consecutivas y sin repetir', () => {
    const fechas = normalizarEmbalse(crudoEmbalse)!.map((p) => p.fecha)
    for (const f of fechas) expect(f).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
    expect(new Set(fechas).size).toBe(fechas.length)
    for (let i = 1; i < fechas.length; i++) expect(indiceMes(fechas[i]) - indiceMes(fechas[i - 1])).toBe(1)
    expect(serieEmbalse(normalizarEmbalse(crudoEmbalse)!).every((p) => p.ha !== null)).toBe(true)
  })

  it('solo trae fecha y superficie: ni geometrías ni otros campos', () => {
    for (const p of crudoEmbalse) {
      expect(Object.keys(p).sort()).toEqual(['fecha', 'superficie_ha'])
      expect(typeof p.fecha === 'string' && typeof p.superficie_ha === 'number').toBe(true)
    }
  })

  it('un archivo mal formado devuelve null', () => {
    const a = { fecha: '2019-01', superficie_ha: 1800 }, b = { fecha: '2019-02', superficie_ha: 1790 }
    expect(normalizarEmbalse(undefined)).toBeNull()
    expect(normalizarEmbalse({ serie: [a, b] })).toBeNull()
    expect(normalizarEmbalse([a])).toBeNull()
    expect(normalizarEmbalse([a, 'febrero'])).toBeNull()
    expect(normalizarEmbalse([a, a])).toBeNull() // mes repetido
    expect(normalizarEmbalse([a, { ...b, fecha: '2019-13' }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, fecha: '2019-02-15' }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, superficie_ha: null }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, superficie_ha: -3 }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, geometry: { type: 'Polygon', coordinates: [] } }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, wkt: 'POLYGON EMPTY' }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, comentario: 'revisar' }])).toBeNull()
  })

  it('ordena por mes y deja un hueco donde falta un mes', () => {
    const serie = normalizarEmbalse([{ fecha: '2020-04', superficie_ha: 3 }, { fecha: '2020-01', superficie_ha: 1 }, { fecha: '2020-02', superficie_ha: 2 }])!
    expect(serie.map((p) => p.fecha)).toEqual(['2020-01', '2020-02', '2020-04'])
    expect(serieEmbalse(serie)).toEqual([
      { t: Date.UTC(2020, 0, 1), ha: 1 }, { t: Date.UTC(2020, 1, 1), ha: 2 }, { t: Date.UTC(2020, 2, 1), ha: null }, { t: Date.UTC(2020, 3, 1), ha: 3 },
    ])
  })

  it('el eje vertical encierra la serie real con números redondos y sin partir de cero', () => {
    const valores = normalizarEmbalse(crudoEmbalse)!.map((p) => p.superficie_ha)
    const eje = ejeHectareas(valores)
    expect(eje.min).toBeLessThanOrEqual(Math.min(...valores))
    expect(eje.max).toBeGreaterThanOrEqual(Math.max(...valores))
    expect(eje.min).toBeGreaterThan(0)
    expect(eje.marcas[0]).toBe(eje.min)
    expect(eje.marcas[eje.marcas.length - 1]).toBe(eje.max)
    expect(eje.marcas.length).toBeLessThanOrEqual(6)
    expect(ejeHectareas([7, 7])).toEqual({ min: 7, max: 8, marcas: [7, 8] })
  })

  it('escribe meses y hectáreas', () => {
    expect(mesLargo('2026-10')).toBe('octubre de 2026')
    expect(mesLargo('2019-01')).toBe('enero de 2019')
    expect(hectareas(1828.198)).toBe('1,828.2 ha')
  })
})

describe('nota metodológica y contraste con Conagua', () => {
  it('la nota solo se enlaza si el archivo ya existe y trae texto', () => {
    expect(notaDisponible).toBe(existsSync(RUTA_NOTA) && esNotaValida(leer(RUTA_NOTA)))
    expect(leer('vite.config.ts')).toContain(`./public/data/${ARCHIVO_NOTA}`) // la revisión al compilar mira el mismo archivo
    expect(esNotaValida('# Nota metodológica 0.1\n')).toBe(true)
    expect(esNotaValida('')).toBe(false)
    expect(esNotaValida('<!doctype html><html lang="es-MX">')).toBe(false)
  })

  it.runIf(existsSync(RUTA_NOTA))('las cifras del contraste son las que dice la nota', () => {
    const nota = leer(RUTA_NOTA)
    expect(nota).toContain(`En ${CONTRASTE_CONAGUA.meses} meses`)
    expect(nota).toContain(`r = ${CONTRASTE_CONAGUA.r}`)
    expect(nota).toContain('almacenamiento promedio mensual de Conagua')
  })

  it('la tarjeta afirma el contraste solo junto a la nota que lo respalda', () => {
    const tarjeta = leer('src/componentes/EmbalseSatelite.tsx')
    expect(tarjeta.indexOf('if (!notaDisponible) return')).toBeGreaterThan(-1)
    expect(tarjeta.indexOf('if (!notaDisponible) return')).toBeLessThan(tarjeta.indexOf('CONTRASTE_CONAGUA.r'))
  })
})

// Red de seguridad de redacción: el dato es exploratorio y el tema es sensible.
describe('redacción de la tarjeta del embalse', () => {
  const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const textos = [
    ...['src/lib/embalse.ts', 'src/componentes/EmbalseSatelite.tsx'].map((ruta) => ({ ruta, texto: sinAcentos(leer(ruta)) })),
    // Archivos que ya existían: solo se revisan los renglones de esta función.
    ...['src/pantallas/AguaAhora.tsx', 'vite.config.ts'].map((ruta) => ({ ruta, texto: sinAcentos(leer(ruta).split(/\r?\n/).filter((renglon) => /espejo|embalsesatelite/i.test(renglon)).join('\n')) })),
  ]
  const PROHIBIDAS = [
    /ilegal/, /\blegal/, /ilicit/, /irregular/, /privad[oa]/, /clandestin/, /presas? nuevas?/, /cuerpos? nuevos?/, /aparecieron/, /aparecio\b/,
    /artesanal/, /huachicol/, /sin permiso/, /autorizad/, /validad[oa]s?\b/, /confirmad[oa]s?\b/, /en tiempo real/,
  ]

  it('los renglones de la función existen en los archivos anfitriones', () => {
    for (const { ruta, texto } of textos) expect(texto.length, ruta).toBeGreaterThan(0)
  })

  it('no usa palabras prohibidas ni presenta el dato como validado', () => {
    for (const { ruta, texto } of textos) for (const patron of PROHIBIDAS) expect(texto.match(patron)?.[0], `${ruta} · ${patron}`).toBeUndefined()
  })

  it('lleva el rótulo y sus cautelas', () => {
    const tarjeta = sinAcentos(leer('src/componentes/EmbalseSatelite.tsx'))
    for (const frase of [
      'exploratorio', 'no es el almacenamiento que reporta conagua', 'no cuanta agua hay', 'no empieza en cero', 'sin verificacion en campo',
      'nota metodologica 0.1', 'nota metodologica en preparacion.', 'que no se publica en este prototipo',
    ]) expect(tarjeta, frase).toContain(frase)
  })

  it('no trae nada de la capa de espejos por unidad', () => {
    expect(existsSync('public/data/espejos_por_unidad.json')).toBe(false)
    expect(existsSync('src/componentes/Espejos.tsx')).toBe(false)
  })
})
