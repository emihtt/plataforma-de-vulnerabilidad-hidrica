import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Localidad, Resumen } from './datos'
import {
  UMBRAL_REDUNDANCIA,
  correspondeAPesosBase,
  descripcionLegible,
  filasPrincipales,
  fraseContraste,
  fraseMetodo,
  frasePrincipal,
  intervaloLugares,
  leerSensibilidad,
  nombreComponente,
  paresRedundantes,
  pctFino,
  rhoTexto,
} from './sensibilidad'

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf-8'))
const crudo = leer('public/data/sensibilidad_indice.json')
const resumen = leer('public/data/resumen.json') as Resumen
const localidades: Localidad[] = leer('public/data/localidades.geojson').features.map((f: { properties: Localidad }) => f.properties)

/** Ejemplo mínimo válido: 3 primeras de 5 localidades, 2 se mantienen. */
function ejemplo(pcts = [0.95, 0.8, 0.4, 0.5, 0]) {
  return {
    parametros: { pesos_base: { sin_agua_entubada: 0.6, marginacion: 0.4 }, top: 3, umbral_estable: 0.8, simulaciones: 200 },
    resumen: { n_primeras_10_estables: pcts.slice(0, 3).filter((p) => p >= 0.8).length },
    localidades: pcts.map((p, i) => ({ cve_loc: `c${i + 1}`, nombre: `Localidad ${i + 1}`, rango_base: i + 1, pct_simulaciones_en_primeras_10: p, rango_p5: i + 1, rango_p95: i + 2 })),
  }
}

describe('sensibilidad: archivo publicado', () => {
  const s = leerSensibilidad(crudo)

  it('pasa la validación', () => {
    expect(s).not.toBeNull()
    expect(s!.localidades).toHaveLength(crudo.parametros.n_localidades)
    expect(s!.escenarios.length).toBe(Object.keys(crudo.escenarios).length)
  })

  it('tiene exactamente `top` localidades entre las primeras `top`', () => {
    const top = crudo.parametros.top
    expect(crudo.localidades.filter((l: { rango_base: number }) => l.rango_base <= top)).toHaveLength(top)
    expect(filasPrincipales(s!).map((f) => f.rango_base)).toEqual(Array.from({ length: top }, (_, i) => i + 1))
  })

  it('el resumen coincide con contar las que alcanzan el umbral', () => {
    const { top, umbral_estable } = crudo.parametros
    const contadas = crudo.localidades.filter((l: { rango_base: number; pct_simulaciones_en_primeras_10: number }) => l.rango_base <= top && l.pct_simulaciones_en_primeras_10 >= umbral_estable).length
    expect(crudo.resumen.n_primeras_10_estables).toBe(contadas)
    expect(filasPrincipales(s!).filter((f) => f.seMantiene)).toHaveLength(contadas)
    expect(crudo.escenarios.dirichlet_repo.n_primeras_10_estables).toBe(contadas)
  })

  it('los porcentajes están entre 0 y 1', () => {
    for (const l of crudo.localidades) {
      for (const k of ['pct_simulaciones_en_primeras_10', 'pct_rejilla_gruesa_en_primeras_10', 'pct_rejilla_fina_en_primeras_10']) {
        expect(l[k]).toBeGreaterThanOrEqual(0)
        expect(l[k]).toBeLessThanOrEqual(1)
      }
    }
    expect(crudo.parametros.umbral_estable).toBeGreaterThan(0)
    expect(crudo.parametros.umbral_estable).toBeLessThanOrEqual(1)
  })

  it('describe las mismas localidades, lugares y pesos de arranque que la app', () => {
    const porClave = new Map(localidades.map((l) => [l.cvegeo, l]))
    for (const l of s!.localidades) {
      expect(porClave.get(l.cve_loc)?.iphc_lugar).toBe(l.rango_base)
      expect(porClave.get(l.cve_loc)?.nombre).toBe(l.nombre)
    }
    expect(s!.localidades).toHaveLength(resumen.censo.localidades_con_datos)
    expect(correspondeAPesosBase(s!, resumen.parametros.indice_prioridad.pesos)).toBe(true)
    expect(correspondeAPesosBase(s!, { ...resumen.parametros.indice_prioridad.pesos, marginacion: 0.25 })).toBe(false)
  })

  it('las frases salen de los datos, no de números escritos a mano', () => {
    const { top, umbral_estable, simulaciones } = crudo.parametros
    const frase = frasePrincipal(s!)
    expect(frase).toContain(`${crudo.resumen.n_primeras_10_estables} de las ${top} localidades`)
    expect(frase).toContain(`al menos ${pctFino(umbral_estable)} de ${simulaciones.toLocaleString('es-MX')} simulaciones`)
    expect(fraseMetodo(s!)).toContain(`${simulaciones.toLocaleString('es-MX')} veces`)
    expect(fraseContraste(s!)).toContain(pctFino(crudo.resumen.pct_minimo_entre_primeras_10_base))
    expect(fraseContraste(s!)).toContain(pctFino(crudo.resumen.pct_maximo_fuera_de_primeras_10_base))
  })

  it('los pares redundantes superan el umbral y tienen nombre legible', () => {
    const pares = paresRedundantes(s!)
    expect(pares.length).toBe(crudo.redundancia.pares.filter((p: { rho: number }) => Math.abs(p.rho) >= UMBRAL_REDUNDANCIA).length)
    for (const p of pares) {
      expect(Math.abs(p.rho)).toBeGreaterThanOrEqual(UMBRAL_REDUNDANCIA)
      expect(nombreComponente(p.a)).not.toBe(p.a)
      expect(nombreComponente(p.b)).not.toBe(p.b)
    }
    for (const e of s!.escenarios) expect(descripcionLegible(e.descripcion)).not.toMatch(/[a-z]_[a-z]/)
  })
})

