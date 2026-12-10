/** "1 día y 20 h", "5 h y 10 min", "45 min": tiempo que falta para la salida. */
export function formatearAnticipacion(minutos: number): string {
  const dias = Math.floor(minutos / 1440)
  const horas = Math.floor((minutos % 1440) / 60)
  const mins = minutos % 60
  if (dias > 0) {
    const textoDias = `${dias} ${dias === 1 ? 'día' : 'días'}`
    return horas > 0 ? `${textoDias} y ${horas} h` : textoDias
  }
  if (horas > 0) return mins > 0 ? `${horas} h y ${mins} min` : `${horas} h`
  return `${Math.max(mins, 1)} min`
}
