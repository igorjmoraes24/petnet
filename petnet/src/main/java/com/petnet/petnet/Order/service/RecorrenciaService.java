package com.petnet.petnet.Order.service;

import com.petnet.petnet.Exception.ForbiddenException;
import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.Notificacao.service.NotificacaoService;
import com.petnet.petnet.security.SecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Pedido recorrente com o mesmo pet shop.
 * O tutor ativa a repetição num pedido concluído (a cada 1 a 4 semanas). Uma tarefa do servidor cria o próximo
 * pedido {@value #DIAS_ANTES} dias antes da data, com os mesmos pets e serviços. Por {@value #HORAS_EXCLUSIVO} h
 * só a loja da recorrência vê o pedido; depois ele abre para todas as lojas, como um pedido normal.
 */
@Service
public class RecorrenciaService {
    public static final int DIAS_ANTES = 3;
    public static final int HORAS_EXCLUSIVO = 48;
    private static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM 'às' HH:mm");
    private static final Logger log = LoggerFactory.getLogger(RecorrenciaService.class);

    private final JdbcTemplate db;
    private final NotificacaoService avisos;
    private final TransactionTemplate tx;

    public RecorrenciaService(JdbcTemplate db, NotificacaoService avisos, TransactionTemplate tx) {
        this.db = db; this.avisos = avisos; this.tx = tx;
    }

    public record Repetir(Integer semanas) {}

    private long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
    private static long num(Map<String, Object> m, String k) { return ((Number) m.get(k)).longValue(); }
    private static void exigir(boolean ok, String msg) { if (!ok) throw new RulesException(msg); }
    private static LocalDateTime agora() { return LocalDateTime.now(SP).withSecond(0).withNano(0); }
    private static LocalDateTime data(Object v) { return v == null ? null : ((Timestamp) v).toLocalDateTime(); }

    /** Próxima data a partir de uma base, pulando para frente até ficar a pelo menos 1 dia de agora. */
    private static LocalDateTime proxima(LocalDateTime base, int semanas) {
        LocalDateTime p = base.plusWeeks(semanas), limite = agora().plusDays(1);
        while (p.isBefore(limite)) p = p.plusWeeks(semanas);
        return p;
    }

    private Map<String, Object> rec(Long recId, boolean travar) {
        var r = db.queryForList("SELECT * FROM pedido_recorrencias WHERE rec_id = ?" + (travar ? " FOR UPDATE" : ""), recId);
        if (r.isEmpty()) throw new NotFoundException("Repetição não encontrada.");
        if (num(r.get(0), "user_tutor_id") != uid()) throw new ForbiddenException("Esta repetição é de outra conta.");
        return r.get(0);
    }

    /**
     * Ativa (ou altera) a repetição de um pedido concluído. Se o pedido já veio de uma repetição,
     * altera essa mesma repetição em vez de criar outra.
     */
    @Transactional
    public Map<String, Object> repetir(Long pedidoId, Repetir req) {
        Integer semanas = req == null ? null : req.semanas();
        exigir(semanas != null && semanas >= 1 && semanas <= 4, "Escolha repetir a cada 1, 2, 3 ou 4 semanas.");
        var linhas = db.queryForList("""
            SELECT p.pedi_id, p.user_tutor_id, p.pedi_status, p.pedi_agendamento, p.pedi_concluido_em, p.pedi_recorrencia_id,
                   o.shop_id, o.ofer_horario
              FROM pedidos p LEFT JOIN ofertas o ON o.pedi_id = p.pedi_id AND o.ofer_aceita
             WHERE p.pedi_id = ? FOR UPDATE OF p""", pedidoId);
        if (linhas.isEmpty()) throw new NotFoundException("Pedido não encontrado.");
        var p = linhas.get(0);
        if (num(p, "user_tutor_id") != uid()) throw new ForbiddenException("Este pedido é de outra conta.");
        exigir("CONCLUIDO".equals(p.get("pedi_status")) && p.get("shop_id") != null, "Só é possível repetir um pedido já concluído.");
        exigir(db.queryForObject("SELECT count(*) FROM pet_shops WHERE shop_id = ?", Long.class, num(p, "shop_id")) > 0, "Este pet shop não existe mais.");

        // Base: horário confirmado pela loja; senão, a data pedida; senão, o dia da conclusão às 9h.
        LocalDateTime base = Optional.ofNullable(data(p.get("ofer_horario")))
                .or(() -> Optional.ofNullable(data(p.get("pedi_agendamento"))))
                .orElseGet(() -> ((Timestamp) p.get("pedi_concluido_em")).toInstant().atZone(SP).toLocalDate().atTime(LocalTime.of(9, 0)));
        LocalDateTime prox = proxima(base, semanas);

        Long recId = p.get("pedi_recorrencia_id") == null ? null : num(p, "pedi_recorrencia_id");
        if (recId == null) recId = db.query("SELECT rec_id FROM pedido_recorrencias WHERE pedi_origem_id = ?", rs -> rs.next() ? rs.getLong(1) : null, pedidoId);
        if (recId != null) {
            rec(recId, true);
            db.update("UPDATE pedido_recorrencias SET semanas = ?, proxima_data = ?, ativa = true WHERE rec_id = ?", semanas, Timestamp.valueOf(prox), recId);
        } else {
            recId = db.queryForObject("INSERT INTO pedido_recorrencias (user_tutor_id, shop_id, pedi_origem_id, semanas, proxima_data) VALUES (?, ?, ?, ?, ?) RETURNING rec_id",
                    Long.class, uid(), num(p, "shop_id"), pedidoId, semanas, Timestamp.valueOf(prox));
        }
        return resumo(recId);
    }

    @Transactional
    public Map<String, Object> pausar(Long recId) {
        rec(recId, true);
        db.update("UPDATE pedido_recorrencias SET ativa = false WHERE rec_id = ?", recId);
        return resumo(recId);
    }

    /** Retoma a repetição; se a data já passou, segue para a próxima data futura. */
    @Transactional
    public Map<String, Object> retomar(Long recId) {
        var r = rec(recId, true);
        LocalDateTime prox = data(r.get("proxima_data"));
        int semanas = ((Number) r.get("semanas")).intValue();
        if (prox.isBefore(agora().plusDays(1))) prox = proxima(prox, semanas);
        db.update("UPDATE pedido_recorrencias SET ativa = true, proxima_data = ? WHERE rec_id = ?", Timestamp.valueOf(prox), recId);
        return resumo(recId);
    }

    /** Encerra a repetição. Os pedidos já criados continuam como estão. */
    @Transactional
    public void cancelar(Long recId) {
        rec(recId, true);
        db.update("DELETE FROM pedido_recorrencias WHERE rec_id = ?", recId);
    }

    /** Resumo usado nas telas: loja, frequência, próxima data e se está ativa. */
    public Map<String, Object> resumo(Long recId) {
        var r = db.queryForMap("""
            SELECT r.rec_id, r.semanas, r.proxima_data, r.ativa, r.pedi_origem_id, r.shop_id, l.shop_nome
              FROM pedido_recorrencias r JOIN pet_shops l ON l.shop_id = r.shop_id WHERE r.rec_id = ?""", recId);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", num(r, "rec_id"));
        m.put("semanas", ((Number) r.get("semanas")).intValue());
        m.put("proxima", data(r.get("proxima_data")).toString());
        m.put("criarEm", data(r.get("proxima_data")).minusDays(DIAS_ANTES).toLocalDate().toString());
        m.put("ativa", Boolean.TRUE.equals(r.get("ativa")));
        m.put("origem", num(r, "pedi_origem_id"));
        m.put("shopId", num(r, "shop_id"));
        m.put("loja", r.get("shop_nome"));
        return m;
    }

    /** Repetição ligada a um pedido (como modelo ou criado por ela), se for do usuário logado. */
    public Map<String, Object> doPedido(long pedidoId, Object recDoPedido) {
        Long recId = recDoPedido != null ? ((Number) recDoPedido).longValue()
                : db.query("SELECT rec_id FROM pedido_recorrencias WHERE pedi_origem_id = ?", rs -> rs.next() ? rs.getLong(1) : null, pedidoId);
        if (recId == null) return null;
        var dono = db.query("SELECT user_tutor_id FROM pedido_recorrencias WHERE rec_id = ?", rs -> rs.next() ? rs.getLong(1) : null, recId);
        return dono != null && dono == uid() ? resumo(recId) : null;
    }

    // ---------- Tarefa do servidor ----------

    /** Roda 30 s depois de subir e depois a cada hora (configurável). Cada repetição é tratada na sua própria transação. */
    @Scheduled(initialDelayString = "${petnet.recorrencia.atraso-inicial-ms:30000}", fixedDelayString = "${petnet.recorrencia.intervalo-ms:3600000}")
    public void criarPedidosRecorrentes() {
        List<Long> ids = db.queryForList(
                "SELECT rec_id FROM pedido_recorrencias WHERE ativa AND proxima_data <= (now() AT TIME ZONE 'America/Sao_Paulo') + make_interval(days => ?) ORDER BY proxima_data",
                Long.class, DIAS_ANTES);
        for (Long id : ids) {
            try { tx.executeWithoutResult(s -> gerar(id)); }
            catch (RuntimeException e) { log.warn("Recorrência {}: não foi possível criar o pedido ({})", id, e.getMessage()); }
        }
    }

    private void gerar(Long recId) {
        var linhas = db.queryForList("SELECT * FROM pedido_recorrencias WHERE rec_id = ? AND ativa FOR UPDATE SKIP LOCKED", recId);
        if (linhas.isEmpty()) return;
        var r = linhas.get(0);
        int semanas = ((Number) r.get("semanas")).intValue();
        LocalDateTime quando = data(r.get("proxima_data"));
        if (quando.isAfter(agora().plusDays(DIAS_ANTES))) return; // outra execução já avançou a data
        long tutor = num(r, "user_tutor_id"), shop = num(r, "shop_id"), origem = num(r, "pedi_origem_id");

        // Servidor ficou parado e a data passou: pula para a próxima data futura sem criar pedido atrasado.
        if (quando.isBefore(agora().plusHours(2))) {
            db.update("UPDATE pedido_recorrencias SET proxima_data = ? WHERE rec_id = ?", Timestamp.valueOf(proxima(quando, semanas)), recId);
            return;
        }
        // Um pedido desta repetição ainda está aberto: não empilha outro, só segue para a próxima data.
        boolean temAberto = db.queryForObject("SELECT count(*) FROM pedidos WHERE pedi_recorrencia_id = ? AND pedi_status = 'ABERTO'", Long.class, recId) > 0;
        db.update("UPDATE pedido_recorrencias SET proxima_data = ? WHERE rec_id = ?", Timestamp.valueOf(quando.plusWeeks(semanas)), recId);
        if (temAberto) return;

        // Mesmos pets e serviços do pedido modelo (só pets que ainda existem).
        var itens = db.queryForList("SELECT i.pet_id, i.serv_id FROM pet_itens i JOIN pets p ON p.pet_id = i.pet_id WHERE i.pedi_id = ? AND p.user_tutor_id = ? ORDER BY i.petitens_id", origem, tutor);
        var modelo = db.queryForMap("SELECT pedi_observacoes, pedi_leva_traz FROM pedidos WHERE pedi_id = ?", origem);
        if (itens.isEmpty()) {
            db.update("UPDATE pedido_recorrencias SET ativa = false WHERE rec_id = ?", recId);
            avisos.avisar(tutor, NotificacaoService.RECORRENCIA_PAUSADA, "Sua repetição foi pausada: os pets do pedido #PN-" + origem + " não estão mais cadastrados.", "meus-pedidos.html?pedido=" + origem);
            return;
        }
        var primeiro = itens.get(0);
        Long novo = db.queryForObject("""
            INSERT INTO pedidos (user_tutor_id, pet_id, serv_id, pedi_status, pedi_agendamento, pedi_observacoes, pedi_leva_traz,
                                 pedi_recorrencia_id, pedi_exclusivo_shop, pedi_exclusivo_ate)
            VALUES (?, ?, ?, 'ABERTO', ?, ?, ?, ?, ?, now() + make_interval(hours => ?)) RETURNING pedi_id""", Long.class,
                tutor, primeiro.get("pet_id"), primeiro.get("serv_id"), Timestamp.valueOf(quando), modelo.get("pedi_observacoes"),
                Boolean.TRUE.equals(modelo.get("pedi_leva_traz")), recId, shop, HORAS_EXCLUSIVO);
        for (var i : itens) db.update("INSERT INTO pet_itens (pedi_id, pet_id, serv_id) VALUES (?, ?, ?)", novo, i.get("pet_id"), i.get("serv_id"));

        String servicos = db.queryForObject("SELECT string_agg(DISTINCT s.serv_nome, ', ') FROM pet_itens i JOIN servicos s ON s.serv_id = i.serv_id WHERE i.pedi_id = ?", String.class, novo);
        String pets = db.queryForObject("SELECT string_agg(DISTINCT p.pet_nome, ', ') FROM pet_itens i JOIN pets p ON p.pet_id = i.pet_id WHERE i.pedi_id = ?", String.class, novo);
        var loja = db.queryForMap("SELECT shop_nome, shop_dono_id FROM pet_shops WHERE shop_id = ?", shop);
        String nomeTutor = db.queryForObject("SELECT split_part(user_nome, ' ', 1) FROM usuarios WHERE user_id = ?", String.class, tutor);
        String dia = quando.format(DATA);
        avisos.avisar(num(loja, "shop_dono_id"), NotificacaoService.RECORRENTE_LOJA,
                "Pedido recorrente de " + nomeTutor + ": " + servicos + " para " + pets + ", em " + dia + ". Só você vê este pedido por " + HORAS_EXCLUSIVO + " h.",
                "pedidos-recebidos.html?pedido=" + novo);
        avisos.avisar(tutor, NotificacaoService.RECORRENTE_CRIADO,
                "Seu pedido recorrente com " + loja.get("shop_nome") + " foi criado para " + dia + ". A loja tem " + HORAS_EXCLUSIVO + " h para enviar a proposta; depois, outros pet shops também podem.",
                "meus-pedidos.html?pedido=" + novo);
    }
}
