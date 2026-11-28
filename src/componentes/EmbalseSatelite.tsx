// Superficie mensual del embalse detectada por satélite. Resultado exploratorio:
// no es el almacenamiento que reporta Conagua y no se muestra si el archivo falta o no cumple el contrato.
import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { NotaEspejos } from './Espejos'
import { Pie, Supuesto, Tarjeta } from './ui'
import { ejeHectareas, hectareas, mesLargo, serieEmbalse, useEmbalse } from '../lib/espejos'
import { num } from '../lib/formato'

const eje = { fontSize: 12, fill: '#6B6B6B' }

export default function EmbalseSatelite() {
  const puntos = useEmbalse()
  const grafica = useMemo(() => {
    if (!puntos) return null
    const serie = serieEmbalse(puntos)
    const a0 = new Date(serie[0].t).getUTCFullYear()
    const a1 = new Date(serie[serie.length - 1].t).getUTCFullYear()
    return {
      serie,
      anios: Array.from({ length: a1 - a0 + 1 }, (_, i) => Date.UTC(a0 + i, 0, 1)).filter((t) => t >= serie[0].t),
      vertical: ejeHectareas(puntos.map((p) => p.superficie_ha)),
      conHuecos: serie.some((p) => p.ha === null),
    }
  }, [puntos])
  if (!puntos || !grafica) return null
  const primero = puntos[0]
  const ultimo = puntos[puntos.length - 1]
  const periodo = `de ${mesLargo(primero.fecha)} a ${mesLargo(ultimo.fecha)}`
  const { vertical } = grafica

  return (
    <Tarjeta titulo={<>Superficie del embalse vista por satélite <Supuesto>exploratorio</Supuesto></>}>
      <div>
        <div className="cifra text-[28px] font-extrabold leading-none text-verde-texto">{hectareas(ultimo.superficie_ha)}</div>
        <div className="text-[15px] text-gris">de superficie detectada · {mesLargo(ultimo.fecha)}</div>
      </div>
      <div className="mt-3 h-48" role="img" aria-label={`Serie mensual exploratoria de la superficie detectada del embalse, en hectáreas, ${periodo}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={grafica.serie} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#DADDE0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={grafica.anios} tickFormatter={(t: number) => String(new Date(t).getUTCFullYear())} tick={eje} tickLine={false} />
            <YAxis domain={[vertical.min, vertical.max]} ticks={vertical.marcas} tick={eje} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${num(v)} ha`} width={68} />
            <Line dataKey="ha" stroke="#008B7B" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Pie>
        Superficie detectada en imágenes de satélite: un valor por mes, {periodo}.{grafica.conHuecos && ' Donde falta un mes, la línea se interrumpe.'} El eje vertical
        está en hectáreas (ha) y va de {num(vertical.min)} a {num(vertical.max)}{vertical.min > 0 && ': no empieza en cero'}. No es el almacenamiento que reporta Conagua (ese está en la
        tarjeta de arriba) y aún no se ha contrastado con él. Resultado exploratorio, sin validar. <NotaEspejos />
      </Pie>
    </Tarjeta>
  )
}
