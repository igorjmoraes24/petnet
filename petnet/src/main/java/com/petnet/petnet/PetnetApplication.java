package com.petnet.petnet;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class PetnetApplication {

	public static void main(String[] args) {
		SpringApplication.run(PetnetApplication.class, args);
	}

}
