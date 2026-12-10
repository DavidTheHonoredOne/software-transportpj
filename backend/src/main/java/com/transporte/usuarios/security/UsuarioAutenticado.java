package com.transporte.usuarios.security;

import com.transporte.usuarios.domain.RolUsuario;

public record UsuarioAutenticado(
        Integer idUsuario,
        String correo,
        RolUsuario rol
) {
}
