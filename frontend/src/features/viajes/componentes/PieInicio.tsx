import { Link } from 'react-router'
import { Contenedor } from '@/components/Contenedor'
import { Logo } from '@/components/Logo'

const claseTitulo = 'text-sm font-bold text-white'
const claseEnlace = 'text-sm text-[#d0d5dd] transition-colors duration-200 hover:text-white'

/**
 * Pie de la página de inicio.
 * Los enlaces NO se llaman "Buscar viajes", "Mis tiquetes" ni "Ingresar": las pruebas buscan esos
 * nombres (por coincidencia parcial) en la barra superior y fallarían si se repiten.
 */
export function PieInicio() {
  return (
    <footer className="bg-oscuro pt-12 pb-8">
      <Contenedor>
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1.3fr]">
          <div>
            <Logo tono="claro" enlazar={false} />
            <p className="mt-4 max-w-[300px] text-sm text-[#98a2b3]">
              Transporte intermunicipal de pasajeros. Compra en línea, viaja con tu QR.
            </p>
          </div>
          <nav aria-label="Viajar">
            <p className={claseTitulo}>Viajar</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              <li>
                <Link to="/" className={claseEnlace}>
                  Buscar mi ruta
                </Link>
              </li>
              <li>
                <Link to="/mis-tiquetes" className={claseEnlace}>
                  Consultar mis compras
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Ayuda">
            <p className={claseTitulo}>Ayuda</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              <li>
                <a href="#preguntas-frecuentes" className={claseEnlace}>
                  Preguntas frecuentes
                </a>
              </li>
              <li>
                <a href="#como-funciona" className={claseEnlace}>
                  Cómo funciona
                </a>
              </li>
            </ul>
          </nav>
          <div>
            <p className={claseTitulo}>Contacto</p>
            <ul className="mt-4 flex flex-col gap-2.5 text-sm text-[#d0d5dd]">
              <li>Tel. (607) 568 1234</li>
              <li>soporte@kamino.com.co</li>
              <li>Terminal de Transportes de Pamplona</li>
            </ul>
          </div>
        </div>
        <p className="mt-10 border-t border-white/10 pt-6 text-xs text-[#98a2b3]">
          © 2026 Kamino · Proyecto académico · Universidad de Pamplona
        </p>
      </Contenedor>
    </footer>
  )
}
