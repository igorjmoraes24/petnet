package com.petnet.petnet.Order.controller;

import com.petnet.petnet.Order.service.RecorrenciaService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Pedido recorrente com o mesmo pet shop: ativar a partir de um pedido concluído, pausar, retomar e cancelar. */
@RestController
@RequestMapping("/api/fluxo")
public class RecorrenciaController {
    private final RecorrenciaService recorrencias;
    public RecorrenciaController(RecorrenciaService recorrencias) { this.recorrencias = recorrencias; }

    @PostMapping("/pedidos/{id}/repetir")
    public Map<String, Object> repetir(@PathVariable Long id, @RequestBody RecorrenciaService.Repetir r) { return recorrencias.repetir(id, r); }

    @PostMapping("/recorrencias/{id}/pausar")
    public Map<String, Object> pausar(@PathVariable Long id) { return recorrencias.pausar(id); }

    @PostMapping("/recorrencias/{id}/retomar")
    public Map<String, Object> retomar(@PathVariable Long id) { return recorrencias.retomar(id); }

    @DeleteMapping("/recorrencias/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelar(@PathVariable Long id) { recorrencias.cancelar(id); }
}
