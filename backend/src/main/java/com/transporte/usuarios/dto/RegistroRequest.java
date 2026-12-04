package com.transporte.usuarios.dto;

import com.transporte.usuarios.domain.TipoDocumento;

public record RegistroRequest(
        String nombres,
        String apellidos,
        TipoDocumento tipoDocumento,
        String numeroDocumento,
        String correo,
        String celular,
        String contrasena,
        Boolean aceptaTerminos
) {
}
