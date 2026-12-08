package com.petnet.petnet.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtFilter;
    private final String[] allowedOrigins;

    public SecurityConfig(JwtAuthenticationFilter jwtFilter,
                          @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000,http://localhost:4200}") String[] allowedOrigins) {
        this.jwtFilter = jwtFilter;
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .cors(Customizer.withDefaults())
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/", "/*.html", "/*.css", "/*.js", "/manifest.webmanifest", "/img/**", "/fonts/**").permitAll()
                        .requestMatchers("/api/auth/**", "/v3/api-docs/**", "/swagger-ui/**").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/users").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/servicos", "/api/servicos/**").denyAll()
                        .requestMatchers(HttpMethod.PUT, "/api/servicos/**").denyAll()
                        .requestMatchers(HttpMethod.DELETE, "/api/servicos/**").denyAll()
                        // Ações do lado do pet shop: exigem o papel de lojista (ter um pet shop cadastrado).
                        // Cada ação continua conferindo se a loja e o pedido são mesmo da conta.
                        .requestMatchers(HttpMethod.GET, "/api/fluxo/disponiveis", "/api/fluxo/servicos").hasRole("LOJISTA")
                        .requestMatchers(HttpMethod.POST,
                                "/api/fluxo/pedidos/*/ofertas",
                                "/api/fluxo/pedidos/*/ofertas/*/contraproposta/aceitar",
                                "/api/fluxo/pedidos/*/ofertas/*/contraproposta/recusar",
                                "/api/fluxo/pedidos/*/concluir",
                                "/api/fluxo/pedidos/*/itens/*/concluir",
                                "/api/fluxo/lojas/*/concluir",
                                "/api/fluxo/pedidos/*/avaliacao/resposta",
                                "/api/fluxo/pedidos/*/avaliar-tutor",
                                "/api/fluxo/pedidos/*/fotos").hasRole("LOJISTA")
                        .requestMatchers(HttpMethod.DELETE, "/api/fluxo/pedidos/*/fotos/*").hasRole("LOJISTA")
                        .anyRequest().authenticated()
                )
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req,res,ex)->res.setStatus(401))
                        .accessDeniedHandler((req, res, ex) -> {
                            res.setStatus(403);
                            res.setContentType("application/problem+json;charset=UTF-8");
                            res.getWriter().write("{\"status\":403,\"title\":\"Access forbidden\",\"detail\":\"Esta ação é do pet shop. Cadastre um pet shop para usar.\"}");
                        }))
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of(allowedOrigins));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}