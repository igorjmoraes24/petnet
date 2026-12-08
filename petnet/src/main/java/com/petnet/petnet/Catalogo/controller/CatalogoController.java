package com.petnet.petnet.Catalogo.controller;

import com.petnet.petnet.Catalogo.service.CatalogoService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/catalogo")
public class CatalogoController {
    private final CatalogoService catalogo;

    public CatalogoController(CatalogoService catalogo) { this.catalogo = catalogo; }

    /** Filtros opcionais: nome (parcial), cidade + uf (exatos) e servicos=1,2 (a loja precisa oferecer todos). */
    @GetMapping("/pet_shops")
    public List<Map<String, Object>> petShops(@RequestParam(required = false) String nome,
                                              @RequestParam(required = false) String cidade,
                                              @RequestParam(required = false) String uf,
                                              @RequestParam(required = false) List<Long> servicos) {
        return catalogo.listar(nome, cidade, uf, servicos);
    }

    @GetMapping("/pet_shops/{id}")
    public Map<String, Object> loja(@PathVariable Long id) { return catalogo.detalhe(id); }

    @GetMapping("/pet_shops/{id}/avaliacoes")
    public Map<String, Object> avaliacoes(@PathVariable Long id) { return catalogo.avaliacoes(id); }

    @GetMapping("/cidades")
    public List<Map<String, Object>> cidades() { return catalogo.cidades(); }
}
