package com.petnet.petnet.Chat.service;

import com.petnet.petnet.Exception.ForbiddenException;
import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.security.SecurityUtils;
import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Chat por pedido: uma conversa entre o tutor do pedido e cada pet shop envolvido.
 * A conversa existe quando a loja enviou proposta ou foi chamada pelo cliente no catálogo.
 * Escrita liberada com o pedido aberto, ou em andamento para a loja escolhida; depois fica só leitura.
 * O WhatsApp do outro lado só é revelado depois que a proposta da loja é aceita.
 */
@Service
public class ChatService {

    public static final int TAMANHO_MAXIMO = 1000;

    public record NovaMensagem(String texto) {}

    private final JdbcTemplate db;

    public ChatService(JdbcTemplate db) { this.db = db; }

    @PostConstruct
    void criarTabelas() {
        db.execute("""
            CREATE TABLE IF NOT EXISTS conversas (
              conv_id bigserial PRIMARY KEY,
              pedi_id bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
              shop_id bigint NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
              conv_datacri timestamptz NOT NULL DEFAULT now(),
              UNIQUE (pedi_id, shop_id)
            )""");
        db.execute("""
            CREATE TABLE IF NOT EXISTS mensagens (
              msg_id bigserial PRIMARY KEY,
              conv_id bigint NOT NULL REFERENCES conversas(conv_id) ON DELETE CASCADE,
              autor_id bigint NOT NULL REFERENCES usuarios(user_id) ON DELETE CASCADE,
              msg_texto varchar(1000) NOT NULL,
              msg_datacri timestamptz NOT NULL DEFAULT now(),
              msg_lida timestamptz
            )""");
        db.execute("CREATE INDEX IF NOT EXISTS mensagens_conv_idx ON mensagens(conv_id, msg_id)");
        db.execute("CREATE INDEX IF NOT EXISTS mensagens_nao_lidas_idx ON mensagens(conv_id) WHERE msg_lida IS NULL");
    }

    /** Participantes e situação de uma conversa (pedido + loja), já conferindo o acesso de quem pede. */
    private Map<String, Object> contexto(Long pedidoId, Long shopId) {
        var linhas = db.queryForList("""
            SELECT p.pedi_id, p.pedi_status, p.user_tutor_id, l.shop_id, l.shop_nome, l.shop_dono_id, l.shop_telefone,
                   t.user_nome AS tutor_nome, t.user_telefone AS tutor_telefone,
                   EXISTS (SELECT 1 FROM ofertas o WHERE o.pedi_id = p.pedi_id AND o.shop_id = l.shop_id) AS tem_oferta,
                   EXISTS (SELECT 1 FROM ofertas o WHERE o.pedi_id = p.pedi_id AND o.shop_id = l.shop_id AND o.ofer_aceita) AS aceita,
                   EXISTS (SELECT 1 FROM pedido_contatos c WHERE c.pedi_id = p.pedi_id AND c.shop_id = l.shop_id) AS chamada,
                   (SELECT string_agg(DISTINCT s.serv_nome, ', ') FROM pet_itens i JOIN servicos s ON s.serv_id = i.serv_id WHERE i.pedi_id = p.pedi_id) AS servicos
            FROM pedidos p JOIN usuarios t ON t.user_id = p.user_tutor_id, pet_shops l
            WHERE p.pedi_id = ? AND l.shop_id = ?""", pedidoId, shopId);
        if (linhas.isEmpty()) throw new NotFoundException("Conversa não encontrada.");
        var c = linhas.get(0);
        long uid = uid();
        boolean tutor = num(c, "user_tutor_id") == uid;
        boolean loja = c.get("shop_dono_id") != null && num(c, "shop_dono_id") == uid;
        if (!tutor && !loja) throw new ForbiddenException("Você não participa desta conversa.");
        if (!Boolean.TRUE.equals(c.get("tem_oferta")) && !Boolean.TRUE.equals(c.get("chamada")))
            throw new RulesException("A conversa abre quando o pet shop envia uma proposta ou é chamado pelo cliente.");
        c.put("papel", tutor ? "tutor" : "loja");
        return c;
    }

    private static boolean podeEscrever(Map<String, Object> c) {
        Object s = c.get("pedi_status");
        return "ABERTO".equals(s) || ("EM_ANDAMENTO".equals(s) && Boolean.TRUE.equals(c.get("aceita")));
    }

    private static String telefone(Object v) {
        String t = v == null ? "" : String.valueOf(v).replaceAll("[^0-9]", "");
        return t.matches("[1-9][0-9]{9,10}") ? t : null;
    }

