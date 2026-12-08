package com.petnet.petnet.Foto.service;

import com.petnet.petnet.Exception.ForbiddenException;
import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.Notificacao.service.NotificacaoService;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/**
 * Fotos de "como ficou": o pet shop escolhido envia até 6 fotos por pedido,
 * com o pedido em andamento ou já concluído. Só o tutor e essa loja veem.
 * A tabela "pedido_fotos" é criada pelo schema.sql.
 */
@Service
public class AtendimentoFotoService {

    public static final int MAXIMO_POR_PEDIDO = 6;

    private final JdbcTemplate db;
    private final NotificacaoService avisos;

    public AtendimentoFotoService(JdbcTemplate db, NotificacaoService avisos) {
        this.db = db;
        this.avisos = avisos;
    }

    /** Pedido + loja escolhida (proposta aceita). Sem proposta aceita, não há atendimento para fotografar. */
    private Map<String, Object> atendimento(Long pedidoId, boolean travar) {
        var rows = db.queryForList("""
            SELECT p.pedi_id, p.pedi_status, p.user_tutor_id, l.shop_id, l.shop_nome, l.shop_dono_id
            FROM pedidos p
            LEFT JOIN ofertas o ON o.pedi_id = p.pedi_id AND o.ofer_aceita
            LEFT JOIN pet_shops l ON l.shop_id = o.shop_id
            WHERE p.pedi_id = ?""" + (travar ? " FOR UPDATE OF p" : ""), pedidoId);
        if (rows.isEmpty()) throw new NotFoundException("Pedido não encontrado.");
        return rows.get(0);
    }

    private boolean souLoja(Map<String, Object> a) { return a.get("shop_dono_id") != null && num(a, "shop_dono_id") == uid(); }
    private boolean souTutor(Map<String, Object> a) { return num(a, "user_tutor_id") == uid(); }

    @Transactional
    public Map<String, Object> enviar(Long pedidoId, byte[] dados) {
        var a = atendimento(pedidoId, true);
        if (!souLoja(a)) throw new ForbiddenException("Só o pet shop escolhido pode enviar fotos do atendimento.");
        Object status = a.get("pedi_status");
        if (!"EM_ANDAMENTO".equals(status) && !"CONCLUIDO".equals(status))
            throw new RulesException("As fotos podem ser enviadas com o atendimento em andamento ou concluído.");
        String tipo = FotoService.validar(dados);
        Long total = db.queryForObject("SELECT count(*) FROM pedido_fotos WHERE pedi_id = ?", Long.class, pedidoId);
        if (total != null && total >= MAXIMO_POR_PEDIDO)
            throw new RulesException("Cada pedido pode ter no máximo " + MAXIMO_POR_PEDIDO + " fotos. Remova uma para enviar outra.");
        Long id = db.queryForObject("INSERT INTO pedido_fotos (pedi_id, shop_id, foto_tipo, foto_dados) VALUES (?, ?, ?, ?) RETURNING foto_id",
                Long.class, pedidoId, num(a, "shop_id"), tipo, dados);
        // Um aviso por leva de fotos (não repete em 10 minutos).
        avisos.avisarSemRepetir(num(a, "user_tutor_id"), NotificacaoService.FOTOS_ATENDIMENTO,
                a.get("shop_nome") + " enviou fotos do atendimento do pedido #PN-" + pedidoId + ".",
                "meus-pedidos.html?pedido=" + pedidoId, 10);
        return Map.of("id", id);
    }

    @Transactional(readOnly = true)
    public FotoService.Foto ver(Long pedidoId, Long fotoId) {
        var a = atendimento(pedidoId, false);
        if (!souTutor(a) && !souLoja(a)) throw new ForbiddenException("Você não participa deste atendimento.");
        List<FotoService.Foto> r = db.query("SELECT foto_tipo, foto_dados, foto_datacri FROM pedido_fotos WHERE pedi_id = ? AND foto_id = ?",
                (rs, n) -> new FotoService.Foto(rs.getString(1), rs.getBytes(2), rs.getTimestamp(3).getTime()), pedidoId, fotoId);
        if (r.isEmpty()) throw new NotFoundException("Foto não encontrada.");
        return r.get(0);
    }

    @Transactional
    public void remover(Long pedidoId, Long fotoId) {
        var a = atendimento(pedidoId, true);
        if (!souLoja(a)) throw new ForbiddenException("Só o pet shop que enviou pode remover a foto.");
        if (db.update("DELETE FROM pedido_fotos WHERE pedi_id = ? AND foto_id = ?", pedidoId, fotoId) == 0)
            throw new NotFoundException("Foto não encontrada.");
    }

    /** Ids das fotos do pedido, se quem pede for o tutor ou a loja escolhida; senão, lista vazia. */
    @Transactional(readOnly = true)
    public List<Long> ids(Long pedidoId) {
        return db.queryForList("""
            SELECT f.foto_id FROM pedido_fotos f JOIN pedidos p ON p.pedi_id = f.pedi_id JOIN pet_shops l ON l.shop_id = f.shop_id
            WHERE f.pedi_id = ? AND (p.user_tutor_id = ? OR l.shop_dono_id = ?) ORDER BY f.foto_id""", Long.class, pedidoId, uid(), uid());
    }

    private static long num(Map<String, Object> m, String k) { return ((Number) m.get(k)).longValue(); }

    private long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
}
