import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ANIO_RECIENTE, ARCHIVO_EMBALSE, ARCHIVO_ESPEJOS, ARCHIVO_NOTA, CLASES_SUPERFICIE, TOLERANCIA_HA,
  claseSuperficie, coloresPorUnidad, conSigno, conteoEspejos, ejeHectareas, esNotaValida, hectareas, indiceMes, mesLargo,
  normalizarEmbalse, normalizarEspejos, notaDisponible, serieEmbalse, type EspejosUnidad,
} from './espejos'

const leer = (ruta: string) => readFileSync(ruta, 'utf-8')
const crudoEspejos = JSON.parse(leer(`public/data/${ARCHIVO_ESPEJOS}`)) as Record<string, unknown>[]
const crudoEmbalse = JSON.parse(leer(`public/data/${ARCHIVO_EMBALSE}`)) as Record<string, unknown>[]
const hidricas = JSON.parse(leer('public/data/unidades_hidricas.json')) as { features: { properties: { id: string; escala: string } }[] }

const fila: EspejosUnidad = { id_unidad: 'hb12-1', anio_base: 2019, n_espejos_base: 4, ha_base: 1.06, n_espejos_2026: 7, ha_2026: 13.272, dif_n: 3, dif_ha: 12.212 }
const GEOMETRIA = /^(geom.*|the_geom|coordinates|coordenadas|wkt|wkb|bbox|centroid.*|lat.*|lon.*|lng|x|y|pol[ií]gono|polygon|features?)$/i

describe('espejos de agua por unidad', () => {
  it('el archivo real cumple el contrato y se conserva tal cual', () => {
    const filas = normalizarEspejos(crudoEspejos)
    expect(filas).not.toBeNull()
    expect(filas).toEqual(crudoEspejos)
  })

  it('cada id_unidad existe en unidades_hidricas.json, no se repite y no falta ninguna unidad', () => {
    const ids = normalizarEspejos(crudoEspejos)!.map((f) => f.id_unidad)
    const unidades = hidricas.features.filter((f) => f.properties.escala === 'cuenca' || f.properties.escala === 'microcuenca').map((f) => f.properties.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual([...unidades].sort())
  })

  it('dif_n y dif_ha son coherentes con las columnas de cada fecha', () => {
    for (const f of normalizarEspejos(crudoEspejos)!) {
      expect(f.dif_n).toBe(f.n_espejos_2026 - f.n_espejos_base)
      expect(Math.abs(f.dif_ha - (f.ha_2026 - f.ha_base))).toBeLessThanOrEqual(TOLERANCIA_HA)
      expect(f.anio_base).toBeLessThan(ANIO_RECIENTE)
    }
  })

  it('no trae geometrías ni valores anidados', () => {
    for (const f of crudoEspejos) {
      expect(Object.keys(f).filter((k) => GEOMETRIA.test(k))).toEqual([])
      expect(Object.values(f).every((v) => typeof v === 'string' || typeof v === 'number')).toBe(true)
    }
  })

  it('un archivo mal formado devuelve null', () => {
    expect(normalizarEspejos(null)).toBeNull()
    expect(normalizarEspejos({ filas: [fila] })).toBeNull()
    expect(normalizarEspejos([])).toBeNull()
    expect(normalizarEspejos(['hb12-1'])).toBeNull()
    expect(normalizarEspejos([fila, fila])).toBeNull() // id repetido
    expect(normalizarEspejos([{ ...fila, id_unidad: '' }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, ha_2026: '13.272' }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, ha_base: -1, dif_ha: 14.272 }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, n_espejos_2026: 7.5, dif_n: 3.5 }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, dif_n: 2 }])).toBeNull() // no coincide con las columnas
    expect(normalizarEspejos([{ ...fila, dif_ha: 99 }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, anio_base: ANIO_RECIENTE }])).toBeNull()
    const { n_espejos_base: _omitido, ...incompleta } = fila
    expect(normalizarEspejos([incompleta])).toBeNull()
  })

  it('rechaza filas con campos de geometría', () => {
    expect(normalizarEspejos([{ ...fila, geometry: { type: 'Point', coordinates: [-100.1, 19.2] } }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, geometria: 'POLYGON((0 0, 1 1, 1 0, 0 0))' }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, lat: 19.2, lon: -100.1 }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, Coordenadas: '19.2,-100.1' }])).toBeNull()
    expect(normalizarEspejos([{ ...fila, espejos: [{ ha: 1 }] }])).toBeNull() // lista de cuerpos individuales
    expect(normalizarEspejos({ type: 'FeatureCollection', features: [] })).toBeNull()
  })

  it('descarta campos que no están en el contrato', () => {
    expect(normalizarEspejos([{ ...fila, comentario: 'revisar' }])).toEqual([fila])
  })

  it('el color del mapa depende solo de la superficie detectada en el año reciente', () => {
    expect([0, 4.99, 5, 49.9, 50, 499, 500, 9000].map(claseSuperficie)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
    const filas = normalizarEspejos(crudoEspejos)!
    const colores = coloresPorUnidad(filas)
    expect(colores.size).toBe(filas.length)
    for (const f of filas) expect(colores.get(f.id_unidad)).toBe(CLASES_SUPERFICIE[claseSuperficie(f.ha_2026)].color)
    const otraBase = filas.map((f) => ({ ...f, n_espejos_base: 0, ha_base: 0, dif_n: f.n_espejos_2026, dif_ha: f.ha_2026 }))
    expect(coloresPorUnidad(otraBase)).toEqual(colores)
  })
})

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

  it('no trae geometrías ni valores anidados', () => {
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
    expect(normalizarEmbalse([a, a])).toBeNull() // mes repetido
    expect(normalizarEmbalse([a, { ...b, fecha: '2019-13' }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, fecha: '2019-02-15' }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, superficie_ha: null }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, superficie_ha: -3 }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, geometry: { type: 'Polygon', coordinates: [] } }])).toBeNull()
    expect(normalizarEmbalse([a, { ...b, wkt: 'POLYGON EMPTY' }])).toBeNull()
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
})

