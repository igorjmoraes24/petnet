package com.petnet.petnet.Order.service;

import com.petnet.petnet.Exception.*;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;

/** Usa as tabelas existentes pedidos, pet_itens e ofertas. A linha do pedido serializa todas as decisões. */
@Service
public class FluxoService {
    private final JdbcTemplate db;
    public FluxoService(JdbcTemplate db) { this.db = db; }
    public record Item(Long petId, Long servicoId) {}
    public record NovoPedido(List<Item> itens, LocalDateTime agendamento, String observacoes) {}
    public record NovaOferta(Long shopId, String descricao) {}
    public record Avaliacao(Integer nota, String comentario) {}
    public record Contato(String assunto,String mensagem) {}
    public record NovoContato(Long shopId) {}
    @Transactional public void contato(Contato req){exigir(req!=null,"Mensagem inválida.");String assunto=texto(req.assunto(),50),msg=texto(req.mensagem(),600);exigir(!assunto.isBlank()&&msg.length()>=10,"Informe assunto e mensagem com pelo menos 10 caracteres.");db.update("INSERT INTO petnet_contatos(user_id,assunto,mensagem) VALUES (?,?,?)",uid(),assunto,msg);}
    private Long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
    private Map<String,Object> um(String sql, Object... args) {
        var rows = db.queryForList(sql,args);
        if (rows.isEmpty()) throw new NotFoundException("Registro não encontrado.");
        return rows.get(0);
    }
    private long numero(Map<String,Object> m,String k) { return ((Number)m.get(k)).longValue(); }
    private void exigir(boolean ok,String msg) { if(!ok) throw new RulesException(msg); }
    private void permitir(boolean ok) { if(!ok) throw new ForbiddenException("Você não tem permissão para esta operação."); }
    private String texto(String s,int max) { String t=s==null?"":s.trim(); exigir(t.length()<=max,"Texto excede o limite de "+max+" caracteres.");return t; }
    private Map<String,Object> travar(Long id) { return um("SELECT * FROM pedidos WHERE pedi_id=? FOR UPDATE",id); }
    private boolean estado(Map<String,Object> p,String e) { return e.equals(p.get("pedi_status")); }
    private void tutor(Map<String,Object> p) { permitir(numero(p,"user_tutor_id")==uid()); }
    private Map<String,Object> loja(Long id) { var l=um("SELECT * FROM pet_shops WHERE shop_id=?",id); permitir(numero(l,"shop_dono_id")==uid());return l; }
    private Map<String,Object> oferta(Long pedido,Long oferta) {return um("SELECT * FROM ofertas WHERE pedi_id=? AND ofer_id=?",pedido,oferta);}
    private Map<String,Object> aceita(Long pedido) {return um("SELECT * FROM ofertas WHERE pedi_id=? AND ofer_aceita=true",pedido);}
    private List<Map<String,Object>> itens(Long id) {
        return db.queryForList("SELECT i.petitens_id AS id,i.pet_id AS petid,i.serv_id AS servicoid,p.pet_nome AS pet,s.serv_nome AS servico,i.concluido FROM pet_itens i JOIN pets p ON p.pet_id=i.pet_id JOIN servicos s ON s.serv_id=i.serv_id WHERE i.pedi_id=? ORDER BY i.petitens_id",id);
    }
    private List<Map<String,Object>> ofertas(Long id,boolean doTutor) {
        String sql="SELECT o.ofer_id AS id,o.shop_id AS shopid,o.ofer_desc AS descricao,o.ofer_status AS pendente,o.ofer_aceita AS aceita,o.ofer_ava_nota AS nota,o.ofer_ava_desc AS comentario,coalesce(o.ofer_shop_nome,l.shop_nome) AS loja,coalesce(o.ofer_shop_endereco,l.shop_endereco) AS endereco,coalesce(o.ofer_shop_cidade,l.shop_cidade) AS cidade,coalesce(o.ofer_shop_estado,l.shop_estado) AS uf,coalesce(o.ofer_shop_cep,l.shop_cep) AS cep FROM ofertas o JOIN pet_shops l ON l.shop_id=o.shop_id WHERE o.pedi_id=?";
        return doTutor?db.queryForList(sql+" ORDER BY o.ofer_id",id):db.queryForList(sql+" AND l.shop_dono_id=? ORDER BY o.ofer_id",id,uid());
    }
    /** Lojas que o tutor chamou pelo catálogo. Para o pet shop, só as lojas do próprio usuário. */
    private List<Map<String,Object>> contatos(Long id,boolean doTutor) {
        String sql="SELECT c.shop_id AS shopid,l.shop_nome AS loja,c.contato_datacri AS datacri FROM pedido_contatos c JOIN pet_shops l ON l.shop_id=c.shop_id WHERE c.pedi_id=?";
        return doTutor?db.queryForList(sql+" ORDER BY c.contato_id",id):db.queryForList(sql+" AND l.shop_dono_id=? ORDER BY c.contato_id",id,uid());
    }
    private List<Map<String,Object>> lista(String cond,boolean doTutor,Object... args) {
        var rows=db.queryForList("SELECT p.pedi_id AS id,p.user_tutor_id AS tutorid,p.pedi_status AS status,p.pedi_datacri AS datacri,p.pedi_agendamento AS agendamento,p.pedi_observacoes AS observacoes FROM pedidos p WHERE "+cond+" ORDER BY p.pedi_id DESC",args);
        for(var r:rows){long id=numero(r,"id"); r.put("itens",itens(id));r.put("ofertas",ofertas(id,doTutor));r.put("contatos",contatos(id,doTutor));}
        return rows;
    }
    @Transactional(readOnly=true) public List<Map<String,Object>> meus(){return lista("p.user_tutor_id=?",true,uid());}
    /** Pedidos em que o cliente chamou uma das lojas do usuário aparecem primeiro. */
    @Transactional(readOnly=true) public List<Map<String,Object>> disponiveis(){
        var rows=new ArrayList<>(lista("p.pedi_status='ABERTO' AND p.user_tutor_id<>?",false,uid()));
        rows.sort(Comparator.comparing(r->((List<?>)r.get("contatos")).isEmpty()));
        return rows;
    }
    /** Tutor chama um pet shop do catálogo usando um pedido aberto. Repetir o contato não duplica o registro. */
    @Transactional public Map<String,Object> contatar(Long id,NovoContato req){
        var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Só é possível chamar pet shops com um pedido aberto.");
        exigir(req!=null && req.shopId()!=null,"Escolha um pet shop.");
        var l=um("SELECT shop_id,shop_nome,shop_telefone,shop_dono_id FROM pet_shops WHERE shop_id=?",req.shopId());
        exigir(!Objects.equals(l.get("shop_dono_id")==null?null:numero(l,"shop_dono_id"),uid()),"Você não pode chamar o seu próprio pet shop.");
        String phone=String.valueOf(l.get("shop_telefone")).replaceAll("[^0-9]","");
        exigir(phone.matches("[1-9][0-9]{9,10}"),"Este pet shop não tem um telefone válido cadastrado.");
        var faltando=db.queryForList("SELECT DISTINCT s.serv_nome FROM pet_itens i JOIN servicos s ON s.serv_id=i.serv_id WHERE i.pedi_id=? AND NOT EXISTS (SELECT 1 FROM shop_servicos ss WHERE ss.shop_id=? AND ss.servico_id=i.serv_id AND ss.shopserv_ativo) ORDER BY s.serv_nome",String.class,id,req.shopId());
        exigir(faltando.isEmpty(),"Este pet shop não atende: "+String.join(", ",faltando)+".");
        db.update("INSERT INTO pedido_contatos(pedi_id,shop_id) VALUES (?,?) ON CONFLICT (pedi_id,shop_id) DO NOTHING",id,req.shopId());
        var u=um("SELECT user_nome FROM usuarios WHERE user_id=?",uid());
        Map<String,Object> r=new HashMap<>();
        r.put("pedido",id);r.put("telefone",phone);r.put("loja",l.get("shop_nome"));r.put("cliente",u.get("user_nome"));
        r.put("agendamento",p.get("pedi_agendamento"));r.put("observacoes",p.get("pedi_observacoes"));r.put("itens",itens(id));
        return r;
    }
    @Transactional(readOnly=true) public List<Map<String,Object>> servicos(){return lista("EXISTS (SELECT 1 FROM ofertas o JOIN pet_shops l ON l.shop_id=o.shop_id WHERE o.pedi_id=p.pedi_id AND l.shop_dono_id=?)",false,uid());}
    @Transactional public Map<String,Object> criar(NovoPedido req){
        exigir(req!=null && req.itens()!=null && !req.itens().isEmpty() && req.itens().size()<=100,"Selecione de 1 a 100 itens.");
        exigir(req.agendamento()==null || !req.agendamento().isBefore(LocalDateTime.now(java.time.ZoneId.of("America/Sao_Paulo")).withSecond(0).withNano(0)),"Agendamento no passado.");
        Set<Item> unicos=new LinkedHashSet<>(req.itens());
        exigir(unicos.size()==req.itens().size(),"Itens repetidos.");
        for(Item i:unicos){exigir(i!=null && i.petId()!=null && i.servicoId()!=null,"Item inválido.");var pet=um("SELECT user_tutor_id FROM pets WHERE pet_id=?",i.petId());permitir(numero(pet,"user_tutor_id")==uid());um("SELECT serv_id FROM servicos WHERE serv_id=?",i.servicoId());}
        Item primeiro=unicos.iterator().next();
        Long id=db.queryForObject("INSERT INTO pedidos(user_tutor_id,pet_id,serv_id,pedi_status,pedi_agendamento,pedi_observacoes) VALUES (?,?,?,'ABERTO',?,?) RETURNING pedi_id",Long.class,uid(),primeiro.petId(),primeiro.servicoId(),req.agendamento(),texto(req.observacoes(),200));
        for(Item i:unicos) db.update("INSERT INTO pet_itens(pedi_id,pet_id,serv_id) VALUES (?,?,?)",id,i.petId(),i.servicoId());
        return Map.of("id",id);
    }
    @Transactional public Map<String,Object> propor(Long id,NovaOferta req){
        var p=travar(id);exigir(estado(p,"ABERTO"),"Pedido não está mais aberto.");permitir(numero(p,"user_tutor_id")!=uid());
        exigir(req!=null && req.shopId()!=null,"Escolha um estabelecimento.");var l=loja(req.shopId());
        var u=um("SELECT user_nome,user_telefone FROM usuarios WHERE user_id=?",numero(p,"user_tutor_id"));
        String phone=String.valueOf(u.get("user_telefone")).replaceAll("[^0-9]","");
        exigir(phone.matches("[1-9][0-9]{9,10}"),"O tutor precisa atualizar o telefone com DDD.");
        String desc=texto(req.descricao(),255);exigir(!desc.isBlank(),"Descreva a oferta.");
        var anteriores=db.queryForList("SELECT * FROM ofertas WHERE pedi_id=? AND shop_id=? ORDER BY ofer_id DESC",id,req.shopId());
        Long ofertaId;
        if(!anteriores.isEmpty() && Boolean.TRUE.equals(anteriores.get(0).get("ofer_status")) && !Boolean.TRUE.equals(anteriores.get(0).get("ofer_aceita"))){
            var pendente=anteriores.get(0);exigir(desc.equals(pendente.get("ofer_desc")),"Já existe uma proposta pendente. Use o mesmo texto para reenviar o WhatsApp ou aguarde a decisão do tutor.");ofertaId=numero(pendente,"ofer_id");
            l=new HashMap<>(l);l.put("shop_nome",pendente.get("ofer_shop_nome"));l.put("shop_endereco",pendente.get("ofer_shop_endereco"));l.put("shop_cidade",pendente.get("ofer_shop_cidade"));l.put("shop_estado",pendente.get("ofer_shop_estado"));l.put("shop_cep",pendente.get("ofer_shop_cep"));
        }
        else {ofertaId=db.queryForObject("INSERT INTO ofertas(shop_id,pedi_id,ofer_desc,ofer_status,ofer_aceita,ofer_shop_nome,ofer_shop_endereco,ofer_shop_cidade,ofer_shop_estado,ofer_shop_cep) VALUES (?,?,?,true,false,?,?,?,?,?) RETURNING ofer_id",Long.class,req.shopId(),id,desc,l.get("shop_nome"),l.get("shop_endereco"),l.get("shop_cidade"),l.get("shop_estado"),l.get("shop_cep"));}
        Map<String,Object> r=new HashMap<>();r.put("id",ofertaId);r.put("telefone",phone);r.put("cliente",u.get("user_nome"));r.put("loja",l.get("shop_nome"));r.put("endereco",l.get("shop_endereco"));r.put("cidade",l.get("shop_cidade"));r.put("uf",l.get("shop_estado"));r.put("cep",l.get("shop_cep"));return r;
    }
    @Transactional public void decidir(Long id,Long ofertaId,boolean aceitar){
        var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Pedido não está aberto.");var o=oferta(id,ofertaId);exigir(Boolean.TRUE.equals(o.get("ofer_status")) && !Boolean.TRUE.equals(o.get("ofer_aceita")),"Proposta já decidida.");
        if(aceitar){db.update("UPDATE ofertas SET ofer_status=false,ofer_aceita=false WHERE pedi_id=?",id);db.update("UPDATE ofertas SET ofer_aceita=true WHERE ofer_id=?",ofertaId);db.update("UPDATE pedidos SET pedi_status='EM_ANDAMENTO' WHERE pedi_id=?",id);}
        else db.update("UPDATE ofertas SET ofer_status=false WHERE ofer_id=?",ofertaId);
    }
    @Transactional public void cancelar(Long id){var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Pedido não pode ser cancelado.");db.update("UPDATE ofertas SET ofer_status=false WHERE pedi_id=?",id);db.update("UPDATE pedidos SET pedi_status='CANCELADO' WHERE pedi_id=?",id);}
    @Transactional public void concluir(Long id,Long itemId){
        var p=travar(id);exigir(estado(p,"EM_ANDAMENTO"),"Pedido não está em andamento.");var o=aceita(id);loja(numero(o,"shop_id"));
        if(itemId==null)db.update("UPDATE pet_itens SET concluido=true WHERE pedi_id=?",id);
        else exigir(db.update("UPDATE pet_itens SET concluido=true WHERE pedi_id=? AND petitens_id=? AND NOT concluido",id,itemId)==1,"Item inexistente ou já concluído.");
        Long pendentes=db.queryForObject("SELECT count(*) FROM pet_itens WHERE pedi_id=? AND NOT concluido",Long.class,id);
        if(pendentes==0)db.update("UPDATE pedidos SET pedi_status='CONCLUIDO' WHERE pedi_id=?",id);
    }
    @Transactional public void concluirLoja(Long shopId){
        loja(shopId);var ids=db.queryForList("SELECT p.pedi_id FROM pedidos p JOIN ofertas o ON o.pedi_id=p.pedi_id WHERE o.shop_id=? AND o.ofer_aceita=true AND p.pedi_status='EM_ANDAMENTO' ORDER BY p.pedi_id FOR UPDATE OF p",Long.class,shopId);
        for(Long id:ids) concluir(id,null);
    }
    @Transactional public void avaliar(Long id,Avaliacao req){
        var p=travar(id);tutor(p);exigir(estado(p,"CONCLUIDO"),"Conclua o atendimento antes de avaliar.");var o=aceita(id);
        exigir(req!=null && req.nota()!=null && req.nota()>=1 && req.nota()<=5,"Nota deve ser inteira de 1 a 5.");exigir(o.get("ofer_ava_nota")==null,"Atendimento já avaliado.");
        long shop=numero(o,"shop_id");um("SELECT shop_id FROM pet_shops WHERE shop_id=? FOR UPDATE",shop);
        db.update("UPDATE ofertas SET ofer_ava_nota=?,ofer_ava_desc=? WHERE ofer_id=?",req.nota(),texto(req.comentario(),300),numero(o,"ofer_id"));
        db.update("UPDATE pet_shops SET shop_avaliacao=(SELECT avg(ofer_ava_nota) FROM ofertas WHERE shop_id=? AND ofer_aceita=true) WHERE shop_id=?",shop,shop);
    }
}
