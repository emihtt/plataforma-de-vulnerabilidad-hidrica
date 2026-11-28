// Vistas de los espejos de agua detectados por unidad hidrográfica. Resultado exploratorio:
// solo datos agregados por unidad, nunca cuerpos de agua individuales, y siempre con sus cautelas.
import { Dato, Pie, Supuesto, Tarjeta } from './ui'
import { ANIO_RECIENTE, CLASES_SUPERFICIE, COLOR_SIN_DATO, conSigno, conteoEspejos, hectareas, notaDisponible, rutaNota, useEspejos, type EspejosUnidad } from '../lib/espejos'
import { dec, num, plural } from '../lib/formato'
import type { Territorio } from '../lib/territorios'

const ROTULO = 'exploratorio'

/** Enlace a la nota metodológica si ya se publicó; si no, se avisa que está en preparación. */
export function NotaEspejos() {
  if (!notaDisponible) return <>Nota metodológica en preparación.</>
  return <>Método y límites: <a className="font-bold text-verde-texto underline" href={rutaNota()} target="_blank" rel="noreferrer">Nota metodológica 0.1</a>.</>
}

/** Cautelas que acompañan toda vista de espejos. */
export function CautelasEspejos() {
  return <>
    Resultado exploratorio, sin validación publicada todavía. Dato agregado por unidad: no identifica predios ni cuerpos de agua individuales.{' '}
    {ANIO_RECIENTE} fue un año muy lluvioso: una diferencia entre fechas no prueba por sí sola que haya una obra.{' '}
    Las unidades son modeladas (HydroBASINS), no delimitaciones oficiales.{' '}
    Un cuerpo de agua grande que cruza varias unidades se cuenta completo en una sola; por eso la diferencia de una unidad puede reflejar esa asignación y no un cambio en el terreno.{' '}
    <NotaEspejos />
  </>
}

function diferencia(f: EspejosUnidad) {
  return `${conSigno(f.dif_n, num)} ${plural(Math.abs(f.dif_n), 'espejo', 'espejos')} · ${conSigno(f.dif_ha)} ha`
}

/** Tarjeta para la ficha de una cuenca o microcuenca. No aparece si no hay dato para la unidad. */
export function TarjetaEspejos({ idUnidad }: { idUnidad: string }) {
  const fila = useEspejos()?.find((e) => e.id_unidad === idUnidad)
  if (!fila) return null
  return <Tarjeta titulo={<>Espejos de agua detectados <Supuesto>{ROTULO}</Supuesto></>}>
    <p className="m-0 mb-2 text-[15px] text-gris">Agua detectada en imágenes de satélite, sumada para toda la unidad en dos fechas: número de espejos y hectáreas (ha) de superficie detectada.</p>
    <Dato rotulo={`${fila.anio_base} (año base)`}>{conteoEspejos(fila.n_espejos_base)} · {hectareas(fila.ha_base)}</Dato>
    <Dato rotulo={String(ANIO_RECIENTE)}>{conteoEspejos(fila.n_espejos_2026)} · {hectareas(fila.ha_2026)}</Dato>
    <Dato rotulo="Diferencia observada entre fechas">{diferencia(fila)}</Dato>
    <Pie><CautelasEspejos /></Pie>
  </Tarjeta>
}

/** Renglón para la unidad seleccionada en el mapa. */
export function LineaEspejos({ fila }: { fila: EspejosUnidad }) {
  return <p>Espejos de agua detectados en {ANIO_RECIENTE} ({ROTULO}): {conteoEspejos(fila.n_espejos_2026)} · {hectareas(fila.ha_2026)} de superficie detectada.</p>
}

