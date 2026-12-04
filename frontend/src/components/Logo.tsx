import { Link } from 'react-router'

interface LogoProps {
  /** `claro` para fondos oscuros */
  tono?: 'oscuro' | 'claro'
  enlazar?: boolean
}

export function Logo({ tono = 'oscuro', enlazar = true }: LogoProps) {
  const trazo = tono === 'claro' ? '#ffffff' : '#101828'
  const contenido = (
    <span className="inline-flex items-center gap-3">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <path d="M7 27c7-1 7-8 12-10s8-6 8-10" fill="none" stroke={trazo} strokeWidth="3" strokeLinecap="round" />
        <circle cx="7" cy="27" r="4.5" fill={tono === 'claro' ? '#3b82f6' : '#1D4ED8'} />
        <circle cx="27" cy="6.5" r="4.5" fill="#F97316" />
      </svg>
      <span className={`text-[22px] font-bold tracking-tight ${tono === 'claro' ? 'text-white' : 'text-oscuro'}`}>
        Kamino
      </span>
    </span>
  )
  if (!enlazar) return contenido
  return (
    <Link to="/" aria-label="Ir al inicio" className="rounded-campo">
      {contenido}
    </Link>
  )
}