    /** Cabeçalho da conversa para quem está vendo. */
    private Map<String, Object> cabecalho(Map<String, Object> c) {
        boolean tutor = "tutor".equals(c.get("papel"));
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("pedido", num(c, "pedi_id"));
        r.put("shopId", num(c, "shop_id"));
        r.put("papel", c.get("papel"));
        r.put("loja", c.get("shop_nome"));
        r.put("outro", tutor ? c.get("shop_nome") : c.get("tutor_nome"));
        r.put("servicos", c.get("servicos"));
        r.put("status", c.get("pedi_status"));
        r.put("aceita", Boolean.TRUE.equals(c.get("aceita")));
        r.put("podeEscrever", podeEscrever(c));
        // WhatsApp só depois do aceite: até lá, a conversa acontece aqui.
        r.put("telefone", Boolean.TRUE.equals(c.get("aceita")) ? telefone(tutor ? c.get("shop_telefone") : c.get("tutor_telefone")) : null);
        return r;
    }

    private Long convId(Long pedidoId, Long shopId, boolean criar) {
        if (criar) db.update("INSERT INTO conversas(pedi_id, shop_id) VALUES (?, ?) ON CONFLICT (pedi_id, shop_id) DO NOTHING", pedidoId, shopId);
        var ids = db.queryForList("SELECT conv_id FROM conversas WHERE pedi_id = ? AND shop_id = ?", Long.class, pedidoId, shopId);
        return ids.isEmpty() ? null : ids.get(0);
    }

