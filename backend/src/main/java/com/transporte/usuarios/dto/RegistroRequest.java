package com.transporte.usuarios.dto;

import com.transporte.usuarios.domain.TipoDocumento;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegistroRequest(
        @NotBlank(message = "Escribe tus nombres.")
        @Size(min = 2, max = 100, message = "Los nombres deben tener entre 2 y 100 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "Los nombres contienen caracteres no permitidos.")
        String nombres,

        @NotBlank(message = "Escribe tus apellidos.")
        @Size(min = 2, max = 100, message = "Los apellidos deben tener entre 2 y 100 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "Los apellidos contienen caracteres no permitidos.")
        String apellidos,

        @NotNull(message = "Elige un tipo de documento.")
        TipoDocumento tipoDocumento,

        @NotBlank(message = "Escribe tu número de documento.")
        @Size(min = 3, max = 30, message = "El documento debe tener entre 3 y 30 caracteres.")
        @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "El documento solo puede contener letras, números o guiones.")
        String numeroDocumento,

        @NotBlank(message = "Escribe un correo válido.")
        @Size(max = 150, message = "El correo no puede superar 150 caracteres.")
        @Email(message = "Escribe un correo válido.")
        @Pattern(regexp = "^[^<>\\s]+@[^<>\\s]+\\.[^<>\\s]+$", message = "Escribe un correo válido.")
        String correo,

        @Size(max = 20, message = "El celular no puede superar 20 caracteres.")
        @Pattern(regexp = "^$|^[0-9 +()-]{7,20}$", message = "Escribe un número de celular válido.")
        String celular,

        @NotBlank(message = "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número.")
        @Size(min = 8, max = 128, message = "La contraseña debe tener entre 8 y 128 caracteres.")
        String contrasena,

        @NotNull(message = "Debes aceptar los términos.")
        @AssertTrue(message = "Debes aceptar los términos.")
        Boolean aceptaTerminos
) {
}
