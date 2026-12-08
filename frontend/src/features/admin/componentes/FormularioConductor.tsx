import { useState, type ComponentProps, type FormEvent } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Selector } from '@/components/Selector'
import { capacidadesAdmin } from '@/config'
import { emitirToast } from '@/lib/toasts'
import type { Conductor, ConductorDatos } from '@/types'
import { useActualizarConductor, useCrearConductor } from '../hooks/useAdmin'

type CampoConductor = 'nombres' | 'apellidos' | 'cedula' | 'licencia' | 'celular'
type Valores = Record<CampoConductor, string>
type Errores = Partial<Record<CampoConductor, string>>

const CATEGORIAS_LICENCIA = [
  { valor: 'C1', texto: 'C1 · Automóviles y camionetas de servicio público' },
  { valor: 'C2', texto: 'C2 · Camiones y buses de servicio público' },
  { valor: 'C3', texto: 'C3 · Articulados de servicio público' },
]

const soloDigitos = (v: string) => v.replace(/\D/g, '')

/** "3105550101" → "310 555 0101" */
const formatearCelular = (v: string) => {
  const d = soloDigitos(v).slice(0, 10)
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ')
}

interface FormularioConductorProps {
  conductores: Conductor[]
  /** Si viene, se edita ese conductor; si no, se crea uno nuevo. */
  editando?: Conductor | null
  onCerrar: () => void
  onOcupado: (ocupado: boolean) => void
}