describe('sensibilidad: validación', () => {
  it('acepta el ejemplo mínimo y ordena por lugar', () => {
    const e = ejemplo()
    e.localidades.reverse()
    const s = leerSensibilidad(e)
    expect(s).not.toBeNull()
    expect(s!.localidades.map((l) => l.rango_base)).toEqual([1, 2, 3, 4, 5])
    expect(s!.escenarios).toEqual([])
    expect(s!.pares).toEqual([])
  })

  it('un JSON incompleto o incoherente devuelve null', () => {
    expect(leerSensibilidad(null)).toBeNull()
    expect(leerSensibilidad('<!doctype html>')).toBeNull()
    expect(leerSensibilidad({})).toBeNull()
    for (const falta of ['parametros', 'resumen', 'localidades'] as const) {
      const e: Record<string, unknown> = ejemplo()
      delete e[falta]
      expect(leerSensibilidad(e)).toBeNull()
    }
    for (const falta of ['top', 'umbral_estable', 'simulaciones', 'pesos_base'] as const) {
      const e = ejemplo()
      delete (e.parametros as Record<string, unknown>)[falta]
      expect(leerSensibilidad(e)).toBeNull()
    }
    const sinUnaPrimera = ejemplo()
    sinUnaPrimera.localidades.splice(1, 1)
    expect(leerSensibilidad(sinUnaPrimera)).toBeNull()
    const lugarRepetido = ejemplo()
    lugarRepetido.localidades[4].rango_base = 2
    expect(leerSensibilidad(lugarRepetido)).toBeNull()
    const fueraDeRango = ejemplo()
    fueraDeRango.localidades[0].pct_simulaciones_en_primeras_10 = 1.2
    expect(leerSensibilidad(fueraDeRango)).toBeNull()
    const sinNombre = ejemplo()
    sinNombre.localidades[2].nombre = ''
    expect(leerSensibilidad(sinNombre)).toBeNull()
    const resumenDistinto = ejemplo()
    resumenDistinto.resumen.n_primeras_10_estables = 3
    expect(leerSensibilidad(resumenDistinto)).toBeNull()
  })

  it('descarta escenarios y pares mal formados sin invalidar el resto', () => {
    const e = {
      ...ejemplo(),
      escenarios: { bueno: { descripcion: 'Sin «sin_drenaje»', n_vectores: 1, n_primeras_10_estables: 2, correlacion_rangos_mediana: null }, malo: { descripcion: 'x' } },
      redundancia: { pares: [{ a: 'marginacion', b: 'sin_drenaje', rho: -0.7, n: 5 }, { a: 'marginacion', b: 'aislamiento', rho: 0.2, n: 5 }, { a: 'x' }] },
    }
    const s = leerSensibilidad(e)!
    expect(s.escenarios.map((x) => x.clave)).toEqual(['bueno'])
    expect(descripcionLegible(s.escenarios[0].descripcion)).toBe('Sin «Sin drenaje»')
    expect(rhoTexto(s.escenarios[0].correlacion_rangos_mediana)).toBe('sin dato')
    expect(s.pares).toHaveLength(2)
    expect(paresRedundantes(s).map((p) => `${nombreComponente(p.a)} y ${nombreComponente(p.b)}`)).toEqual(['Marginación y Sin drenaje'])
  })
})

