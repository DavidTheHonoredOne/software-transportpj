/** Carretera de montaña con origen (azul), parada y destino (naranja). */
export function IlustracionCarretera() {
  const camino = 'M34 252 C 90 240, 110 170, 160 140 S 230 130, 270 118 S 380 50, 450 38'
  return (
    <svg viewBox="0 0 480 290" className="w-full max-w-[480px]" aria-hidden="true">
      <path d={camino} fill="none" stroke="#344054" strokeOpacity="0.75" strokeWidth="22" strokeLinecap="round" />
      <path d={camino} fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="1 13" />
      <circle cx="34" cy="252" r="13" fill="#101828" stroke="#3b82f6" strokeWidth="6" />
      <circle cx="206" cy="128" r="8.5" fill="#101828" stroke="#d0d5dd" strokeWidth="4" />
      <circle cx="450" cy="38" r="13" fill="#101828" stroke="#F97316" strokeWidth="6" />
    </svg>
  )
}
