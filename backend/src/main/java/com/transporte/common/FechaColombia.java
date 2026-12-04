package com.transporte.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * Utilidades de zona horaria Colombia (America/Bogota), dinero en pesos enteros (COP)
 * y normalización de texto para búsquedas insensibles a tildes y mayúsculas.
 */
public final class FechaColombia {

    public static final ZoneId ZONE_BOGOTA = ZoneId.of("America/Bogota");
    private static final DateTimeFormatter ISO_BOGOTA = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private FechaColombia() {
    }

    public static OffsetDateTime ahora() {
        return ZonedDateTime.now(ZONE_BOGOTA).truncatedTo(ChronoUnit.SECONDS).toOffsetDateTime();
    }

    public static LocalDate hoy() {
        return LocalDate.now(ZONE_BOGOTA);
    }

    public static OffsetDateTime enBogota(LocalDate fecha, LocalTime hora) {
        return ZonedDateTime.of(fecha, hora, ZONE_BOGOTA).truncatedTo(ChronoUnit.SECONDS).toOffsetDateTime();
    }

    public static OffsetDateTime inicioDelDia(LocalDate fecha) {
        return fecha.atStartOfDay(ZONE_BOGOTA).toOffsetDateTime();
    }

    public static OffsetDateTime finDelDia(LocalDate fecha) {
        return fecha.plusDays(1).atStartOfDay(ZONE_BOGOTA).toOffsetDateTime();
    }

    public static String toIso(OffsetDateTime fechaHora) {
        if (fechaHora == null) {
            return null;
        }
        return fechaHora.atZoneSameInstant(ZONE_BOGOTA)
                .truncatedTo(ChronoUnit.SECONDS)
                .format(ISO_BOGOTA);
    }

    public static LocalDate aFechaLocal(OffsetDateTime fechaHora) {
        return fechaHora.atZoneSameInstant(ZONE_BOGOTA).toLocalDate();
    }

    public static long aPesos(BigDecimal valor) {
        if (valor == null) {
            return 0L;
        }
        return valor.setScale(0, RoundingMode.HALF_UP).longValue();
    }

    public static BigDecimal dePesos(long pesos) {
        return BigDecimal.valueOf(pesos).setScale(2, RoundingMode.HALF_UP);
    }

    public static String normalizarTexto(String texto) {
        if (texto == null) {
            return "";
        }
        String sinTildes = Normalizer.normalize(texto.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        return sinTildes.toLowerCase(Locale.ROOT);
    }
}
