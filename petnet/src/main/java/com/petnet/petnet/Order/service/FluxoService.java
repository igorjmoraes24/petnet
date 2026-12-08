package com.petnet.petnet.Order.service;

import com.petnet.petnet.Exception.*;
import com.petnet.petnet.Notificacao.service.NotificacaoService;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

/** Usa as tabelas existentes pedidos, pet_itens e ofertas. A linha do pedido serializa todas as decisões. */
@Service
public class FluxoService {
    private final JdbcTemplate db;
    private final NotificacaoService avisos;
    private final com.petnet.petnet.Foto.service.AtendimentoFotoService fotos;
    private final RecorrenciaService recorrencias;
    public FluxoService(JdbcTemplate db, NotificacaoService avisos, com.petnet.petnet.Foto.service.AtendimentoFotoService fotos, @org.springframework.context.annotation.Lazy RecorrenciaService recorrencias) { this.db = db; this.avisos = avisos; this.fotos = fotos; this.recorrencias = recorrencias; }

    // ---------- Avisos para a central de notificações ----------
    private static String linkTutor(Long id){return "meus-pedidos.html?pedido="+id;}
    private static String linkRecebidos(Long id){return "pedidos-recebidos.html?pedido="+id;}
    private static String linkServicos(Long id){return "meus-servicos.html?pedido="+id;}
    /** "o pedido #PN-11 (Banho, Tosa)" */
    private String pedidoTexto(Long id){
        String s=db.queryForObject("SELECT string_agg(DISTINCT s.serv_nome, ', ') FROM pet_itens i JOIN servicos s ON s.serv_id=i.serv_id WHERE i.pedi_id=?",String.class,id);
        return "o pedido #PN-"+id+(s==null?"":" ("+s+")");
    }
    private String nomeUsuario(long id){return db.queryForObject("SELECT user_nome FROM usuarios WHERE user_id=?",String.class,id);}
    private Map<String,Object> lojaInfo(long shopId){return um("SELECT shop_nome,shop_dono_id FROM pet_shops WHERE shop_id=?",shopId);}
    /** Avisa o dono de cada loja com proposta ainda pendente neste pedido (exceto a oferta indicada). */
    private void avisarPendentes(Long pedido,Long exceto,String tipo,String texto){
        for(var o:db.queryForList("SELECT o.ofer_id,l.shop_dono_id FROM ofertas o JOIN pet_shops l ON l.shop_id=o.shop_id WHERE o.pedi_id=? AND o.ofer_status AND NOT o.ofer_aceita",pedido))
            if(exceto==null||numero(o,"ofer_id")!=exceto) avisos.avisar(numero(o,"shop_dono_id"),tipo,texto,linkServicos(pedido));
    }
    public record Item(Long petId, Long servicoId) {}
    public record NovoPedido(List<Item> itens, LocalDateTime agendamento, String observacoes, Boolean levaTraz) {}
    /** Proposta da loja: valor dos serviços, data e hora do atendimento e observações (opcionais). */
    public record NovaOferta(Long shopId, String descricao, BigDecimal valor, LocalDateTime horario) {}
    public record Contraproposta(BigDecimal valor) {}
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
        // valorfinal = valor combinado (contraproposta aceita ou valor original); total = valorfinal + taxa de leva e traz.
        String sql="SELECT o.ofer_id AS id,o.shop_id AS shopid,o.ofer_desc AS descricao,o.ofer_status AS pendente,o.ofer_aceita AS aceita,o.ofer_ava_nota AS nota,o.ofer_ava_desc AS comentario,o.ofer_ava_data AS avadata,o.ofer_resposta AS resposta,o.ofer_resposta_data AS respostadata,"+(doTutor?"":"o.ofer_tutor_nota AS tutornota,")+"coalesce(o.ofer_shop_nome,l.shop_nome) AS loja,coalesce(o.ofer_shop_endereco,l.shop_endereco) AS endereco,coalesce(o.ofer_shop_cidade,l.shop_cidade) AS cidade,coalesce(o.ofer_shop_estado,l.shop_estado) AS uf,coalesce(o.ofer_shop_cep,l.shop_cep) AS cep,"
            +"o.ofer_valor AS valor,o.ofer_horario AS horario,o.ofer_taxa_leva AS taxaleva,o.ofer_contra_valor AS contravalor,o.ofer_contra_data AS contradata,o.ofer_negociacao AS negociacao,"
            +"CASE WHEN o.ofer_negociacao='ACEITA' THEN o.ofer_contra_valor ELSE o.ofer_valor END AS valorfinal,"
            +"(CASE WHEN o.ofer_negociacao='ACEITA' THEN o.ofer_contra_valor ELSE o.ofer_valor END)+coalesce(o.ofer_taxa_leva,0) AS total "
            +"FROM ofertas o JOIN pet_shops l ON l.shop_id=o.shop_id WHERE o.pedi_id=?";
        return doTutor?db.queryForList(sql+" ORDER BY total NULLS LAST,o.ofer_id",id):db.queryForList(sql+" AND l.shop_dono_id=? ORDER BY o.ofer_id",id,uid());
    }
    /** Lojas que o tutor chamou pelo catálogo. Para o pet shop, só as lojas do próprio usuário. */
    private List<Map<String,Object>> contatos(Long id,boolean doTutor) {
        String sql="SELECT c.shop_id AS shopid,l.shop_nome AS loja,c.contato_datacri AS datacri FROM pedido_contatos c JOIN pet_shops l ON l.shop_id=c.shop_id WHERE c.pedi_id=?";
        return doTutor?db.queryForList(sql+" ORDER BY c.contato_id",id):db.queryForList(sql+" AND l.shop_dono_id=? ORDER BY c.contato_id",id,uid());
    }
    private List<Map<String,Object>> lista(String cond,boolean doTutor,Object... args) {
        expirarContrapropostas();
        // avaliarate: fim do prazo de 30 dias para as avaliações (só em pedidos concluídos).
        var rows=db.queryForList("SELECT p.pedi_id AS id,p.user_tutor_id AS tutorid,p.pedi_status AS status,p.pedi_datacri AS datacri,p.pedi_agendamento AS agendamento,p.pedi_observacoes AS observacoes,p.pedi_leva_traz AS levatraz,p.pedi_concluido_em AS concluidoem,p.pedi_concluido_em + make_interval(days => "+DIAS_AVALIAR+") AS avaliarate,(p.pedi_concluido_em + make_interval(days => "+DIAS_AVALIAR+") > now()) AS podeavaliar,p.pedi_recorrencia_id AS recid,CASE WHEN p.pedi_exclusivo_ate > now() THEN p.pedi_exclusivo_ate END AS exclusivoate,CASE WHEN p.pedi_exclusivo_ate > now() THEN p.pedi_exclusivo_shop END AS exclusivoshop FROM pedidos p WHERE "+cond+" ORDER BY p.pedi_id DESC",args);
        for(var r:rows){long id=numero(r,"id"); r.put("itens",itens(id));r.put("ofertas",ofertas(id,doTutor));r.put("contatos",contatos(id,doTutor));r.put("fotos",fotos.ids(id));
            if(!doTutor) r.put("tutor",reputacao(numero(r,"tutorid")));
            // Repetição: o tutor vê a dele (do pedido modelo ou do pedido criado por ela); a loja só sabe que é recorrente.
            if(doTutor) r.put("recorrencia",recorrencias.doPedido(id,r.get("recid"))); else r.put("recorrente",r.get("recid")!=null);
            r.remove("recid");}
        return rows;
    }
    // ---------- Contraproposta: vale 48 h; depois disso, vale o valor original ----------
    private static final int HORAS_CONTRA=48;
    private static String reais(Object v){
        if(v==null)return "a combinar";
        return NumberFormat.getCurrencyInstance(Locale.of("pt","BR")).format(new BigDecimal(v.toString())).replace(' ',' ');
    }
    /** Encerra as contrapropostas sem resposta há mais de 48 h e avisa o tutor. Seguro em chamadas simultâneas: cada linha só é atualizada uma vez. */
    private void expirarContrapropostas(){
        var vencidas=db.queryForList("UPDATE ofertas SET ofer_negociacao='EXPIRADA' WHERE ofer_negociacao='PENDENTE' AND ofer_contra_data < now() - make_interval(hours => ?) RETURNING pedi_id,shop_id,ofer_valor",HORAS_CONTRA);
        for(var o:vencidas){
            long pedido=numero(o,"pedi_id");
            var p=um("SELECT user_tutor_id FROM pedidos WHERE pedi_id=?",pedido);
            avisos.avisar(numero(p,"user_tutor_id"),NotificacaoService.CONTRAPROPOSTA_EXPIRADA,lojaInfo(numero(o,"shop_id")).get("shop_nome")+" não respondeu sua contraproposta para "+pedidoTexto(pedido)+" em "+HORAS_CONTRA+" h. Vale o valor original de "+reais(o.get("ofer_valor"))+".",linkTutor(pedido));
        }
    }
    private BigDecimal dinheiro(BigDecimal v,String campo){
        exigir(v!=null,"Informe "+campo+".");
        exigir(v.signum()>0 && v.compareTo(new BigDecimal("100000"))<0,"Informe "+campo+" entre R$ 0,01 e R$ 99.999,99.");
        exigir(v.stripTrailingZeros().scale()<=2,"Use no máximo dois dígitos de centavos.");
        return v.setScale(2,RoundingMode.HALF_UP);
    }
    private boolean pendenteDecisao(Map<String,Object> o){return Boolean.TRUE.equals(o.get("ofer_status")) && !Boolean.TRUE.equals(o.get("ofer_aceita"));}

    /** Tutor pede um valor menor. Só uma rodada por proposta. */
    @Transactional public void contrapropor(Long id,Long ofertaId,Contraproposta req){
        expirarContrapropostas();
        var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Pedido não está aberto.");
        var o=oferta(id,ofertaId);exigir(pendenteDecisao(o),"Esta proposta já foi decidida.");
        exigir(o.get("ofer_valor")!=null,"Esta proposta não tem valor definido. Combine o valor pelo chat.");
        exigir(o.get("ofer_negociacao")==null,"Você já fez uma contraproposta para esta proposta. Só é possível uma por proposta.");
        BigDecimal valor=dinheiro(req==null?null:req.valor(),"o valor da contraproposta");
        BigDecimal original=new BigDecimal(o.get("ofer_valor").toString());
        exigir(valor.compareTo(original)<0,"A contraproposta precisa ser menor que o valor proposto ("+reais(original)+").");
        db.update("UPDATE ofertas SET ofer_negociacao='PENDENTE',ofer_contra_valor=?,ofer_contra_data=now() WHERE ofer_id=?",valor,ofertaId);
        avisos.avisar(numero(lojaInfo(numero(o,"shop_id")),"shop_dono_id"),NotificacaoService.CONTRAPROPOSTA,nomeUsuario(numero(p,"user_tutor_id"))+" propôs "+reais(valor)+" (em vez de "+reais(original)+") para "+pedidoTexto(id)+". Responda em até "+HORAS_CONTRA+" h.",linkServicos(id));
    }
    /** Pet shop aceita a contraproposta ou mantém o valor original. */
    @Transactional public void responderContra(Long id,Long ofertaId,boolean aceitar){
        expirarContrapropostas();
        var p=travar(id);exigir(estado(p,"ABERTO"),"Pedido não está mais aberto.");
        var o=oferta(id,ofertaId);var l=loja(numero(o,"shop_id"));
        exigir(pendenteDecisao(o) && "PENDENTE".equals(o.get("ofer_negociacao")),"Não há contraproposta aguardando sua resposta.");
        db.update("UPDATE ofertas SET ofer_negociacao=? WHERE ofer_id=?",aceitar?"ACEITA":"RECUSADA",ofertaId);
        String texto=aceitar
            ?l.get("shop_nome")+" aceitou sua contraproposta de "+reais(o.get("ofer_contra_valor"))+" para "+pedidoTexto(id)+". Agora é só aceitar a proposta."
            :l.get("shop_nome")+" manteve o valor de "+reais(o.get("ofer_valor"))+" para "+pedidoTexto(id)+".";
        avisos.avisar(numero(p,"user_tutor_id"),aceitar?NotificacaoService.CONTRAPROPOSTA_ACEITA:NotificacaoService.CONTRAPROPOSTA_RECUSADA,texto,linkTutor(id));
    }

    @Transactional public List<Map<String,Object>> meus(){return lista("p.user_tutor_id=?",true,uid());}
    // Pedido recorrente: até pedi_exclusivo_ate, só o dono da loja da repetição vê e propõe.
    private static final String EXCLUSIVO=" AND (p.pedi_exclusivo_ate IS NULL OR p.pedi_exclusivo_ate <= now() OR EXISTS (SELECT 1 FROM pet_shops x WHERE x.shop_id=p.pedi_exclusivo_shop AND x.shop_dono_id=?))";
    /** Pedidos em que o cliente chamou uma das lojas do usuário aparecem primeiro. Pedidos com leva e traz só aparecem para quem oferece leva e traz. */
    @Transactional public List<Map<String,Object>> disponiveis(){
        var rows=new ArrayList<>(lista("p.pedi_status='ABERTO' AND p.user_tutor_id<>? AND (NOT p.pedi_leva_traz OR EXISTS (SELECT 1 FROM pet_shops l WHERE l.shop_dono_id=? AND l.shop_leva_traz))"+EXCLUSIVO,false,uid(),uid(),uid()));
        rows.sort(Comparator.comparing(r->((List<?>)r.get("contatos")).isEmpty()));
        return rows;
    }
    /** Tutor chama um pet shop do catálogo usando um pedido aberto. Repetir o contato não duplica o registro. */
    @Transactional public Map<String,Object> contatar(Long id,NovoContato req){
        var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Só é possível chamar pet shops com um pedido aberto.");
        exigir(req!=null && req.shopId()!=null,"Escolha um pet shop.");
        var l=um("SELECT shop_id,shop_nome,shop_telefone,shop_dono_id,shop_leva_traz FROM pet_shops WHERE shop_id=?",req.shopId());
        exigir(!Boolean.TRUE.equals(p.get("pedi_leva_traz")) || Boolean.TRUE.equals(l.get("shop_leva_traz")),"Este pet shop não oferece leva e traz, e o seu pedido pede leva e traz.");
        exigir(!Objects.equals(l.get("shop_dono_id")==null?null:numero(l,"shop_dono_id"),uid()),"Você não pode chamar o seu próprio pet shop.");
        String phone=String.valueOf(l.get("shop_telefone")).replaceAll("[^0-9]","");
        exigir(phone.matches("[1-9][0-9]{9,10}"),"Este pet shop não tem um telefone válido cadastrado.");
        var faltando=db.queryForList("SELECT DISTINCT s.serv_nome FROM pet_itens i JOIN servicos s ON s.serv_id=i.serv_id WHERE i.pedi_id=? AND NOT EXISTS (SELECT 1 FROM shop_servicos ss WHERE ss.shop_id=? AND ss.servico_id=i.serv_id AND ss.shopserv_ativo) ORDER BY s.serv_nome",String.class,id,req.shopId());
        exigir(faltando.isEmpty(),"Este pet shop não atende: "+String.join(", ",faltando)+".");
        // Pedido recorrente reservado: se o tutor chama outra loja, a reserva acaba e o pedido abre para todas.
        if(p.get("pedi_exclusivo_ate")!=null && !Objects.equals(p.get("pedi_exclusivo_shop")==null?null:numero(p,"pedi_exclusivo_shop"),req.shopId())) db.update("UPDATE pedidos SET pedi_exclusivo_ate=LEAST(pedi_exclusivo_ate,now()) WHERE pedi_id=?",id);
        boolean novo=db.update("INSERT INTO pedido_contatos(pedi_id,shop_id) VALUES (?,?) ON CONFLICT (pedi_id,shop_id) DO NOTHING",id,req.shopId())==1;
        var u=um("SELECT user_nome FROM usuarios WHERE user_id=?",uid());
        if(novo) avisos.avisar(numero(l,"shop_dono_id"),NotificacaoService.CLIENTE_CHAMOU,u.get("user_nome")+" chamou "+l.get("shop_nome")+" para "+pedidoTexto(id)+". Responda pelo chat ou envie uma proposta.",linkRecebidos(id));
        Map<String,Object> r=new HashMap<>();
        r.put("pedido",id);r.put("telefone",phone);r.put("loja",l.get("shop_nome"));r.put("cliente",u.get("user_nome"));
        r.put("agendamento",p.get("pedi_agendamento"));r.put("observacoes",p.get("pedi_observacoes"));r.put("itens",itens(id));
        return r;
    }
    @Transactional public List<Map<String,Object>> servicos(){return lista("EXISTS (SELECT 1 FROM ofertas o JOIN pet_shops l ON l.shop_id=o.shop_id WHERE o.pedi_id=p.pedi_id AND l.shop_dono_id=?)",false,uid());}
    @Transactional public Map<String,Object> criar(NovoPedido req){
        exigir(req!=null && req.itens()!=null && !req.itens().isEmpty() && req.itens().size()<=100,"Selecione de 1 a 100 itens.");
        exigir(req.agendamento()==null || !req.agendamento().isBefore(LocalDateTime.now(java.time.ZoneId.of("America/Sao_Paulo")).withSecond(0).withNano(0)),"Agendamento no passado.");
        Set<Item> unicos=new LinkedHashSet<>(req.itens());
        exigir(unicos.size()==req.itens().size(),"Itens repetidos.");
        for(Item i:unicos){exigir(i!=null && i.petId()!=null && i.servicoId()!=null,"Item inválido.");var pet=um("SELECT user_tutor_id FROM pets WHERE pet_id=?",i.petId());permitir(numero(pet,"user_tutor_id")==uid());um("SELECT serv_id FROM servicos WHERE serv_id=?",i.servicoId());}
        Item primeiro=unicos.iterator().next();
        Long id=db.queryForObject("INSERT INTO pedidos(user_tutor_id,pet_id,serv_id,pedi_status,pedi_agendamento,pedi_observacoes,pedi_leva_traz) VALUES (?,?,?,'ABERTO',?,?,?) RETURNING pedi_id",Long.class,uid(),primeiro.petId(),primeiro.servicoId(),req.agendamento(),texto(req.observacoes(),200),Boolean.TRUE.equals(req.levaTraz()));
        for(Item i:unicos) db.update("INSERT INTO pet_itens(pedi_id,pet_id,serv_id) VALUES (?,?,?)",id,i.petId(),i.servicoId());
        return Map.of("id",id);
    }
    @Transactional public Map<String,Object> propor(Long id,NovaOferta req){
        var p=travar(id);exigir(estado(p,"ABERTO"),"Pedido não está mais aberto.");permitir(numero(p,"user_tutor_id")!=uid());
        exigir(req!=null && req.shopId()!=null,"Escolha um estabelecimento.");var l=loja(req.shopId());
        exigir(p.get("pedi_exclusivo_ate")==null || !((java.sql.Timestamp)p.get("pedi_exclusivo_ate")).toInstant().isAfter(java.time.Instant.now()) || Objects.equals(p.get("pedi_exclusivo_shop")==null?null:numero(p,"pedi_exclusivo_shop"),req.shopId()),"Este pedido recorrente está reservado para outro pet shop por enquanto.");
        var u=um("SELECT user_nome FROM usuarios WHERE user_id=?",numero(p,"user_tutor_id"));
        String desc=texto(req.descricao(),255);
        BigDecimal valor=dinheiro(req.valor(),"o valor dos serviços");
        LocalDateTime agora=LocalDateTime.now(ZoneId.of("America/Sao_Paulo"));
        exigir(req.horario()!=null,"Informe a data e a hora do atendimento.");
        LocalDateTime horario=req.horario().withSecond(0).withNano(0);
        exigir(horario.isAfter(agora),"A data e a hora do atendimento precisam ser no futuro.");
        exigir(horario.isBefore(agora.plusDays(366)),"Marque o atendimento para no máximo um ano a partir de hoje.");
        // Leva e traz: a taxa vem do cadastro da loja e é copiada para a proposta.
        BigDecimal taxa=null;
        if(Boolean.TRUE.equals(p.get("pedi_leva_traz"))){
            exigir(Boolean.TRUE.equals(l.get("shop_leva_traz")),"Este pedido pede leva e traz. Ative o leva e traz no cadastro do pet shop para enviar proposta.");
            taxa=l.get("shop_taxa_leva")==null?BigDecimal.ZERO.setScale(2):new BigDecimal(l.get("shop_taxa_leva").toString());
        }
        var anteriores=db.queryForList("SELECT * FROM ofertas WHERE pedi_id=? AND shop_id=? ORDER BY ofer_id DESC",id,req.shopId());
        Long ofertaId;
        if(!anteriores.isEmpty() && pendenteDecisao(anteriores.get(0))){
            // Reenvio idêntico (ex.: clique duplo) devolve a mesma proposta; qualquer mudança exige esperar a decisão do tutor.
            var pendente=anteriores.get(0);
            boolean igual=desc.equals(pendente.get("ofer_desc")) && pendente.get("ofer_valor")!=null && valor.compareTo(new BigDecimal(pendente.get("ofer_valor").toString()))==0 && pendente.get("ofer_horario")!=null && horario.equals(((java.sql.Timestamp)pendente.get("ofer_horario")).toLocalDateTime());
            exigir(igual,"Já existe uma proposta pendente. Converse com o tutor pelo chat do pedido ou aguarde a decisão dele.");ofertaId=numero(pendente,"ofer_id");
            l=new HashMap<>(l);l.put("shop_nome",pendente.get("ofer_shop_nome"));l.put("shop_endereco",pendente.get("ofer_shop_endereco"));l.put("shop_cidade",pendente.get("ofer_shop_cidade"));l.put("shop_estado",pendente.get("ofer_shop_estado"));l.put("shop_cep",pendente.get("ofer_shop_cep"));
        }
        else {ofertaId=db.queryForObject("INSERT INTO ofertas(shop_id,pedi_id,ofer_desc,ofer_status,ofer_aceita,ofer_shop_nome,ofer_shop_endereco,ofer_shop_cidade,ofer_shop_estado,ofer_shop_cep,ofer_valor,ofer_horario,ofer_taxa_leva) VALUES (?,?,?,true,false,?,?,?,?,?,?,?,?) RETURNING ofer_id",Long.class,req.shopId(),id,desc,l.get("shop_nome"),l.get("shop_endereco"),l.get("shop_cidade"),l.get("shop_estado"),l.get("shop_cep"),valor,horario,taxa);
            BigDecimal total=taxa==null?valor:valor.add(taxa);
            avisos.avisar(numero(p,"user_tutor_id"),NotificacaoService.NOVA_PROPOSTA,l.get("shop_nome")+" enviou uma proposta de "+reais(total)+(taxa!=null?" com leva e traz":"")+" para "+pedidoTexto(id)+".",linkTutor(id));}
        Map<String,Object> r=new HashMap<>();r.put("id",ofertaId);r.put("shopId",req.shopId());r.put("cliente",u.get("user_nome"));r.put("loja",l.get("shop_nome"));r.put("endereco",l.get("shop_endereco"));r.put("cidade",l.get("shop_cidade"));r.put("uf",l.get("shop_estado"));r.put("cep",l.get("shop_cep"));return r;
    }
    @Transactional public void decidir(Long id,Long ofertaId,boolean aceitar){
        expirarContrapropostas();
        var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Pedido não está aberto.");var o=oferta(id,ofertaId);exigir(pendenteDecisao(o),"Proposta já decidida.");
        exigir(!aceitar || !"PENDENTE".equals(o.get("ofer_negociacao")),"Aguarde o pet shop responder sua contraproposta (até "+HORAS_CONTRA+" h) antes de aceitar.");
        String cliente=nomeUsuario(numero(p,"user_tutor_id")),pedido=pedidoTexto(id);
        long dono=numero(lojaInfo(numero(o,"shop_id")),"shop_dono_id");
        if(aceitar){
            avisarPendentes(id,ofertaId,NotificacaoService.OUTRA_ESCOLHIDA,cliente+" escolheu outra proposta para "+pedido+".");
            db.update("UPDATE ofertas SET ofer_status=false,ofer_aceita=false WHERE pedi_id=?",id);db.update("UPDATE ofertas SET ofer_aceita=true WHERE ofer_id=?",ofertaId);db.update("UPDATE pedidos SET pedi_status='EM_ANDAMENTO' WHERE pedi_id=?",id);
            avisos.avisar(dono,NotificacaoService.PROPOSTA_ACEITA,cliente+" aceitou sua proposta para "+pedido+". Combine os detalhes pelo chat.",linkServicos(id));
        }
        else {db.update("UPDATE ofertas SET ofer_status=false WHERE ofer_id=?",ofertaId);
            avisos.avisar(dono,NotificacaoService.PROPOSTA_RECUSADA,cliente+" recusou sua proposta para "+pedido+". O pedido continua aberto.",linkRecebidos(id));}
    }
    @Transactional public void cancelar(Long id){var p=travar(id);tutor(p);exigir(estado(p,"ABERTO"),"Pedido não pode ser cancelado.");avisarPendentes(id,null,NotificacaoService.PEDIDO_CANCELADO,nomeUsuario(numero(p,"user_tutor_id"))+" cancelou "+pedidoTexto(id)+".");db.update("UPDATE ofertas SET ofer_status=false WHERE pedi_id=?",id);db.update("UPDATE pedidos SET pedi_status='CANCELADO' WHERE pedi_id=?",id);}
    @Transactional public void concluir(Long id,Long itemId){
        var p=travar(id);exigir(estado(p,"EM_ANDAMENTO"),"Pedido não está em andamento.");var o=aceita(id);loja(numero(o,"shop_id"));
        if(itemId==null)db.update("UPDATE pet_itens SET concluido=true WHERE pedi_id=?",id);
        else exigir(db.update("UPDATE pet_itens SET concluido=true WHERE pedi_id=? AND petitens_id=? AND NOT concluido",id,itemId)==1,"Item inexistente ou já concluído.");
        Long pendentes=db.queryForObject("SELECT count(*) FROM pet_itens WHERE pedi_id=? AND NOT concluido",Long.class,id);
        if(pendentes==0){db.update("UPDATE pedidos SET pedi_status='CONCLUIDO',pedi_concluido_em=now() WHERE pedi_id=?",id);
            avisos.avisar(numero(p,"user_tutor_id"),NotificacaoService.SERVICO_CONCLUIDO,lojaInfo(numero(o,"shop_id")).get("shop_nome")+" concluiu "+pedidoTexto(id)+". Conte como foi: avalie o atendimento.",linkTutor(id));}
    }
    @Transactional public void concluirLoja(Long shopId){
        loja(shopId);var ids=db.queryForList("SELECT p.pedi_id FROM pedidos p JOIN ofertas o ON o.pedi_id=p.pedi_id WHERE o.shop_id=? AND o.ofer_aceita=true AND p.pedi_status='EM_ANDAMENTO' ORDER BY p.pedi_id FOR UPDATE OF p",Long.class,shopId);
        for(Long id:ids) concluir(id,null);
    }
    // ---------- Avaliações: o tutor avalia a loja e a loja avalia o tutor, até 30 dias depois da conclusão ----------
    public static final int DIAS_AVALIAR=30;
    public record Resposta(String texto) {}
    public record NotaTutor(Integer nota) {}
    private void dentroDoPrazo(Map<String,Object> p){
        exigir(estado(p,"CONCLUIDO"),"Conclua o atendimento antes de avaliar.");
        Object fim=p.get("pedi_concluido_em");
        exigir(fim!=null && ((java.sql.Timestamp)fim).toInstant().plus(java.time.Duration.ofDays(DIAS_AVALIAR)).isAfter(java.time.Instant.now()),
            "O prazo para avaliar este atendimento terminou ("+DIAS_AVALIAR+" dias depois da conclusão).");
    }
    private void nota(Integer n){exigir(n!=null && n>=1 && n<=5,"Nota deve ser inteira de 1 a 5.");}

    @Transactional public void avaliar(Long id,Avaliacao req){
        var p=travar(id);tutor(p);dentroDoPrazo(p);var o=aceita(id);
        nota(req==null?null:req.nota());exigir(o.get("ofer_ava_nota")==null,"Atendimento já avaliado.");
        long shop=numero(o,"shop_id");um("SELECT shop_id FROM pet_shops WHERE shop_id=? FOR UPDATE",shop);
        db.update("UPDATE ofertas SET ofer_ava_nota=?,ofer_ava_desc=?,ofer_ava_data=now() WHERE ofer_id=?",req.nota(),texto(req.comentario(),300),numero(o,"ofer_id"));
        db.update("UPDATE pet_shops SET shop_avaliacao=(SELECT avg(ofer_ava_nota) FROM ofertas WHERE shop_id=? AND ofer_aceita=true) WHERE shop_id=?",shop,shop);
        avisos.avisar(numero(lojaInfo(shop),"shop_dono_id"),NotificacaoService.NOVA_AVALIACAO,nomeUsuario(numero(p,"user_tutor_id"))+" avaliou "+pedidoTexto(id)+" com "+req.nota()+(req.nota()==1?" estrela.":" estrelas."),linkServicos(id));
    }

    /** Resposta pública da loja à avaliação. Pode ser editada; o tutor é avisado só na primeira vez. */
    @Transactional public void responder(Long id,Resposta req){
        var p=travar(id);var o=aceita(id);loja(numero(o,"shop_id"));
        exigir(o.get("ofer_ava_nota")!=null,"O cliente ainda não avaliou este atendimento.");
        String t=texto(req==null?null:req.texto(),500);exigir(!t.isBlank(),"Escreva a resposta.");
        boolean primeira=o.get("ofer_resposta")==null;
        db.update("UPDATE ofertas SET ofer_resposta=?,ofer_resposta_data=now() WHERE ofer_id=?",t,numero(o,"ofer_id"));
        if(primeira) avisos.avisar(numero(p,"user_tutor_id"),NotificacaoService.AVALIACAO_RESPONDIDA,lojaInfo(numero(o,"shop_id")).get("shop_nome")+" respondeu sua avaliação de "+pedidoTexto(id)+".",linkTutor(id));
    }

    /** A loja escolhida avalia o tutor. Sem aviso: o tutor vê só a própria média, nunca a nota de cada loja. */
    @Transactional public void avaliarTutor(Long id,NotaTutor req){
        var p=travar(id);var o=aceita(id);loja(numero(o,"shop_id"));dentroDoPrazo(p);
        nota(req==null?null:req.nota());exigir(o.get("ofer_tutor_nota")==null,"Você já avaliou este cliente.");
        db.update("UPDATE ofertas SET ofer_tutor_nota=?,ofer_tutor_data=now() WHERE ofer_id=?",req.nota(),numero(o,"ofer_id"));
    }

    /** Média e quantidade de notas que os pet shops deram a um tutor, mais o primeiro nome dele. */
    private Map<String,Object> reputacao(long tutorId){
        var r=um("SELECT split_part(u.user_nome,' ',1) AS nome,(SELECT round(avg(o.ofer_tutor_nota)::numeric,1) FROM ofertas o JOIN pedidos p ON p.pedi_id=o.pedi_id WHERE p.user_tutor_id=u.user_id AND o.ofer_tutor_nota IS NOT NULL) AS media,(SELECT count(*) FROM ofertas o JOIN pedidos p ON p.pedi_id=o.pedi_id WHERE p.user_tutor_id=u.user_id AND o.ofer_tutor_nota IS NOT NULL) AS avaliacoes FROM usuarios u WHERE u.user_id=?",tutorId);
        Map<String,Object> m=new LinkedHashMap<>();
        m.put("nome",r.get("nome"));m.put("media",r.get("media")==null?null:((Number)r.get("media")).doubleValue());m.put("avaliacoes",numero(r,"avaliacoes"));
        return m;
    }
    /** O próprio tutor vê só a média e a quantidade. */
    @Transactional(readOnly=true) public Map<String,Object> minhaNota(){var m=reputacao(uid());m.remove("nome");return m;}
}
