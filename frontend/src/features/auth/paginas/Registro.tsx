import { Link, useLocation } from 'react-router'
import { Logo } from '@/components/Logo'
import { obtenerDesde, rutaAuthConDesde } from '@/routes/destinoTrasIngresar'
import { BotonGoogle } from '../componentes/BotonGoogle'
import { FormularioRegistro } from '../componentes/FormularioRegistro'
import { PanelRegistro } from '../componentes/PanelRegistro'

export function Registro() {
  const location = useLocation()
  const desde = obtenerDesde(location)
  return (
    <div className="grid min-h-screen lg:grid-cols-[514fr_820fr]">
      <PanelRegistro />
      <main className="flex items-start justify-center bg-fondo px-6 py-12 lg:items-center">
        <div className="w-full max-w-[583px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-[34px] font-bold tracking-tight text-oscuro">Crear cuenta</h1>
          <p className="mt-1 text-[15px] text-gris">
            ¿Ya tienes cuenta?{' '}
            <Link
              to={rutaAuthConDesde('/ingresar', desde)}
              state={desde ? { desde } : null}
              className="font-bold text-azul hover:underline"
            >
              Ingresa aquí
            </Link>
          </p>
          <div className="mt-6 mb-6">
            <BotonGoogle texto="Registrarme con Google" />
          </div>
          <FormularioRegistro />
        </div>
      </main>
    </div>
  )
}
