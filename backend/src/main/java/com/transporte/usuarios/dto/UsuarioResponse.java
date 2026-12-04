package com.transporte.usuarios.dto;

import com.transporte.usuarios.domain.Usuario;

public record UsuarioResponse(
        String id,
        String nombres,
        String apellidos,
        String correo,
        String tipoDocumento,
        String numeroDocumento,
        String celular,
        String rol
) {
    public static UsuarioResponse from(Usuario u) {
        return new UsuarioResponse(
                String.valueOf(u.getIdUsuario()),
                u.getNombre(),
                u.getApellido(),
                u.getCorreo(),
                u.getTipoDocumento().name(),
                u.getDocumento() != null ? u.getDocumento() : "",
                u.getTelefono() != null ? u.getTelefono() : "",
                u.getRol().name().toLowerCase()
        );
    }
}
