package com.transporte.reservas.service;

import com.transporte.common.ExpiracionReservasHook;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExpiracionReservasService implements ExpiracionReservasHook {

    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final SillaRepository sillaRepository;
    private final ViajeRepository viajeRepository;

    @PersistenceContext
    private EntityManager entityManager;

    public ExpiracionReservasService(
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            SillaRepository sillaRepository,
            ViajeRepository viajeRepository
    ) {
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.sillaRepository = sillaRepository;
        this.viajeRepository = viajeRepository;
    }

    @Transactional
    public void sincronizarSillasLibres(Integer idViaje) {
        viajeRepository.findByIdForUpdate(idViaje).ifPresent(viaje -> {
            sillaRepository.flush();
            long libres = sillaRepository.countByViajeIdViajeAndEstado(idViaje, EstadoSilla.LIBRE);
            int libresInt = Math.toIntExact(libres);
            viajeRepository.actualizarSillasLibres(idViaje, libresInt);
            viaje.setSillasLibres(libresInt);
        });
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void liberarReservasExpiradas() {
        OffsetDateTime ahora = FechaColombia.ahora();
        List<Compra> vencidas = compraRepository.findByEstadoAndExpiraEnLessThanEqual(
                EstadoCompra.PENDIENTE, ahora);
        expirarLista(vencidas, ahora);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void liberarReservasExpiradasPorViaje(Integer idViaje) {
        OffsetDateTime ahora = FechaColombia.ahora();
        List<Compra> vencidas = compraRepository.findByViajeIdViajeAndEstadoAndExpiraEnLessThanEqual(
                idViaje, EstadoCompra.PENDIENTE, ahora);
        expirarLista(vencidas, ahora);
    }

    private void expirarLista(List<Compra> vencidas, OffsetDateTime ahora) {
        if (vencidas.isEmpty()) {
            return;
        }
        Set<Integer> viajesAfectados = new LinkedHashSet<>();
        List<Tiquete> tiquetesModificados = new ArrayList<>();
        List<Silla> sillasModificadas = new ArrayList<>();
        List<Compra> comprasModificadas = new ArrayList<>();

        for (Compra candidata : vencidas) {
            Compra compra = compraRepository.findByIdForUpdate(candidata.getIdCompra()).orElse(null);
            if (compra == null) {
                continue;
            }
            entityManager.refresh(compra);
            if (compra.getEstado() != EstadoCompra.PENDIENTE) {
                continue;
            }
            if (compra.getExpiraEn().isAfter(ahora)) {
                continue;
            }

            List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                    compra.getIdCompra(), List.of(EstadoTiquete.RESERVADO));

            for (Tiquete tiquete : tiquetes) {
                tiquete.setEstado(EstadoTiquete.EXPIRADO);
                tiquetesModificados.add(tiquete);
                Silla silla = tiquete.getSilla();
                if (silla.getEstado() == EstadoSilla.RESERVADA) {
                    silla.setEstado(EstadoSilla.LIBRE);
                    sillasModificadas.add(silla);
                }
            }
            compra.setEstado(EstadoCompra.EXPIRADA);
            comprasModificadas.add(compra);
            viajesAfectados.add(compra.getViaje().getIdViaje());
        }

        if (!tiquetesModificados.isEmpty()) {
            tiqueteRepository.saveAll(tiquetesModificados);
            tiqueteRepository.flush();
        }
        if (!sillasModificadas.isEmpty()) {
            sillaRepository.saveAll(sillasModificadas);
            sillaRepository.flush();
        }
        if (!comprasModificadas.isEmpty()) {
            compraRepository.saveAll(comprasModificadas);
            compraRepository.flush();
        }
        for (Integer idViaje : viajesAfectados) {
            sincronizarSillasLibres(idViaje);
        }
    }
}
