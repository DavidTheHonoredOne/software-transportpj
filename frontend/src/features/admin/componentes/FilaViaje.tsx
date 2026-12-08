import { formatearHora } from "@/lib/fechas";
import type { EstadoViaje, ViajeAdmin } from "@/types";
import { ESTADOS_VIAJE } from "./estadosViaje";
import { InsigniaEstado } from "./InsigniaEstado";
import { PlacaBus } from "./PlacaBus";

interface FilaViajeProps {
  viaje: ViajeAdmin;
  estado: EstadoViaje;
  /** Columna "Vendidas": se oculta si el servidor no manda el dato en ningún viaje. */
  mostrarVendidas: boolean;
  /** Columna de acciones: se oculta si el servidor aún no permite cancelar viajes. */
  mostrarAcciones: boolean;
  onCancelar: (viaje: ViajeAdmin) => void;
}

export function FilaViaje({
  viaje,
  estado,
  mostrarVendidas,
  mostrarAcciones,
  onCancelar,
}: FilaViajeProps) {
  const vendidas = viaje.sillasVendidas;
  const capacidad = viaje.capacidad;
  const porcentaje =
    vendidas !== undefined && capacidad
      ? Math.round((vendidas / capacidad) * 100)
      : null;
  const e = ESTADOS_VIAJE[estado];

  return (
    <tr className="border-t border-borde transition-colors duration-200 hover:bg-fondo/60">
      <td className="px-5 py-4">
        <p className="text-base font-bold text-oscuro">
          {formatearHora(viaje.salida)}
        </p>
        <p className="text-xs text-gris">
          llega {formatearHora(viaje.llegada)}
        </p>
      </td>
      <td className="px-3 py-4 font-bold whitespace-nowrap text-oscuro">
        {viaje.origen} → {viaje.destino}
      </td>
      <td className="px-3 py-4">
        <p className="text-sm text-oscuro">N.º {viaje.busNumero}</p>
        {viaje.busPlaca && <PlacaBus placa={viaje.busPlaca} />}
      </td>
      <td className="px-3 py-4 text-sm text-oscuro">{viaje.conductorNombre}</td>
      {mostrarVendidas && (
        <td className="px-3 py-4">
          {porcentaje === null ? (
            <span className="text-sm text-gris-claro">—</span>
          ) : (
            <div className="w-32">
              <p className="text-sm font-bold text-oscuro">
                {vendidas} / {capacidad}
              </p>
              <div
                className="mt-1 h-1.5 rounded-full bg-[#eaecf0]"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-azul"
                  style={{ width: `${porcentaje}%` }}
                />
              </div>
            </div>
          )}
        </td>
      )}
      <td className="px-3 py-4">
        <InsigniaEstado tono={e.tono} texto={e.texto} />
      </td>
      {mostrarAcciones && (
        <td className="px-5 py-4 text-right">
          {estado === "programado" ? (
            <button
              type="button"
              onClick={() => onCancelar(viaje)}
              aria-label={`Cancelar viaje de las ${formatearHora(viaje.salida)}, ${viaje.origen} → ${viaje.destino}`}
              className="h-10 rounded-campo border border-[#fda29b] bg-white px-3.5 text-sm font-bold whitespace-nowrap text-rojo transition-colors duration-200 hover:bg-rojo-claro"
            >
              Cancelar viaje
            </button>
          ) : (
            <span className="text-gris-claro" aria-label="Sin acciones">
              —
            </span>
          )}
        </td>
      )}
    </tr>
  );
}
