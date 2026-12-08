package com.petnet.petnet.Petshop.service;
import com.petnet.petnet.Exception.*;
import com.petnet.petnet.Petshop.model.Petshop;
import com.petnet.petnet.Petshop.repository.PetshopRepository;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
@Service
public class PetshopService {
    private final PetshopRepository petshopRepository;
    private final JdbcTemplate db;
    public PetshopService(PetshopRepository petshopRepository,JdbcTemplate db){this.petshopRepository=petshopRepository;this.db=db;}
    private Long uid(){return SecurityUtils.getAuthenticatedUser().getId();}
    private Petshop tipos(Petshop p){p.setTipos(db.queryForList("SELECT DISTINCT servico_id FROM shop_servicos WHERE shop_id=? AND shopserv_ativo=true ORDER BY servico_id",Long.class,p.getId()));p.setHorarios(lerHorarios(db,p.getId()));return p;}
    /** Horários da loja, de domingo (0) a sábado (6). Usado também pelo catálogo. */
    public static List<Petshop.Horario> lerHorarios(JdbcTemplate db,Long id){return db.query("SELECT dia,to_char(abre,'HH24:MI') AS abre,to_char(fecha,'HH24:MI') AS fecha FROM shop_horarios WHERE shop_id=? ORDER BY dia",(rs,n)->new Petshop.Horario(rs.getInt("dia"),rs.getString("abre"),rs.getString("fecha")),id);}
    // Apresentação, Instagram e horários: opcionais. Instagram aceita "@usuario", "usuario" ou o link do perfil.
    private void validarPagina(Petshop p){
        String d=p.getDescricao()==null?"":p.getDescricao().strip();if(d.length()>500)throw new RulesException("A apresentação da loja deve ter no máximo 500 caracteres.");p.setDescricao(d.isEmpty()?null:d);
        String ig=p.getInstagram()==null?"":p.getInstagram().strip().replaceFirst("(?i)^(https?://)?(www\\.)?instagram\\.com/","").replaceFirst("^@","").replaceFirst("/.*$","");
        if(!ig.isEmpty()&&!ig.matches("[A-Za-z0-9._]{1,30}"))throw new RulesException("Instagram inválido. Use só o nome de usuário, como @patasfelizes.");p.setInstagram(ig.isEmpty()?null:ig.toLowerCase(Locale.ROOT));
        if(p.getHorarios()!=null){var dias=new HashSet<Integer>();for(var h:p.getHorarios()){
            if(h==null||h.dia()==null||h.dia()<0||h.dia()>6||!dias.add(h.dia()))throw new RulesException("Horário de funcionamento inválido.");
            if(h.abre()==null||h.fecha()==null||!h.abre().matches("([01][0-9]|2[0-3]):[0-5][0-9]")||!h.fecha().matches("([01][0-9]|2[0-3]):[0-5][0-9]"))throw new RulesException("Use horários no formato 08:00.");
            if(h.abre().compareTo(h.fecha())>=0)throw new RulesException("O horário de fechar precisa ser depois do de abrir.");}}
    }
    private void salvarHorarios(Long id,List<Petshop.Horario> hs){if(hs==null)return;db.update("DELETE FROM shop_horarios WHERE shop_id=?",id);for(var h:hs)db.update("INSERT INTO shop_horarios(shop_id,dia,abre,fecha) VALUES (?,?,?::time,?::time)",id,h.dia(),h.abre(),h.fecha());}
    public List<Petshop> showAllPetshops(){return petshopRepository.findAll().stream().filter(p->uid().equals(p.getUserId())).map(this::tipos).toList();}
    public Petshop buscarPetShopPorId(Long id){var p=petshopRepository.findById(id).orElseThrow(()->new NotFoundException("Pet shop não encontrado."));if(!uid().equals(p.getUserId()))throw new ForbiddenException("Pet shop de outra conta.");return tipos(p);}
    private void validar(Petshop p){if(p.getNome()==null||p.getNome().isBlank()||p.getNome().length()>100||p.getCnpj()==null||!cnpjValido(p.getCnpj())||p.getPhone()==null||!p.getPhone().matches("[1-9][0-9]{9,10}")||p.getEndereco()==null||p.getEndereco().isBlank()||p.getEndereco().length()>255||p.getCidade()==null||p.getCidade().isBlank()||p.getCidade().length()>255||p.getCep()==null||!p.getCep().matches("[0-9]{8}")||p.getEstado()==null||!Set.of("AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO").contains(p.getEstado()))throw new RulesException("Dados do estabelecimento inválidos.");
        // Leva e traz: taxa obrigatória (0 = grátis). Sem leva e traz, a taxa é descartada.
        if(p.isLevaTraz()){var t=p.getTaxaLeva();if(t==null||t.signum()<0||t.compareTo(new java.math.BigDecimal("500"))>0)throw new RulesException("Informe a taxa do leva e traz, de R$ 0 a R$ 500.");p.setTaxaLeva(t.setScale(2,java.math.RoundingMode.HALF_UP));}
        else p.setTaxaLeva(null);
        validarPagina(p);}
    private boolean cnpjValido(String c){if(c==null||!c.matches("[0-9A-Z]{12}[0-9]{2}")||c.matches("([0-9])\\1{13}"))return false;for(int n=12;n<=13;n++){int soma=0,peso=2;for(int i=n-1;i>=0;i--){soma+=(c.charAt(i)-48)*peso;peso=peso==9?2:peso+1;}int resto=soma%11;if(c.charAt(n)-48!=(resto<2?0:11-resto))return false;}return true;}
    private void salvarTipos(Long id,List<Long> ids){if(ids==null)return;if(ids.isEmpty())throw new RulesException("Selecione serviços oferecidos.");db.update("UPDATE shop_servicos SET shopserv_ativo=false WHERE shop_id=?",id);for(Long serv:new LinkedHashSet<>(ids)){if(serv==null)throw new RulesException("Serviço inválido.");int n=db.update("UPDATE shop_servicos SET shopserv_ativo=true WHERE shop_id=? AND servico_id=?",id,serv);if(n==0)db.update("INSERT INTO shop_servicos(shop_id,servico_id,shopserv_desc,shopserv_ativo) SELECT ?,serv_id,serv_nome,true FROM servicos WHERE serv_id=?",id,serv);if(db.queryForObject("SELECT count(*) FROM servicos WHERE serv_id=?",Long.class,serv)==0)throw new RulesException("Serviço inexistente.");}}
    @Transactional public Petshop salvar(Petshop p){validar(p);var ids=p.getTipos();if(ids==null||ids.isEmpty())throw new RulesException("Selecione serviços oferecidos.");p.setId(null);p.setUserId(uid());p.setDatacri(new Date());p.setAvali(0.0);var salvo=petshopRepository.saveAndFlush(p);salvarTipos(salvo.getId(),ids);salvarHorarios(salvo.getId(),p.getHorarios());return tipos(salvo);}
    @Transactional public Petshop updatePetshop(Long id,Petshop dto){var p=buscarPetShopPorId(id);validar(dto);db.queryForObject("SELECT shop_id FROM pet_shops WHERE shop_id=? FOR UPDATE",Long.class,id);p.setNome(dto.getNome());p.setEndereco(dto.getEndereco());p.setCidade(dto.getCidade());p.setCep(dto.getCep());p.setEstado(dto.getEstado());p.setCnpj(dto.getCnpj());p.setPhone(dto.getPhone());p.setLevaTraz(dto.isLevaTraz());p.setTaxaLeva(dto.getTaxaLeva());p.setDescricao(dto.getDescricao());p.setInstagram(dto.getInstagram());petshopRepository.saveAndFlush(p);salvarTipos(id,dto.getTipos());salvarHorarios(id,dto.getHorarios());return tipos(p);}
    @Transactional public void deletePetshop(Long id){var p=buscarPetShopPorId(id);if(db.queryForObject("SELECT count(*) FROM ofertas WHERE shop_id=?",Long.class,id)>0)throw new RulesException("Este estabelecimento possui histórico de propostas; não pode ser excluído.");petshopRepository.delete(p);}
}