/** Sección del panel lateral del mapa de unidades: opción de color y tabla por unidad. */
export function PanelEspejos({ unidades, filas, colorear, alColorear, conMapa }: {
  unidades: Territorio[]
  filas: Map<string, EspejosUnidad>
  colorear: boolean
  alColorear: (activo: boolean) => void
  conMapa: boolean
}) {
  const presentes = unidades.flatMap((u) => filas.get(u.id) ?? [])
  if (!presentes.length) return null
  const anios = [...new Set(presentes.map((f) => f.anio_base))]
  const celda = 'border-b border-borde px-1 py-1.5 text-left align-top'
  return <section className="mt-4 border-t border-borde pt-3 text-[13px]" aria-labelledby="titulo-espejos">
    <h2 id="titulo-espejos" className="m-0 text-[15px] leading-tight font-extrabold">Espejos de agua detectados <Supuesto>{ROTULO}</Supuesto></h2>
    <p className="m-0 mt-1.5 text-[#52685f]">Agua detectada en imágenes de satélite, sumada por unidad. No se muestran cuerpos de agua individuales.</p>
    {conMapa && <label className="mt-2 flex items-start gap-2 font-bold">
      <input type="checkbox" className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#00766a]" checked={colorear} onChange={(e) => alColorear(e.target.checked)} />
      <span>Colorear el mapa por superficie detectada en {ANIO_RECIENTE}</span>
    </label>}
    <details className="mt-2">
      <summary className="cursor-pointer py-1 font-extrabold text-[#006b60]">Ver datos por unidad</summary>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11.5px]">
          <caption className="py-1.5 text-left text-[#52685f]">Espejos de agua detectados por unidad ({ROTULO}). En cada celda: número de espejos y hectáreas (ha) de superficie detectada.</caption>
          <thead>
            <tr>
              <th scope="col" className={celda}>Unidad</th>
              <th scope="col" className={celda}>{anios.length === 1 ? anios[0] : 'Año base'}</th>
              <th scope="col" className={celda}>{ANIO_RECIENTE}</th>
              <th scope="col" className={celda}>Diferencia observada</th>
            </tr>
          </thead>
          <tbody>
            {unidades.map((u) => {
              const f = filas.get(u.id)
              return <tr key={u.id}>
                <th scope="row" className={`${celda} font-bold`}>{u.nombre}</th>
                {f ? <>
                  <td className={`cifra ${celda}`}>{anios.length > 1 && <span className="block text-[#52685f]">{f.anio_base}</span>}<span className="block font-bold">{num(f.n_espejos_base)}</span><span className="block whitespace-nowrap">{hectareas(f.ha_base)}</span></td>
                  <td className={`cifra ${celda}`}><span className="block font-bold">{num(f.n_espejos_2026)}</span><span className="block whitespace-nowrap">{hectareas(f.ha_2026)}</span></td>
                  <td className={`cifra ${celda}`}><span className="block font-bold">{conSigno(f.dif_n, num)}</span><span className="block whitespace-nowrap">{conSigno(f.dif_ha, dec)} ha</span></td>
                </> : <td colSpan={3} className={celda}>Sin dato</td>}
              </tr>
            })}
          </tbody>
        </table>
      </div>
    </details>
    <p className="m-0 mt-2 text-[12px] leading-snug text-[#52685f]"><CautelasEspejos /></p>
  </section>
}

/** Leyenda del mapa cuando las unidades se colorean por superficie detectada. */
export function LeyendaEspejos({ haySinDato }: { haySinDato: boolean }) {
  return <div className="mb-2 border-b border-borde pb-2">
    <strong className="block">Superficie detectada en {ANIO_RECIENTE}, por unidad <Supuesto>{ROTULO}</Supuesto></strong>
    <div className="mt-1.5 flex">
      {CLASES_SUPERFICIE.map((c) => <div key={c.rotulo} className="flex-1 text-center">
        <div className="h-3 border border-tinta/40" style={{ background: c.color }} />
        <div className="mt-0.5 px-0.5 leading-tight">{c.rotulo}</div>
      </div>)}
    </div>
    {haySinDato && <div className="mt-1.5 flex items-center gap-1"><span className="inline-block h-3 w-3 border border-tinta/40" style={{ background: COLOR_SIN_DATO }} /> Sin dato</div>}
    <div className="mt-1.5">El color es de la unidad completa (suma de sus espejos de agua detectados), no de cada cuerpo de agua. Un cuerpo grande que cruza varias unidades se cuenta completo en una sola.<span className="max-[700px]:hidden"> Las manchas azules son cuerpos de agua de OpenStreetMap, como contexto.</span></div>
  </div>
}
