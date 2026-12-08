package com.petnet.petnet.Foto.controller;

import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.Foto.service.FotoService;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Fotos de pets e do usuário. Envio em multipart (campo "foto").
 * As imagens são servidas só ao dono, com cache privado: o front pede a URL com ?v=versão.
 */
@RestController
@RequestMapping("/api")
public class FotoController {

    private final FotoService fotos;

    public FotoController(FotoService fotos) { this.fotos = fotos; }

    @GetMapping("/fotos")
    public Map<String, Object> resumo() { return fotos.resumo(); }

    @PutMapping(value = "/pets/{id}/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> enviarPet(@PathVariable Long id, @RequestParam("foto") MultipartFile foto) {
        return Map.of("versao", fotos.salvarPet(id, bytes(foto)));
    }

    @GetMapping("/pets/{id}/foto")
    public ResponseEntity<byte[]> verPet(@PathVariable Long id) { return imagem(fotos.fotoPet(id)); }

    @DeleteMapping("/pets/{id}/foto")
    public ResponseEntity<Void> removerPet(@PathVariable Long id) {
        fotos.removerPet(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping(value = "/users/me/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> enviarUsuario(@RequestParam("foto") MultipartFile foto) {
        return Map.of("versao", fotos.salvarUsuario(bytes(foto)));
    }

    @GetMapping("/users/me/foto")
    public ResponseEntity<byte[]> verUsuario() { return imagem(fotos.fotoUsuario()); }

    @DeleteMapping("/users/me/foto")
    public ResponseEntity<Void> removerUsuario() {
        fotos.removerUsuario();
        return ResponseEntity.noContent().build();
    }

    private static byte[] bytes(MultipartFile f) {
        if (f == null || f.isEmpty()) throw new RulesException("Escolha uma imagem.");
        if (f.getSize() > FotoService.TAMANHO_MAXIMO) throw new RulesException("A foto deve ter no máximo 5 MB.");
        try { return f.getBytes(); } catch (IOException e) { throw new RulesException("Não foi possível ler a imagem enviada."); }
    }

    private static ResponseEntity<byte[]> imagem(FotoService.Foto f) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(f.tipo()))
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePrivate().immutable())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", "inline")
                .body(f.dados());
    }
}
