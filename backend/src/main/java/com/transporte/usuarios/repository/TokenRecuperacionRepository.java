package com.transporte.usuarios.repository;

import com.transporte.usuarios.domain.TokenRecuperacion;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TokenRecuperacionRepository extends JpaRepository<TokenRecuperacion, Integer> {

    Optional<TokenRecuperacion> findByToken(String token);
}
