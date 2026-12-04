package com.transporte;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TransporteIntermunicipalApplication {

    public static void main(String[] args) {
        SpringApplication.run(TransporteIntermunicipalApplication.class, args);
    }
}
