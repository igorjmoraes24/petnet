package com.petnet.petnet.Notificacao.controller;

import com.petnet.petnet.Notificacao.service.NotificacaoService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Central de notificações da conta autenticada. */
@RestController
@RequestMapping("/api/notificacoes")
public class NotificacaoController {

    private final NotificacaoService notificacoes;

    public NotificacaoController(NotificacaoService notificacoes) { this.notificacoes = notificacoes; }

    @GetMapping
    public List<Map<String, Object>> listar() { return notificacoes.listar(); }

    @GetMapping("/nao-lidas")
    public Map<String, Object> naoLidas() { return notificacoes.naoLidas(); }

    @PostMapping("/{id}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarLida(@PathVariable Long id) { notificacoes.marcarLida(id); }

    @PostMapping("/lidas")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarTodas() { notificacoes.marcarTodas(); }
}
