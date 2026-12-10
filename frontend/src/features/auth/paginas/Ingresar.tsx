import { Link, useLocation } from 'react-router'
import { Aviso } from '@/components/Aviso'
import { obtenerDesde, rutaAuthConDesde } from '@/routes/destinoTrasIngresar'
import { BotonGoogle } from '../componentes/BotonGoogle'
import { FormularioIngreso } from '../componentes/FormularioIngreso'
import { PanelIngreso } from '../componentes/PanelIngreso'
import { Separador } from '../componentes/Separador'
import { Logo } from '@/components/Logo'

export function Ingresar() {
  const location = useLocation()
  const desde = obtenerDesde(location)
  const vieneDeRutaProtegida = Boolean(desde)

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <PanelIngreso />
      <main className="flex items-center justify-center bg-fondo px-6 py-12">
        <div className="w-full max-w-[417px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-[34px] font-bold tracking-tight text-oscuro">Ingresar</h1>
          <p className="mt-1 text-[15px] text-gris">
            ¿No tienes cuenta?{' '}
            <Link
              to={rutaAuthConDesde('/registro', desde)}
              state={desde ? { desde } : null}
              className="font-bold text-azul hover:underline"
            >
              Regístrate gratis
            </Link>
          </p>

          {vieneDeRutaProtegida && (
            <Aviso tono="info" titulo="Ingresa para continuar" className="mt-6">
              Solo los usuarios registrados pueden comprar o cancelar tiquetes.
            </Aviso>
          )}

          <div className="mt-6">
            <BotonGoogle texto="Continuar con Google" />
          </div>
          <div className="my-6">
            <Separador texto="o con tu correo" />
          </div>
          <FormularioIngreso />

          <p className="mt-6 text-center text-sm leading-relaxed text-gris">
            Puedes buscar viajes sin cuenta. Para comprar o cancelar debes ingresar.
          </p>
        </div>
      </main>
    </div>
  )
}
