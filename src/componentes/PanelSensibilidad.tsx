import { useMemo } from 'react'
import { useEstado } from '../lib/contexto'
import { num } from '../lib/formato'
import {
  PERCENTILES_INTERVALO,
  UMBRAL_REDUNDANCIA,
  correspondeAPesosBase,
  descripcionLegible,
  filasPrincipales,
  fraseContraste,
  fraseMetodo,
  frasePrincipal,
  intervaloLugares,
  nombreComponente,
  paresRedundantes,
  pctFino,
  rhoTexto,
  useSensibilidad,
} from '../lib/sensibilidad'
import { Aviso, Pie, Supuesto, Tarjeta } from './ui'

/**
 * Cuántas de las primeras localidades se mantienen al variar los pesos.
 * Describe siempre el orden con los pesos de arranque; `pesosCambiados` avisa
 * que la lista en pantalla usa otra combinación.
 */
export default function PanelSensibilidad({ pesosCambiados }: { pesosCambiados: boolean }) {
  const { datos, pesosBase, abrirFicha } = useEstado()
  const s = useSensibilidad()
  const conFicha = useMemo(() => new Set(datos.localidades.map((l) => l.cvegeo)), [datos])
  if (!s || !correspondeAPesosBase(s, pesosBase)) return null

  const { top, umbral_estable } = s.parametros
  const filas = filasPrincipales(s)
  const contraste = fraseContraste(s)
  const pares = paresRedundantes(s)
  const variables = Object.values(s.parametros.pesos_base).filter((v) => v > 0).length
  const cobertura = PERCENTILES_INTERVALO[1] - PERCENTILES_INTERVALO[0]

  return (
    <Tarjeta
      titulo={
        <>
          ¿Cuánto cambia la lista si cambian los pesos? <Supuesto>exploratorio</Supuesto>
        </>
      }
    >
      {pesosCambiados && (
        <div className="mb-3">
          <Aviso>
            Este panel describe el orden con los pesos de arranque y sus {num(variables)} variables, no la lista de arriba. Ahora usas otra combinación
            de variables o de pesos: los lugares pueden no coincidir.
          </Aviso>
        </div>
      )}
      <p className="m-0 text-[17px] font-bold leading-snug">{frasePrincipal(s)}</p>
      {contraste && <p className="m-0 mt-2 text-[15px]">{contraste}</p>}
      <p className="m-0 mt-2 text-[15px] text-gris">{fraseMetodo(s)}</p>

      <h3 className="m-0 mt-4 text-[15px] font-extrabold">Las {num(top)} primeras con los pesos de arranque</h3>
      <p className="m-0 mt-1 text-[13px] leading-snug text-meta">
        La barra muestra en qué parte de las simulaciones quedó cada localidad entre las primeras {num(top)}; la marca vertical señala{' '}
        {pctFino(umbral_estable)}. Los lugares indicados cubren {num(cobertura)} % de las simulaciones (percentiles {PERCENTILES_INTERVALO[0]} a{' '}
        {PERCENTILES_INTERVALO[1]}).
      </p>
      <ol className="m-0 mt-1 list-none p-0">
        {filas.map((f) => {
          const contenido = (
            <>
              <span className="cifra w-7 shrink-0 text-right text-[15px] font-extrabold text-gris">
                <span className="sr-only">Lugar </span>
                {num(f.rango_base)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{f.nombre}</span>
                  <span className="cifra shrink-0 text-[15px] font-bold">
                    {pctFino(f.pct_simulaciones_en_primeras_10)}
                    <span className="sr-only"> de las simulaciones</span>
                  </span>
                </span>
                <span className="relative mt-1 block h-2.5 rounded-sm border border-borde bg-fondo" aria-hidden>
                  <span
                    className="block h-full rounded-sm"
                    style={{ width: `${f.pct_simulaciones_en_primeras_10 * 100}%`, background: f.seMantiene ? 'var(--color-p4)' : 'var(--color-gris)' }}
                  />
                  <span className="absolute -bottom-1 -top-1 w-0.5 bg-tinta" style={{ left: `${umbral_estable * 100}%` }} />
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-gris">
                  <span className={`rounded-full px-2 py-0.5 text-[12px] font-extrabold ${f.seMantiene ? 'bg-p1 text-[#00665b]' : 'bg-[#FFF3D6] text-[#7a5200]'}`}>
                    {f.seMantiene ? 'se mantiene' : 'cambia con los pesos'}
                  </span>
                  <span>{intervaloLugares(f)}</span>
                </span>
              </span>
            </>
          )
          return (
            <li key={f.cve_loc} className="border-b border-borde last:border-b-0">
              {conFicha.has(f.cve_loc) ? (
                <button type="button" onClick={() => abrirFicha(f.cve_loc)} className="flex min-h-14 w-full items-start gap-2.5 border-0 bg-transparent px-0 py-2 text-left">
                  {contenido}
                </button>
              ) : (
                <div className="flex min-h-14 items-start gap-2.5 py-2">{contenido}</div>
              )}
            </li>
          )
        })}
      </ol>

      {(s.escenarios.length > 0 || s.pares.length > 0) && (
        <details className="mt-3 rounded-lg border border-borde px-3 py-2">
          <summary className="cursor-pointer font-bold text-verde-texto">Otras pruebas y variables que se parecen</summary>
          {s.escenarios.length > 0 && (
            <>
              <p className="m-0 mt-2 text-[14px] text-gris">
                El resultado cambia según cómo se varíen los pesos. «Dirichlet» es la forma de sortear los pesos; «rejilla» recorre todas las
                combinaciones con un paso fijo.
              </p>
              <div className="mt-2 overflow-x-auto" role="region" aria-label="Contraste con otras pruebas" tabIndex={0}>
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-borde align-bottom text-gris">
                      <th scope="col" className="py-1 pr-3 font-bold">Prueba</th>
                      <th scope="col" className="py-1 pr-3 text-right font-bold">Combinaciones de pesos</th>
                      <th scope="col" className="py-1 pr-3 text-right font-bold">Se mantienen (de {num(top)})</th>
                      <th scope="col" className="py-1 text-right font-bold">Correlación con el orden de arranque</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.escenarios.map((e) => (
                      <tr key={e.clave} className="border-b border-borde last:border-b-0">
                        <th scope="row" className="py-1 pr-3 font-normal">{descripcionLegible(e.descripcion)}</th>
                        <td className="cifra py-1 pr-3 text-right">{num(e.n_vectores)}</td>
                        <td className="cifra py-1 pr-3 text-right font-bold">{num(e.n_primeras_10_estables)}</td>
                        <td className="cifra py-1 text-right">{rhoTexto(e.correlacion_rangos_mediana)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pie>
                Con varias combinaciones, «se mantienen» cuenta las que quedan entre las {num(top)} primeras en al menos {pctFino(umbral_estable)} de
                ellas; con una sola, las que siguen entre las {num(top)} primeras. En las rejillas todas las combinaciones cuentan igual, aunque
                algunas sean poco plausibles: ese porcentaje no es una probabilidad. La correlación de rangos va de −1 a 1 y compara el orden completo
                de las {num(s.parametros.n_localidades)} localidades; puede ser alta aunque cambien las primeras {num(top)}.
              </Pie>
            </>
          )}
          {s.pares.length > 0 && (
            <p className="m-0 mt-3 text-[14px]">
              <strong>Variables que se parecen.</strong>{' '}
              {pares.length > 0 ? (
                <>
                  {pares.map((p) => `${nombreComponente(p.a)} y ${nombreComponente(p.b)}: correlación de rangos de ${rhoTexto(p.rho)} en ${num(p.n)} localidades`).join('; ')}
                  . Cuentan en parte lo mismo.
                </>
              ) : (
                <>Ningún par de variables llega a una correlación de rangos de {UMBRAL_REDUNDANCIA.toFixed(1)} en valor absoluto.</>
              )}
            </p>
          )}
        </details>
      )}

      <Pie>
        Esta prueba mide cuánto depende el orden de los pesos; no valida el índice. Solo se varían los pesos: no las variables elegidas ni el uso de
        rangos. Los pesos de arranque son un supuesto. Resultado exploratorio, por validar con quienes usarán el orden.
      </Pie>
    </Tarjeta>
  )
}
