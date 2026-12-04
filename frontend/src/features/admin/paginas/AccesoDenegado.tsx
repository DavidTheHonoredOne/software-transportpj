import { BotonEnlace } from '@/components/BotonEnlace'

/** Error 403: un usuario sin rol admin intentó entrar al panel. */
export function AccesoDenegado() {
  return (
    <main className="flex flex-1 flex-col items-center px-6 pt-28 pb-16 text-center">
      <svg width="200" height="100" viewBox="0 0 200 100" aria-hidden="true">
        <path d="M12 86c30-4 40-40 75-46" fill="none" stroke="#1D4ED8" strokeWidth="5" strokeLinecap="round" />
        <path d="M118 30c18-8 38-12 70-20" fill="none" stroke="#D0D5DD" strokeWidth="5" strokeLinecap="round" strokeDasharray="4 10" />
        <circle cx="12" cy="86" r="8" fill="#fff" stroke="#1D4ED8" strokeWidth="4" />
        <rect x="87" y="18" width="34" height="34" rx="8" fill="#B42318" />
        <path d="M97 28l14 14M111 28 97 42" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <p className="mt-6 text-sm font-bold tracking-[0.14em] text-rojo">ERROR 403</p>
      <h1 className="mt-4 max-w-[440px] text-[34px] leading-tight font-bold text-oscuro">
        Esta parada es solo para administradores
      </h1>
      <p className="mt-4 max-w-[500px] text-base leading-relaxed text-gris">
        Tu cuenta no tiene permiso para administrar rutas y despachos. Si crees que es un error, habla con el
        administrador de la empresa.
      </p>
      <BotonEnlace to="/" tamano="lg" className="mt-6">
        Volver a buscar viajes
      </BotonEnlace>
    </main>
  )
}
