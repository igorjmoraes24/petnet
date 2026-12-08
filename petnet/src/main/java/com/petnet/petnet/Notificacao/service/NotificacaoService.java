package com.petnet.petnet.Notificacao.service;

import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Central de notificações (o sino). Os avisos são gravados pelos outros serviços
 * (pedidos, propostas, avaliações) e cada usuário só lê os próprios.
 * A tabela "notificacoes" é criada pelo schema.sql.
 */
@Service
public class NotificacaoService {

    /** Tipos de aviso (o front usa para escolher o ícone). */
    public static final String NOVA_PROPOSTA = "NOVA_PROPOSTA";
    public static final String PROPOSTA_ACEITA = "PROPOSTA_ACEITA";
    public static final String PROPOSTA_RECUSADA = "PROPOSTA_RECUSADA";
    public static final String OUTRA_ESCOLHIDA = "OUTRA_ESCOLHIDA";
    public static final String PEDIDO_CANCELADO = "PEDIDO_CANCELADO";
    public static final String CLIENTE_CHAMOU = "CLIENTE_CHAMOU";
    public static final String SERVICO_CONCLUIDO = "SERVICO_CONCLUIDO";
    public static final String NOVA_AVALIACAO = "NOVA_AVALIACAO";
    public static final String CONTRAPROPOSTA = "CONTRAPROPOSTA";
    public static final String CONTRAPROPOSTA_ACEITA = "CONTRAPROPOSTA_ACEITA";
    public static final String CONTRAPROPOSTA_RECUSADA = "CONTRAPROPOSTA_RECUSADA";
    public static final String CONTRAPROPOSTA_EXPIRADA = "CONTRAPROPOSTA_EXPIRADA";
    public static final String FOTOS_ATENDIMENTO = "FOTOS_ATENDIMENTO";
    public static final String AVALIACAO_RESPONDIDA = "AVALIACAO_RESPONDIDA";
    public static final String RECORRENTE_LOJA = "RECORRENTE_LOJA";
    public static final String RECORRENTE_CRIADO = "RECORRENTE_CRIADO";
    public static final String RECORRENCIA_PAUSADA = "RECORRENCIA_PAUSADA";

    private static final int MAX_TEXTO = 300;

    private final JdbcTemplate db;

    public NotificacaoService(JdbcTemplate db) { this.db = db; }

    /** Grava um aviso para um usuário. Roda dentro da transação de quem chamou: se a ação falhar, o aviso some junto. */
    public void avisar(long userId, String tipo, String texto, String link) {
        String t = texto.length() > MAX_TEXTO ? texto.substring(0, MAX_TEXTO - 1) + "…" : texto;
        db.update("INSERT INTO notificacoes(user_id, notif_tipo, notif_texto, notif_link) VALUES (?, ?, ?, ?)", userId, tipo, t, link);
    }

    /** Como avisar, mas não repete o mesmo aviso (tipo + link) para o usuário dentro do intervalo indicado. Evita uma enxurrada ao enviar várias fotos seguidas. */
    public void avisarSemRepetir(long userId, String tipo, String texto, String link, int minutos) {
        Boolean recente = db.queryForObject("SELECT EXISTS (SELECT 1 FROM notificacoes WHERE user_id = ? AND notif_tipo = ? AND notif_link IS NOT DISTINCT FROM ? AND notif_datacri > now() - make_interval(mins => ?))",
                Boolean.class, userId, tipo, link, minutos);
        if (!Boolean.TRUE.equals(recente)) avisar(userId, tipo, texto, link);
    }

    /** Os 50 avisos mais recentes da conta. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listar() {
        return db.query("""
            SELECT notif_id, notif_tipo, notif_texto, notif_link, notif_datacri, notif_lida
            FROM notificacoes WHERE user_id = ? ORDER BY notif_id DESC LIMIT 50""",
                (rs, n) -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", rs.getLong(1));
                    m.put("tipo", rs.getString(2));
                    m.put("texto", rs.getString(3));
                    m.put("link", rs.getString(4));
                    m.put("data", rs.getTimestamp(5).toInstant().toString());
                    m.put("lida", rs.getTimestamp(6) != null);
                    return m;
                }, uid());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> naoLidas() {
        Long total = db.queryForObject("SELECT count(*) FROM notificacoes WHERE user_id = ? AND notif_lida IS NULL", Long.class, uid());
        return Map.of("total", total == null ? 0 : total);
    }

    @Transactional
    public void marcarLida(Long id) {
        int n = db.update("UPDATE notificacoes SET notif_lida = coalesce(notif_lida, now()) WHERE notif_id = ? AND user_id = ?", id, uid());
        if (n == 0) throw new NotFoundException("Notificação não encontrada.");
    }

    @Transactional
    public void marcarTodas() {
        db.update("UPDATE notificacoes SET notif_lida = now() WHERE user_id = ? AND notif_lida IS NULL", uid());
    }

    private Long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
}
