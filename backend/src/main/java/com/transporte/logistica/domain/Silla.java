package com.transporte.logistica.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "silla")
public class Silla {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_silla")
    private Integer idSilla;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_viaje", nullable = false)
    private Viaje viaje;

    @Column(name = "num_silla", nullable = false)
    private Integer numSilla;

    @Enumerated(EnumType.STRING)
    @Column(name = "estado", nullable = false, length = 20)
    private EstadoSilla estado = EstadoSilla.LIBRE;

    public Integer getIdSilla() {
        return idSilla;
    }

    public void setIdSilla(Integer idSilla) {
        this.idSilla = idSilla;
    }

    public Viaje getViaje() {
        return viaje;
    }

    public void setViaje(Viaje viaje) {
        this.viaje = viaje;
    }

    public Integer getNumSilla() {
        return numSilla;
    }

    public void setNumSilla(Integer numSilla) {
        this.numSilla = numSilla;
    }

    public EstadoSilla getEstado() {
        return estado;
    }

    public void setEstado(EstadoSilla estado) {
        this.estado = estado;
    }
}
