import { useState, type FormEvent } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { emitirToast } from '@/lib/toasts'
import type { Bus } from '@/types'
import { useCrearBus } from '../hooks/useAdmin'
import { CAPACIDAD_MAX, CAPACIDAD_MIN, formatearPlaca, PLACA_VALIDA } from '../utilidades'
import { VistaPreviaSillas } from './VistaPreviaSillas'

type CampoBus = 'numero' | 'placa' | 'capacidad'
type Errores = Partial<Record<CampoBus, string>>

const validadores: Record<CampoBus, (v: string) => string | undefined> = {
  numero: (v) => (!v.trim() ? 'Indica el número interno del bus.' : v.trim().length > 10 ? 'Máximo 10 caracteres.' : undefined),
  placa: (v) => (!v ? 'Indica la placa del bus.' : !PLACA_VALIDA.test(v) ? 'La placa debe tener 3 letras y 3 números (ABC-123).' : undefined),
  capacidad: (v) => {
    const n = Number(v)
    return !v || !Number.isInteger(n) || n < CAPACIDAD_MIN || n > CAPACIDAD_MAX
      ? `El bus debe tener entre ${CAPACIDAD_MIN} y ${CAPACIDAD_MAX} sillas.`
      : undefined
  },
}

const advertencia = (texto: string) => <span className="font-medium text-[#b54708]">{texto}</span>

interface FormularioBusProps {
  buses: Bus[]
  onCerrar: () => void
  onOcupado: (ocupado: boolean) => void
}

/**
 * Registro de un bus. Los errores se muestran al salir del campo o al guardar (no letra por letra);
 * mientras se escribe solo se quita un error que ya se corrigió.
 */
export function FormularioBus({ buses, onCerrar, onOcupado }: FormularioBusProps) {
  const crear = useCrearBus()
  const [valores, setValores] = useState<Record<CampoBus, string>>({ numero: '', placa: '', capacidad: '40' })
  const [errores, setErrores] = useState<Errores>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const cambiar = (campo: CampoBus, valor: string) => {
    setValores((p) => ({ ...p, [campo]: valor }))
    if (errores[campo] && !validadores[campo](valor)) setErrores((p) => ({ ...p, [campo]: undefined }))
  }
  const alSalir = (campo: CampoBus) => setErrores((p) => ({ ...p, [campo]: validadores[campo](valores[campo]) }))

  const placaRepetida = PLACA_VALIDA.test(valores.placa) && buses.some((b) => b.placa.toUpperCase() === valores.placa)
  const numeroRepetido =
    Boolean(valores.numero.trim()) && buses.some((b) => b.numero.toLowerCase() === valores.numero.trim().toLowerCase())
  const capacidad = Number(valores.capacidad)
  const capacidadValida = !validadores.capacidad(valores.capacidad)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    const locales: Errores = {}
    for (const campo of Object.keys(validadores) as CampoBus[]) {
      const error = validadores[campo](valores[campo])
      if (error) locales[campo] = error
    }
    setErrores(locales)
    if (Object.keys(locales).length > 0) return

    onOcupado(true)
    try {
      await crear.mutateAsync({ numero: valores.numero.trim(), placa: valores.placa, capacidad })
      emitirToast('Bus registrado.')
      onCerrar()
    } catch (err) {
      const error = leerErrorApi(err)
      const detalles = error.detalles ?? {}
      const nuevos: Errores = {}
      for (const campo of Object.keys(validadores) as CampoBus[]) {
        if (typeof detalles[campo] === 'string') nuevos[campo] = detalles[campo] as string
      }
      setErrores(nuevos)
      if (error.codigo === 'BUS_DUPLICADO') setErrorGeneral(error.mensaje || 'Ya existe un bus con ese número o placa.')
      else if (Object.keys(nuevos).length === 0) setErrorGeneral(error.mensaje)
    } finally {
      onOcupado(false)
    }
  }

  return (
    <form noValidate onSubmit={(e) => void guardar(e)} className="flex flex-col gap-4" aria-label="Nuevo bus">
      <Campo
        etiqueta="Placa"
        htmlFor="bus-placa"
        error={errores.placa}
        ayuda={placaRepetida ? advertencia('Ojo: ya hay un bus registrado con esta placa.') : '3 letras y 3 números. El guion se pone solo.'}
      >
        <Entrada
          id="bus-placa"
          value={valores.placa}
          onChange={(e) => cambiar('placa', formatearPlaca(e.target.value))}
          onBlur={() => alSalir('placa')}
          placeholder="ABC-123"
          autoComplete="off"
          maxLength={7}
          className="font-mono font-bold tracking-wider uppercase"
          conError={Boolean(errores.placa)}
        />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        <Campo
          etiqueta="Número interno"
          htmlFor="bus-numero"
          error={errores.numero}
          ayuda={numeroRepetido ? advertencia('Ese número ya está en uso.') : undefined}
        >
          <Entrada
            id="bus-numero"
            value={valores.numero}
            onChange={(e) => cambiar('numero', e.target.value)}
            onBlur={() => alSalir('numero')}
            placeholder="Ej. 305"
            autoComplete="off"
            conError={Boolean(errores.numero)}
          />
        </Campo>
        <Campo etiqueta="Número de sillas" htmlFor="bus-capacidad" error={errores.capacidad} ayuda={`De ${CAPACIDAD_MIN} a ${CAPACIDAD_MAX}.`}>
          <Entrada
            id="bus-capacidad"
            type="number"
            inputMode="numeric"
            min={CAPACIDAD_MIN}
            max={CAPACIDAD_MAX}
            value={valores.capacidad}
            onChange={(e) => cambiar('capacidad', e.target.value)}
            onBlur={() => alSalir('capacidad')}
            conError={Boolean(errores.capacidad)}
          />
        </Campo>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-semibold text-etiqueta">Vista previa de las sillas</p>
        {capacidadValida ? (
          <VistaPreviaSillas capacidad={capacidad} />
        ) : (
          <p className="rounded-campo bg-fondo px-4 py-6 text-center text-sm text-gris">
            Escribe un número de sillas entre {CAPACIDAD_MIN} y {CAPACIDAD_MAX} para ver la distribución.
          </p>
        )}
        {capacidadValida && capacidad % 2 === 1 && (
          <p className="mt-1.5 text-[13px] text-gris">Número impar: la silla 1 va sola adelante, junto a la puerta.</p>
        )}
      </div>

      {errorGeneral && (
        <Aviso tono="error" titulo="No pudimos registrar el bus">
          {errorGeneral}
        </Aviso>
      )}

      <div className="mt-2 flex justify-end gap-3">
        <Boton type="button" variante="secundario" onClick={onCerrar} disabled={crear.isPending}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={crear.isPending}>
          Guardar bus
        </Boton>
      </div>
    </form>
  )
}
