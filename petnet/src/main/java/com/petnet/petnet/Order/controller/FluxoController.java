package com.petnet.petnet.Order.controller;
import com.petnet.petnet.Order.service.FluxoService;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import java.util.*;
@RestController
@RequestMapping("/api/fluxo")
public class FluxoController {
    private final FluxoService fluxo;
    public FluxoController(FluxoService fluxo){this.fluxo=fluxo;}
    @PostMapping("/contato") @ResponseStatus(HttpStatus.NO_CONTENT) public void contato(@RequestBody FluxoService.Contato r){fluxo.contato(r);}
    @GetMapping("/meus") public List<Map<String,Object>> meus(){return fluxo.meus();}
    @GetMapping("/disponiveis") public List<Map<String,Object>> disponiveis(){return fluxo.disponiveis();}
    @GetMapping("/servicos") public List<Map<String,Object>> servicos(){return fluxo.servicos();}
    @PostMapping("/pedidos") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> criar(@RequestBody FluxoService.NovoPedido r){return fluxo.criar(r);}
    @PostMapping("/pedidos/{id}/contatos") public Map<String,Object> contatar(@PathVariable Long id,@RequestBody FluxoService.NovoContato r){return fluxo.contatar(id,r);}
    @PostMapping("/pedidos/{id}/ofertas")public Map<String,Object> propor(@PathVariable Long id,@RequestBody FluxoService.NovaOferta r){return fluxo.propor(id,r);}
    @PostMapping("/pedidos/{id}/ofertas/{oferta}/aceitar") @ResponseStatus(HttpStatus.NO_CONTENT) public void aceitar(@PathVariable Long id,@PathVariable Long oferta){fluxo.decidir(id,oferta,true);}
    @PostMapping("/pedidos/{id}/ofertas/{oferta}/recusar") @ResponseStatus(HttpStatus.NO_CONTENT) public void recusar(@PathVariable Long id,@PathVariable Long oferta){fluxo.decidir(id,oferta,false);}
    @PostMapping("/pedidos/{id}/ofertas/{oferta}/contraproposta") @ResponseStatus(HttpStatus.NO_CONTENT) public void contrapropor(@PathVariable Long id,@PathVariable Long oferta,@RequestBody FluxoService.Contraproposta r){fluxo.contrapropor(id,oferta,r);}
    @PostMapping("/pedidos/{id}/ofertas/{oferta}/contraproposta/aceitar") @ResponseStatus(HttpStatus.NO_CONTENT) public void aceitarContra(@PathVariable Long id,@PathVariable Long oferta){fluxo.responderContra(id,oferta,true);}
    @PostMapping("/pedidos/{id}/ofertas/{oferta}/contraproposta/recusar") @ResponseStatus(HttpStatus.NO_CONTENT) public void recusarContra(@PathVariable Long id,@PathVariable Long oferta){fluxo.responderContra(id,oferta,false);}
    @PostMapping("/pedidos/{id}/cancelar") @ResponseStatus(HttpStatus.NO_CONTENT) public void cancelar(@PathVariable Long id){fluxo.cancelar(id);}
    @PostMapping("/pedidos/{id}/concluir") @ResponseStatus(HttpStatus.NO_CONTENT) public void concluir(@PathVariable Long id){fluxo.concluir(id,null);}
    @PostMapping("/pedidos/{id}/itens/{item}/concluir") @ResponseStatus(HttpStatus.NO_CONTENT) public void item(@PathVariable Long id,@PathVariable Long item){fluxo.concluir(id,item);}
    @PostMapping("/lojas/{id}/concluir") @ResponseStatus(HttpStatus.NO_CONTENT) public void lote(@PathVariable Long id){fluxo.concluirLoja(id);}
    @PostMapping("/pedidos/{id}/avaliar") @ResponseStatus(HttpStatus.NO_CONTENT) public void avaliar(@PathVariable Long id,@RequestBody FluxoService.Avaliacao r){fluxo.avaliar(id,r);}
    @PostMapping("/pedidos/{id}/avaliacao/resposta") @ResponseStatus(HttpStatus.NO_CONTENT) public void responder(@PathVariable Long id,@RequestBody FluxoService.Resposta r){fluxo.responder(id,r);}
    @PostMapping("/pedidos/{id}/avaliar-tutor") @ResponseStatus(HttpStatus.NO_CONTENT) public void avaliarTutor(@PathVariable Long id,@RequestBody FluxoService.NotaTutor r){fluxo.avaliarTutor(id,r);}
    @GetMapping("/minha-nota") public Map<String,Object> minhaNota(){return fluxo.minhaNota();}
}
