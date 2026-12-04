package com.transporte.reservas.domain;

import com.transporte.pagos.domain.Pago;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "cancelacion")
public class Cancelacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_cancelacion")
    private Integer idCancelacion;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_tiquete", nullable = false, unique = true)
    private Tiquete tiquete;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "id_pago", unique = true)
    private Pago pago;

    @Column(name = "fecha_hora", nullable = false)
    private OffsetDateTime fechaHora;

    @Column(name = "horas_anticipacion", nullable = false, precision = 8, scale = 2)
    private BigDecimal horasAnticipacion;

    @Column(name = "porcentaje_reembolso", nullable = false)
    private Integer porcentajeReembolso;

    @Column(name = "valor_reembolsado", nullable = false, precision = 12, scale = 2)
    private BigDecimal valorReembolsado;

    @PrePersist
    protected void onCreate() {
        if (fechaHora == null) {
            fechaHora = OffsetDateTime.now();
        }
    }

    public Integer getIdCancelacion() {
        return idCancelacion;
    }

    public void setIdCancelacion(Integer idCancelacion) {
        this.idCancelacion = idCancelacion;
    }

    public Tiquete getTiquete() {
        return tiquete;
    }

    public void setTiquete(Tiquete tiquete) {
        this.tiquete = tiquete;
    }

    public Pago getPago() {
        return pago;
    }

    public void setPago(Pago pago) {
        this.pago = pago;
    }

    public OffsetDateTime getFechaHora() {
        return fechaHora;
    }

    public void setFechaHora(OffsetDateTime fechaHora) {
        this.fechaHora = fechaHora;
    }

    public BigDecimal getHorasAnticipacion() {
        return horasAnticipacion;
    }

    public void setHorasAnticipacion(BigDecimal horasAnticipacion) {
        this.horasAnticipacion = horasAnticipacion;
    }

    public Integer getPorcentajeReembolso() {
        return porcentajeReembolso;
    }

    public void setPorcentajeReembolso(Integer porcentajeReembolso) {
        this.porcentajeReembolso = porcentajeReembolso;
    }

    public BigDecimal getValorReembolsado() {
        return valorReembolsado;
    }

    public void setValorReembolsado(BigDecimal valorReembolsado) {
        this.valorReembolsado = valorReembolsado;
    }
}