describe('sensibilidad: redacción', () => {
  it('dice el resultado tal cual, en plural, singular y ninguno', () => {
    expect(frasePrincipal(leerSensibilidad(ejemplo())!)).toBe(
      '2 de las 3 localidades con mayor prioridad se mantienen entre las 3 primeras en al menos 80 % de 200 simulaciones con pesos distintos.',
    )
    expect(frasePrincipal(leerSensibilidad(ejemplo([0.95, 0.3, 0.4, 0.5, 0]))!)).toBe(
      '1 de las 3 localidades con mayor prioridad se mantiene entre las 3 primeras en al menos 80 % de 200 simulaciones con pesos distintos.',
    )
    expect(frasePrincipal(leerSensibilidad(ejemplo([0.5, 0.3, 0.4, 0.5, 0]))!)).toBe(
      'Ninguna de las 3 localidades con mayor prioridad se mantiene entre las 3 primeras en al menos 80 % de 200 simulaciones con pesos distintos.',
    )
  })

  it('acompaña el número con lo que queda fuera', () => {
    expect(fraseContraste(leerSensibilidad(ejemplo())!)).toBe(
      'La otra depende más de los pesos: queda entre las 3 primeras en 40 % de las simulaciones. Fuera de ese grupo, la que más veces entra es Localidad 4 (lugar 4 con los pesos de arranque): 50 %.',
    )
    expect(fraseContraste(leerSensibilidad(ejemplo([0.95, 0.3, 0.4, 0.5, 0]))!)).toBe(
      'Las otras 2 dependen más de los pesos: la que menos se mantiene queda entre las 3 primeras en 30 % de las simulaciones. Fuera de ese grupo, la que más veces entra es Localidad 4 (lugar 4 con los pesos de arranque): 50 %.',
    )
    expect(fraseContraste(leerSensibilidad(ejemplo([1, 1, 1, 0, 0]))!)).toBe('')
  })

  it('no redondea 99.9 % a 100 % ni 0.999 a 1.00', () => {
    expect(pctFino(0.999)).toBe('99.9 %')
    expect(pctFino(0.8)).toBe('80 %')
    expect(rhoTexto(0.999)).toBe('0.999')
    expect(intervaloLugares({ cve_loc: 'c', nombre: 'n', rango_base: 1, pct_simulaciones_en_primeras_10: 1, rango_p5: 1, rango_p95: 4 })).toBe('lugares 1 a 4')
    expect(intervaloLugares({ cve_loc: 'c', nombre: 'n', rango_base: 1, pct_simulaciones_en_primeras_10: 1, rango_p5: 2, rango_p95: 2 })).toBe('lugar 2')
  })

  it('el panel no usa las palabras que el proyecto prohíbe', () => {
    const fuentes = ['src/lib/sensibilidad.ts', 'src/componentes/PanelSensibilidad.tsx'].map((r) => readFileSync(r, 'utf-8')).join('\n')
    expect(fuentes).not.toMatch(/robust|confiable|validad[oa]|seguridad hídrica|código abierto|ilegal|sin servidor/i)
  })
})
