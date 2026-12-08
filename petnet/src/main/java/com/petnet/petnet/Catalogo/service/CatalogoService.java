package com.petnet.petnet.Catalogo.service;

import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.*;

/**
 * Catálogo público (para usuários logados) de pet shops.
 * Expõe apenas dados comerciais da loja: nunca CNPJ nem o id do dono.
 */
@Service
public class CatalogoService {

    private static final String COM_ACENTO = "ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ";
    private static final String SEM_ACENTO = "AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn";
    private static final Set<String> UFS = Set.of("AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO");

    private final JdbcTemplate db;

    public CatalogoService(JdbcTemplate db) { this.db = db; }

    /** Mesma normalização no SQL e no Java: minúsculas, sem acentos e sem espaços nas pontas. */
    private static String sqlNormalizado(String coluna) {
        return "lower(translate(trim(" + coluna + "),'" + COM_ACENTO + "','" + SEM_ACENTO + "'))";
    }

    static String normalizar(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    private static String texto(String s, int max, String campo) {
        String t = s == null ? "" : s.trim();
        if (t.length() > max) throw new RulesException(campo + ": limite de " + max + " caracteres.");
        return t;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listar(String nome, String cidade, String uf, List<Long> servicos) {
        return consultar(nome, cidade, uf, servicos, null);
    }

    /** Página pública de uma loja: os dados do catálogo mais apresentação, Instagram e horários. */
    @Transactional(readOnly = true)
    public Map<String, Object> detalhe(Long id) {
        var r = consultar(null, null, null, null, id);
        if (r.isEmpty()) throw new com.petnet.petnet.Exception.NotFoundException("Pet shop não encontrado.");
        Map<String, Object> l = r.get(0);
        var extra = db.queryForMap("SELECT shop_descricao, shop_instagram FROM pet_shops WHERE shop_id = ?", id);
        l.put("descricao", extra.get("shop_descricao"));
        l.put("instagram", extra.get("shop_instagram"));
        l.put("horarios", com.petnet.petnet.Petshop.service.PetshopService.lerHorarios(db, id));
        return l;
    }

    private List<Map<String, Object>> consultar(String nome, String cidade, String uf, List<Long> servicos, Long somente) {
        String filtroNome = normalizar(texto(nome, 100, "Nome"));
        String filtroCidade = normalizar(texto(cidade, 255, "Cidade"));
        String filtroUf = texto(uf, 2, "UF").toUpperCase(Locale.ROOT);
        if (!filtroUf.isEmpty() && !UFS.contains(filtroUf)) throw new RulesException("UF inválida.");
        Set<Long> filtroServicos = new LinkedHashSet<>(servicos == null ? List.of() : servicos);
        if (filtroServicos.size() > 50 || filtroServicos.contains(null)) throw new RulesException("Filtro de serviços inválido.");

        Long uid = SecurityUtils.getAuthenticatedUser().getId();
        StringBuilder sql = new StringBuilder("""
                SELECT s.shop_id, s.shop_nome, s.shop_endereco, s.shop_cidade, s.shop_estado, s.shop_cep, s.shop_telefone, s.shop_leva_traz, s.shop_taxa_leva,
                       coalesce(s.shop_avaliacao, 0) AS avaliacao,
                       (s.shop_dono_id IS NOT DISTINCT FROM ?) AS proprio,
                       (SELECT count(*) FROM ofertas o JOIN pedidos p ON p.pedi_id = o.pedi_id
                         WHERE o.shop_id = s.shop_id AND o.ofer_aceita AND p.pedi_status = 'CONCLUIDO') AS concluidos,
                       (SELECT count(*) FROM ofertas o
                         WHERE o.shop_id = s.shop_id AND o.ofer_aceita AND o.ofer_ava_nota IS NOT NULL) AS avaliacoes
                  FROM pet_shops s
                 WHERE 1 = 1
                """);
        List<Object> args = new ArrayList<>();
        args.add(uid);
        if (!filtroNome.isEmpty()) {
            sql.append(" AND ").append(sqlNormalizado("s.shop_nome")).append(" LIKE ? ESCAPE '\\'");
            args.add("%" + filtroNome.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
        }
        if (!filtroCidade.isEmpty()) {
            sql.append(" AND ").append(sqlNormalizado("s.shop_cidade")).append(" = ?");
            args.add(filtroCidade);
        }
        if (!filtroUf.isEmpty()) {
            sql.append(" AND s.shop_estado = ?");
            args.add(filtroUf);
        }
        if (somente != null) {
            sql.append(" AND s.shop_id = ?");
            args.add(somente);
        }
        if (!filtroServicos.isEmpty()) {
            // Lógica E: a loja precisa oferecer todos os serviços marcados.
            sql.append(" AND (SELECT count(DISTINCT ss.servico_id) FROM shop_servicos ss WHERE ss.shop_id = s.shop_id AND ss.shopserv_ativo AND ss.servico_id IN (")
               .append(String.join(",", Collections.nCopies(filtroServicos.size(), "?")))
               .append(")) = ?");
            args.addAll(filtroServicos);
            args.add(filtroServicos.size());
        }
        sql.append(" ORDER BY avaliacao DESC, s.shop_nome, s.shop_id");

        List<Map<String, Object>> lojas = db.queryForList(sql.toString(), args.toArray());
        Map<Long, List<Map<String, Object>>> servicosPorLoja = servicosAtivos();

        List<Map<String, Object>> resultado = new ArrayList<>();
        for (Map<String, Object> l : lojas) {
            long id = ((Number) l.get("shop_id")).longValue();
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", id);
            r.put("nome", l.get("shop_nome"));
            r.put("endereco", l.get("shop_endereco"));
            r.put("cidade", l.get("shop_cidade"));
            r.put("uf", l.get("shop_estado"));
            r.put("cep", l.get("shop_cep"));
            r.put("telefone", l.get("shop_telefone"));
            r.put("levaTraz", Boolean.TRUE.equals(l.get("shop_leva_traz")));
            r.put("taxaLeva", l.get("shop_taxa_leva"));
            r.put("avaliacao", ((Number) l.get("avaliacao")).doubleValue());
            r.put("avaliacoes", ((Number) l.get("avaliacoes")).longValue());
            r.put("concluidos", ((Number) l.get("concluidos")).longValue());
            r.put("proprio", Boolean.TRUE.equals(l.get("proprio")));
            r.put("servicos", servicosPorLoja.getOrDefault(id, List.of()));
            resultado.add(r);
        }
        return resultado;
    }

    private Map<Long, List<Map<String, Object>>> servicosAtivos() {
        Map<Long, List<Map<String, Object>>> porLoja = new HashMap<>();
        db.query("""
                SELECT DISTINCT ss.shop_id, sv.serv_id, sv.serv_nome
                  FROM shop_servicos ss JOIN servicos sv ON sv.serv_id = ss.servico_id
                 WHERE ss.shopserv_ativo
                 ORDER BY ss.shop_id, sv.serv_nome
                """, rs -> {
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("id", rs.getLong("serv_id"));
            s.put("nome", rs.getString("serv_nome"));
            porLoja.computeIfAbsent(rs.getLong("shop_id"), k -> new ArrayList<>()).add(s);
        });
        return porLoja;
    }

    /** Cidades que têm pet shop, sem repetir grafias que só diferem em acento ou maiúsculas. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> cidades() {
        String chave = sqlNormalizado("shop_cidade");
        return db.queryForList("SELECT min(trim(shop_cidade)) AS cidade, shop_estado AS uf FROM pet_shops "
                + "WHERE shop_cidade IS NOT NULL AND trim(shop_cidade) <> '' "
                + "GROUP BY " + chave + ", shop_estado ORDER BY " + chave + ", shop_estado");
    }

    /**
     * Avaliações de uma loja: resumo (média, total e quantas de cada nota) e as 50 mais recentes,
     * com comentário e resposta da loja. O autor aparece só como "Ana S.".
     */
    @Transactional(readOnly = true)
    public Map<String, Object> avaliacoes(Long shopId) {
        if (db.queryForObject("SELECT count(*) FROM pet_shops WHERE shop_id = ?", Long.class, shopId) == 0)
            throw new com.petnet.petnet.Exception.NotFoundException("Pet shop não encontrado.");
        Map<String, Object> r = new LinkedHashMap<>();
        long[] porNota = new long[6];
        db.query("SELECT ofer_ava_nota::int AS n, count(*) AS q FROM ofertas WHERE shop_id = ? AND ofer_aceita AND ofer_ava_nota IS NOT NULL GROUP BY 1",
                rs -> { int n = rs.getInt("n"); if (n >= 1 && n <= 5) porNota[n] = rs.getLong("q"); }, shopId);
        long total = 0, soma = 0;
        Map<String, Long> notas = new LinkedHashMap<>();
        for (int n = 5; n >= 1; n--) { notas.put(String.valueOf(n), porNota[n]); total += porNota[n]; soma += n * porNota[n]; }
        r.put("media", total == 0 ? 0.0 : Math.round(soma * 10.0 / total) / 10.0);
        r.put("total", total);
        r.put("notas", notas);
        r.put("avaliacoes", db.query("""
                SELECT o.ofer_ava_nota::int AS nota, o.ofer_ava_desc AS comentario,
                       coalesce(o.ofer_ava_data, p.pedi_concluido_em, o.ofer_datacri::timestamptz) AS data,
                       o.ofer_resposta AS resposta, o.ofer_resposta_data AS respostadata,
                       split_part(trim(u.user_nome), ' ', 1) AS nome,
                       left(nullif(split_part(trim(u.user_nome), ' ', 2), ''), 1) AS inicial,
                       (SELECT string_agg(DISTINCT s.serv_nome, ', ') FROM pet_itens i JOIN servicos s ON s.serv_id = i.serv_id WHERE i.pedi_id = p.pedi_id) AS servicos
                  FROM ofertas o JOIN pedidos p ON p.pedi_id = o.pedi_id JOIN usuarios u ON u.user_id = p.user_tutor_id
                 WHERE o.shop_id = ? AND o.ofer_aceita AND o.ofer_ava_nota IS NOT NULL
                 ORDER BY 3 DESC, o.ofer_id DESC LIMIT 50""", (rs, i) -> {
            Map<String, Object> a = new LinkedHashMap<>();
            a.put("nota", rs.getInt("nota"));
            a.put("comentario", rs.getString("comentario"));
            a.put("data", rs.getTimestamp("data").toInstant().toString());
            String inicial = rs.getString("inicial");
            a.put("autor", rs.getString("nome") + (inicial == null ? "" : " " + inicial.toUpperCase(Locale.ROOT) + "."));
            a.put("servicos", rs.getString("servicos"));
            a.put("resposta", rs.getString("resposta"));
            var rd = rs.getTimestamp("respostadata");
            a.put("respostaData", rd == null ? null : rd.toInstant().toString());
            return a;
        }, shopId));
        return r;
    }
}