describe('textos y formato', () => {
  it('escribe meses, conteos, hectáreas y diferencias con signo', () => {
    expect(mesLargo('2026-10')).toBe('octubre de 2026')
    expect(mesLargo('2019-01')).toBe('enero de 2019')
    expect(conteoEspejos(1)).toBe('1 espejo')
    expect(conteoEspejos(824)).toBe('824 espejos')
    expect(hectareas(8722.325)).toBe('8,722.3 ha')
    expect(conSigno(31, (x) => String(x))).toBe('+31')
    expect(conSigno(-221.084)).toBe('−221.1')
    expect(conSigno(0)).toBe('0')
    expect(conSigno(-0.04)).toBe('0')
  })

  it('la nota solo se enlaza si el archivo ya existe y trae texto', () => {
    const ruta = `public/data/${ARCHIVO_NOTA}`
    expect(notaDisponible).toBe(existsSync(ruta) && esNotaValida(leer(ruta)))
    expect(leer('vite.config.ts')).toContain(`./public/data/${ARCHIVO_NOTA}`) // la revisión al compilar mira el mismo archivo
    expect(esNotaValida('# Nota metodológica 0.1\n')).toBe(true)
    expect(esNotaValida('')).toBe(false)
    expect(esNotaValida('<!doctype html><html lang="es-MX">')).toBe(false)
  })
})

// Red de seguridad de redacción: el tema es sensible y todavía no hay nota metodológica ni validación.
describe('redacción de las vistas de espejos y embalse', () => {
  const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const PROPIOS = ['src/lib/espejos.ts', 'src/componentes/Espejos.tsx', 'src/componentes/EmbalseSatelite.tsx']
  // Archivos que ya existían: solo se revisan los renglones de esta función.
  const ANFITRIONES = ['src/pantallas/Explorador.tsx', 'src/pantallas/TerritorioVista.tsx', 'src/pantallas/AguaAhora.tsx', 'vite.config.ts']
  const textos = [
    ...PROPIOS.map((ruta) => ({ ruta, texto: sinAcentos(leer(ruta)) })),
    ...ANFITRIONES.map((ruta) => ({ ruta, texto: sinAcentos(leer(ruta).split(/\r?\n/).filter((renglon) => /espejo|embalse/i.test(renglon)).join('\n')) })),
  ]
  const PROHIBIDAS = [
    /ilegal/, /\blegal/, /ilicit/, /irregular/, /privad[oa]/, /clandestin/, /presas? nuevas?/, /cuerpos? nuevos?/, /aparecieron/, /aparecio\b/,
    /artesanal/, /huachicol/, /sin permiso/, /autorizad/, /validad[oa]s?\b/, /confirmad[oa]s?\b/, /en tiempo real/,
  ]
  // Detalles de método que solo podrán decirse cuando exista la nota metodológica.
  const SIN_NOTA = [/sentinel/, /landsat/, /ndwi/, /umbral/, /exactitud/, /precision/, /febrero a abril/, /0\.2 ha/]

  it('los renglones de la función existen en los archivos anfitriones', () => {
    for (const { ruta, texto } of textos) expect(texto.length, ruta).toBeGreaterThan(0)
  })

  it('no usa palabras prohibidas ni califica legalidad o intención', () => {
    for (const { ruta, texto } of textos) for (const patron of PROHIBIDAS) expect(texto.match(patron)?.[0], `${ruta} · ${patron}`).toBeUndefined()
  })

  it('no afirma sensor, meses, umbrales ni exactitud antes de la nota', () => {
    for (const { ruta, texto } of textos) for (const patron of SIN_NOTA) expect(texto.match(patron)?.[0], `${ruta} · ${patron}`).toBeUndefined()
  })

  it('las vistas llevan el rótulo y las cinco cautelas', () => {
    const vistas = sinAcentos(leer('src/componentes/Espejos.tsx'))
    for (const frase of [
      'exploratorio', 'fue un ano muy lluvioso', 'no prueba por si sola que haya una obra', 'modeladas (hydrobasins), no delimitaciones oficiales',
      'no identifica predios ni cuerpos de agua individuales', 'sin validacion publicada todavia', 'se cuenta completo en una sola',
      'nota metodologica en preparacion.', 'nota metodologica 0.1',
    ]) expect(vistas, frase).toContain(frase)
    const embalse = sinAcentos(leer('src/componentes/EmbalseSatelite.tsx'))
    for (const frase of ['exploratorio', 'no es el almacenamiento que reporta conagua', 'aun no se ha contrastado', 'sin validar', 'no empieza en cero']) expect(embalse, frase).toContain(frase)
  })

  it('las vistas no ordenan las unidades por diferencia ni usan rojo o verde para ella', () => {
    const vistas = leer('src/componentes/Espejos.tsx')
    expect(vistas).not.toMatch(/\.sort\(|toSorted\(/)
    expect(vistas).not.toMatch(/text-(red|green|rose|emerald)|#8f1d1d|#00665b/i)
  })
})
