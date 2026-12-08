package com.petnet.petnet.Chat.controller;

import com.petnet.petnet.Chat.service.ChatService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Chat entre tutor e pet shop, uma conversa por pedido e loja. O front consulta novidades a cada poucos segundos. */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chat;

    public ChatController(ChatService chat) { this.chat = chat; }

    @GetMapping("/conversas")
    public List<Map<String, Object>> conversas() { return chat.conversas(); }

    @GetMapping("/nao-lidas")
    public Map<String, Object> naoLidas() { return chat.naoLidas(); }

    @GetMapping("/pedidos/{pedido}/lojas/{shop}")
    public Map<String, Object> abrir(@PathVariable Long pedido, @PathVariable Long shop, @RequestParam(required = false) Long depois) {
        return chat.abrir(pedido, shop, depois);
    }

    @PostMapping("/pedidos/{pedido}/lojas/{shop}/mensagens")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> enviar(@PathVariable Long pedido, @PathVariable Long shop, @RequestBody ChatService.NovaMensagem req) {
        return chat.enviar(pedido, shop, req);
    }
}