/** Registro o edición de un conductor. Errores al salir del campo o al guardar, no letra por letra. */
export function FormularioConductor({ conductores, editando, onCerrar, onOcupado }: FormularioConductorProps) {
  const crear = useCrearConductor()
  const actualizar = useActualizarConductor()
  const guardando = crear.isPending || actualizar.isPending

  const [valores, setValores] = useState<Valores>(() => ({
    nombres: editando?.nombres ?? '',
    apellidos: editando?.apellidos ?? '',
    cedula: editando?.documento ?? '',
    licencia: editando?.licencia ?? 'C2',
    celular: editando?.telefono ? formatearCelular(editando.telefono) : '',
  }))
  const [errores, setErrores] = useState<Errores>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const validar = (campo: CampoConductor, v: string): string | undefined => {
    switch (campo) {
      case 'nombres':
        return v.trim().length < 2 ? 'Escribe los nombres del conductor.' : undefined
      case 'apellidos':
        return v.trim().length < 2 ? 'Escribe los apellidos del conductor.' : undefined
      case 'cedula':
        if (!/^\d{6,10}$/.test(v)) return 'La cédula debe tener de 6 a 10 números.'
        // La cédula repetida hoy solo la validan los mocks (el backend real no devuelve el documento).
        return capacidadesAdmin.validarDocumentoConductor && conductores.some((c) => c.documento === v && c.id !== editando?.id)
          ? 'Ya hay un conductor registrado con esa cédula.'
          : undefined
      case 'licencia':
        return CATEGORIAS_LICENCIA.some((c) => c.valor === v) ? undefined : 'Elige la categoría de la licencia.'
      case 'celular':
        return /^3\d{9}$/.test(soloDigitos(v)) ? undefined : 'El celular debe tener 10 números y empezar por 3.'
    }
  }

  const cambiar = (campo: CampoConductor, valor: string) => {
    setValores((p) => ({ ...p, [campo]: valor }))
    if (errores[campo] && !validar(campo, valor)) setErrores((p) => ({ ...p, [campo]: undefined }))
  }
  const alSalir = (campo: CampoConductor) => setErrores((p) => ({ ...p, [campo]: validar(campo, valores[campo]) }))

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    const locales: Errores = {}
    for (const campo of Object.keys(valores) as CampoConductor[]) {
      const error = validar(campo, valores[campo])
      if (error) locales[campo] = error
    }
    setErrores(locales)
    if (Object.keys(locales).length > 0) return

    // Cédula y celular viajan como `documento` y `telefono`, los campos que recibe el backend.
    const datos: ConductorDatos = {
      nombres: valores.nombres.trim(),
      apellidos: valores.apellidos.trim(),
      licencia: valores.licencia,
      documento: valores.cedula,
      telefono: soloDigitos(valores.celular),
    }
    onOcupado(true)
    try {
      if (editando) {
        await actualizar.mutateAsync({ id: editando.id, datos })
        emitirToast('Cambios del conductor guardados.')
      } else {
        await crear.mutateAsync(datos)
        emitirToast('Conductor registrado.')
      }
      onCerrar()
    } catch (err) {
      const error = leerErrorApi(err)
      const detalles = error.detalles ?? {}
      const nuevos: Errores = {}
      for (const campo of Object.keys(valores) as CampoConductor[]) {
        if (typeof detalles[campo] === 'string') nuevos[campo] = detalles[campo] as string
      }
      if (typeof detalles.documento === 'string') nuevos.cedula = detalles.documento
      if (typeof detalles.telefono === 'string') nuevos.celular = detalles.telefono
      if (error.codigo === 'CONDUCTOR_DUPLICADO') nuevos.cedula = error.mensaje
      setErrores(nuevos)
      if (Object.keys(nuevos).length === 0) setErrorGeneral(error.mensaje)
    } finally {
      onOcupado(false)
    }
  }

  const campoTexto = (campo: CampoConductor, id: string, etiqueta: string, extra: Partial<ComponentProps<typeof Entrada>> = {}) => (
    <Campo etiqueta={etiqueta} htmlFor={id} error={errores[campo]}>
      <Entrada
        id={id}
        value={valores[campo]}
        onChange={(e) => cambiar(campo, e.target.value)}
        onBlur={() => alSalir(campo)}
        conError={Boolean(errores[campo])}
        {...extra}
      />
    </Campo>
  )

  return (
    <form noValidate onSubmit={(e) => void guardar(e)} className="flex flex-col gap-4" aria-label={editando ? 'Editar conductor' : 'Nuevo conductor'}>
      <div className="grid grid-cols-2 gap-3">
        {campoTexto('nombres', 'cond-nombres', 'Nombres', { autoComplete: 'off' })}
        {campoTexto('apellidos', 'cond-apellidos', 'Apellidos', { autoComplete: 'off' })}
      </div>

      <Campo etiqueta="Cédula" htmlFor="cond-cedula" error={errores.cedula} ayuda="De 6 a 10 números, sin puntos.">
        <Entrada
          id="cond-cedula"
          inputMode="numeric"
          value={valores.cedula}
          onChange={(e) => cambiar('cedula', soloDigitos(e.target.value).slice(0, 10))}
          onBlur={() => alSalir('cedula')}
          autoComplete="off"
          conError={Boolean(errores.cedula)}
        />
      </Campo>

      <Campo etiqueta="Categoría de licencia" htmlFor="cond-licencia" error={errores.licencia}>
        <Selector
          id="cond-licencia"
          value={valores.licencia}
          onChange={(e) => cambiar('licencia', e.target.value)}
          onBlur={() => alSalir('licencia')}
          conError={Boolean(errores.licencia)}
        >
          {CATEGORIAS_LICENCIA.map((c) => (
            <option key={c.valor} value={c.valor} title={c.texto}>
              {c.valor}
            </option>
          ))}
        </Selector>
      </Campo>
      <p className="-mt-2 text-[13px] text-gris">
        {CATEGORIAS_LICENCIA.find((c) => c.valor === valores.licencia)?.texto}
      </p>

      <Campo etiqueta="Celular" htmlFor="cond-celular" error={errores.celular}>
        <Entrada
          id="cond-celular"
          type="tel"
          inputMode="numeric"
          placeholder="300 000 0000"
          value={valores.celular}
          onChange={(e) => cambiar('celular', formatearCelular(e.target.value))}
          onBlur={() => alSalir('celular')}
          autoComplete="off"
          conError={Boolean(errores.celular)}
        />
      </Campo>

      {errorGeneral && (
        <Aviso tono="error" titulo={editando ? 'No pudimos guardar los cambios' : 'No pudimos registrar el conductor'}>
          {errorGeneral}
        </Aviso>
      )}

      <div className="mt-2 flex justify-end gap-3">
        <Boton type="button" variante="secundario" onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={guardando}>
          {editando ? 'Guardar cambios' : 'Guardar conductor'}
        </Boton>
      </div>
    </form>
  )
}