    private List<Map<String, Object>> mensagens(Long conv, long depois) {
        long uid = uid();
        return db.query("""
            SELECT m.msg_id, m.autor_id, m.msg_texto, m.msg_datacri, m.msg_lida, (i.msg_id IS NOT NULL) AS imagem
            FROM mensagens m LEFT JOIN mensagem_imagens i ON i.msg_id = m.msg_id
            WHERE m.conv_id = ? AND m.msg_id > ? ORDER BY m.msg_id LIMIT 500""",
                (rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong(1));
                    m.put("minha", rs.getLong(2) == uid);
                    m.put("texto", rs.getString(3));
                    m.put("data", rs.getTimestamp(4).toInstant().toString());
                    m.put("lida", rs.getTimestamp(5) != null);
                    m.put("imagem", rs.getBoolean(6));
                    return m;
                }, conv, depois);
    }

    // ---------- Imagens ----------
    public static final int MAXIMO_IMAGENS = 20;

    /** Envia uma imagem (com legenda opcional). Mesmas regras de escrita do texto; até 20 imagens por conversa. */
    @Transactional
    public Map<String, Object> enviarImagem(Long pedidoId, Long shopId, byte[] dados, String legenda) {
        String texto = legenda == null ? "" : legenda.strip();
        if (texto.length() > TAMANHO_MAXIMO) throw new RulesException("A legenda deve ter no máximo " + TAMANHO_MAXIMO + " caracteres.");
        String tipo = com.petnet.petnet.Foto.service.FotoService.validar(dados);
        db.queryForList("SELECT pedi_id FROM pedidos WHERE pedi_id = ? FOR UPDATE", pedidoId);
        var c = contexto(pedidoId, shopId);
        if (!podeEscrever(c)) throw new RulesException("Esta conversa está encerrada e fica disponível só para leitura.");
        Long conv = convId(pedidoId, shopId, true);
        Long total = db.queryForObject("SELECT count(*) FROM mensagem_imagens i JOIN mensagens m ON m.msg_id = i.msg_id WHERE m.conv_id = ?", Long.class, conv);
        if (total != null && total >= MAXIMO_IMAGENS) throw new RulesException("Esta conversa já tem " + MAXIMO_IMAGENS + " imagens, o limite por conversa.");
        Long id = db.queryForObject("INSERT INTO mensagens(conv_id, autor_id, msg_texto) VALUES (?, ?, ?) RETURNING msg_id", Long.class, conv, uid(), texto);
        db.update("INSERT INTO mensagem_imagens(msg_id, img_tipo, img_dados) VALUES (?, ?, ?)", id, tipo, dados);
        return mensagens(conv, id - 1).get(0);
    }

    /** Imagem de uma mensagem: só para quem participa da conversa. */
    @Transactional(readOnly = true)
    public com.petnet.petnet.Foto.service.FotoService.Foto imagem(Long msgId) {
        var linhas = db.queryForList("""
            SELECT c.pedi_id, c.shop_id, i.img_tipo, i.img_dados, m.msg_datacri
            FROM mensagem_imagens i JOIN mensagens m ON m.msg_id = i.msg_id JOIN conversas c ON c.conv_id = m.conv_id
            WHERE i.msg_id = ?""", msgId);
        if (linhas.isEmpty()) throw new NotFoundException("Imagem não encontrada.");
        var r = linhas.get(0);
        contexto(num(r, "pedi_id"), num(r, "shop_id")); // confere o acesso
        return new com.petnet.petnet.Foto.service.FotoService.Foto((String) r.get("img_tipo"), (byte[]) r.get("img_dados"), ((java.sql.Timestamp) r.get("msg_datacri")).getTime());
    }

    /** Abre a conversa: devolve o cabeçalho e as mensagens novas, marcando como lidas as recebidas. */
    @Transactional
    public Map<String, Object> abrir(Long pedidoId, Long shopId, Long depois) {
        var c = contexto(pedidoId, shopId);
        var r = cabecalho(c);
        Long conv = convId(pedidoId, shopId, false);
        if (conv != null) {
            db.update("UPDATE mensagens SET msg_lida = now() WHERE conv_id = ? AND autor_id <> ? AND msg_lida IS NULL", conv, uid());
            r.put("mensagens", mensagens(conv, depois == null ? 0 : depois));
            // ids das minhas mensagens já lidas pelo outro lado (para o "visto")
            r.put("lidaAte", db.queryForObject("SELECT coalesce(max(msg_id), 0) FROM mensagens WHERE conv_id = ? AND autor_id = ? AND msg_lida IS NOT NULL", Long.class, conv, uid()));
        } else {
            r.put("mensagens", List.of());
            r.put("lidaAte", 0L);
        }
        return r;
    }

    @Transactional
    public Map<String, Object> enviar(Long pedidoId, Long shopId, NovaMensagem req) {
        String texto = req == null || req.texto() == null ? "" : req.texto().strip();
        if (texto.isEmpty()) throw new RulesException("Escreva uma mensagem.");
        if (texto.length() > TAMANHO_MAXIMO) throw new RulesException("A mensagem deve ter no máximo " + TAMANHO_MAXIMO + " caracteres.");
        db.queryForList("SELECT pedi_id FROM pedidos WHERE pedi_id = ? FOR UPDATE", pedidoId); // serializa com as decisões do pedido
        var c = contexto(pedidoId, shopId);
        if (!podeEscrever(c)) throw new RulesException("Esta conversa está encerrada e fica disponível só para leitura.");
        Long conv = convId(pedidoId, shopId, true);
        Long id = db.queryForObject("INSERT INTO mensagens(conv_id, autor_id, msg_texto) VALUES (?, ?, ?) RETURNING msg_id", Long.class, conv, uid(), texto);
        return mensagens(conv, id - 1).get(0);
    }

    /** Todas as conversas da conta (como tutor e como pet shop), mais recentes primeiro. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> conversas() {
        long uid = uid();
        return db.query("""
            SELECT c.pedi_id, c.shop_id, l.shop_nome, t.user_nome, p.pedi_status, (p.user_tutor_id = ?) AS sou_tutor,
                   m.msg_texto, m.msg_datacri, (m.autor_id = ?) AS minha,
                   (SELECT count(*) FROM mensagens x WHERE x.conv_id = c.conv_id AND x.autor_id <> ? AND x.msg_lida IS NULL) AS nao_lidas
            FROM conversas c
            JOIN pedidos p ON p.pedi_id = c.pedi_id
            JOIN pet_shops l ON l.shop_id = c.shop_id
            JOIN usuarios t ON t.user_id = p.user_tutor_id
            LEFT JOIN LATERAL (SELECT * FROM mensagens y WHERE y.conv_id = c.conv_id ORDER BY y.msg_id DESC LIMIT 1) m ON true
            WHERE (p.user_tutor_id = ? OR l.shop_dono_id = ?) AND m.msg_id IS NOT NULL
            ORDER BY m.msg_id DESC LIMIT 100""",
                (rs, n) -> {
                    Map<String, Object> r = new LinkedHashMap<>();
                    boolean tutor = rs.getBoolean("sou_tutor");
                    r.put("pedido", rs.getLong("pedi_id"));
                    r.put("shopId", rs.getLong("shop_id"));
                    r.put("papel", tutor ? "tutor" : "loja");
                    r.put("outro", tutor ? rs.getString("shop_nome") : rs.getString("user_nome"));
                    r.put("loja", rs.getString("shop_nome"));
                    r.put("status", rs.getString("pedi_status"));
                    String ultima = rs.getString("msg_texto");
                    r.put("ultima", ultima == null || ultima.isBlank() ? "Foto" : ultima);
                    r.put("minha", rs.getBoolean("minha"));
                    r.put("data", rs.getTimestamp("msg_datacri").toInstant().toString());
                    r.put("naoLidas", rs.getLong("nao_lidas"));
                    return r;
                }, uid, uid, uid, uid, uid);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> naoLidas() {
        long uid = uid();
        Long total = db.queryForObject("""
            SELECT count(*) FROM mensagens m
            JOIN conversas c ON c.conv_id = m.conv_id
            JOIN pedidos p ON p.pedi_id = c.pedi_id
            JOIN pet_shops l ON l.shop_id = c.shop_id
            WHERE m.autor_id <> ? AND m.msg_lida IS NULL AND (p.user_tutor_id = ? OR l.shop_dono_id = ?)""", Long.class, uid, uid, uid);
        return Map.of("total", total == null ? 0 : total);
    }

    private static long num(Map<String, Object> m, String k) { return ((Number) m.get(k)).longValue(); }

    private Long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
}
