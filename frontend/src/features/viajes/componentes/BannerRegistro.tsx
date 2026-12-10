import { Link } from 'react-router'

const claseEnlace =
  'inline-flex h-12 items-center justify-center rounded-campo px-5 text-[15px] font-bold whitespace-nowrap transition-colors duration-200'

/** Banner naranja de cierre. Textos distintos a "Crear cuenta" y "Buscar viajes" (los usan las pruebas). */
export function BannerRegistro() {
  return (
    <section
      aria-labelledby="titulo-banner"
      className="flex flex-col gap-6 rounded-tarjeta bg-naranja px-7 py-8 md:flex-row md:items-center md:justify-between md:px-10"
    >
      <div>
        <h2 id="titulo-banner" className="text-[28px] leading-tight font-extrabold tracking-tight text-oscuro">
          Tu próxima silla está a 3 clics.
        </h2>
        <p className="mt-2 text-[15px] text-[#7a2e0e]">Regístrate gratis y compra tu primer tiquete hoy.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link to="/registro" className={`${claseEnlace} bg-oscuro text-white hover:bg-oscuro-2`}>
          Registrarme gratis
        </Link>
        <a href="#buscador" className={`${claseEnlace} bg-[#fdba8c] text-oscuro hover:bg-naranja-claro`}>
          Ver rutas disponibles
        </a>
      </div>
    </section>
  )
}
