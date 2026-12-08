package com.petnet.petnet.Foto.service;

import com.petnet.petnet.Exception.ForbiddenException;
import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.security.SecurityUtils;
import jakarta.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Fotos de pets e de usuários guardadas no PostgreSQL (bytea).
 * O navegador já envia a imagem reduzida (até 512 px); aqui conferimos dono, tamanho e formato real.
 */
@Service
public class FotoService {

    public static final int TAMANHO_MAXIMO = 5 * 1024 * 1024;

    /** Foto pronta para devolver ao navegador. */
    public record Foto(String tipo, byte[] dados, long versao) {}

    private final JdbcTemplate db;

    public FotoService(JdbcTemplate db) { this.db = db; }

    /** As tabelas são criadas na subida da aplicação (o ddl-auto não cria tabelas sem entidade). */
    @PostConstruct
    void criarTabelas() {
        db.execute("""
            CREATE TABLE IF NOT EXISTS pet_fotos (
              pet_id bigint PRIMARY KEY REFERENCES pets(pet_id) ON DELETE CASCADE,
              foto_tipo varchar(20) NOT NULL,
              foto_dados bytea NOT NULL,
              foto_atualizada timestamptz NOT NULL DEFAULT now()
            )""");
        db.execute("""
            CREATE TABLE IF NOT EXISTS usuario_fotos (
              user_id bigint PRIMARY KEY REFERENCES usuarios(user_id) ON DELETE CASCADE,
              foto_tipo varchar(20) NOT NULL,
              foto_dados bytea NOT NULL,
              foto_atualizada timestamptz NOT NULL DEFAULT now()
            )""");
    }

    /** Versões (data da última troca) das fotos da conta: usadas pelo front para saber o que carregar e para o cache. */
    public Map<String, Object> resumo() {
        Long uid = uid();
        Map<String, Object> pets = new HashMap<>();
        db.query("SELECT f.pet_id, f.foto_atualizada FROM pet_fotos f JOIN pets p ON p.pet_id = f.pet_id WHERE p.user_tutor_id = ?",
                rs -> { pets.put(String.valueOf(rs.getLong(1)), rs.getTimestamp(2).getTime()); }, uid);
        List<Long> usuario = db.query("SELECT foto_atualizada FROM usuario_fotos WHERE user_id = ?",
                (rs, n) -> rs.getTimestamp(1).getTime(), uid);
        Map<String, Object> r = new HashMap<>();
        r.put("usuario", usuario.isEmpty() ? null : usuario.get(0));
        r.put("pets", pets);
        return r;
    }

    // ---------- Pets ----------
    @Transactional
    public long salvarPet(Long petId, byte[] dados) {
        exigirDonoDoPet(petId);
        String tipo = validar(dados);
        Timestamp agora = new Timestamp(System.currentTimeMillis());
        db.update("""
            INSERT INTO pet_fotos (pet_id, foto_tipo, foto_dados, foto_atualizada) VALUES (?, ?, ?, ?)
            ON CONFLICT (pet_id) DO UPDATE SET foto_tipo = EXCLUDED.foto_tipo, foto_dados = EXCLUDED.foto_dados, foto_atualizada = EXCLUDED.foto_atualizada""",
                petId, tipo, dados, agora);
        return agora.getTime();
    }

    public Foto fotoPet(Long petId) {
        exigirDonoDoPet(petId);
        return buscar("SELECT foto_tipo, foto_dados, foto_atualizada FROM pet_fotos WHERE pet_id = ?", petId);
    }

    @Transactional
    public void removerPet(Long petId) {
        exigirDonoDoPet(petId);
        db.update("DELETE FROM pet_fotos WHERE pet_id = ?", petId);
    }

    // ---------- Usuário (sempre a conta autenticada) ----------
    @Transactional
    public long salvarUsuario(byte[] dados) {
        String tipo = validar(dados);
        Timestamp agora = new Timestamp(System.currentTimeMillis());
        db.update("""
            INSERT INTO usuario_fotos (user_id, foto_tipo, foto_dados, foto_atualizada) VALUES (?, ?, ?, ?)
            ON CONFLICT (user_id) DO UPDATE SET foto_tipo = EXCLUDED.foto_tipo, foto_dados = EXCLUDED.foto_dados, foto_atualizada = EXCLUDED.foto_atualizada""",
                uid(), tipo, dados, agora);
        return agora.getTime();
    }

    public Foto fotoUsuario() {
        return buscar("SELECT foto_tipo, foto_dados, foto_atualizada FROM usuario_fotos WHERE user_id = ?", uid());
    }

    @Transactional
    public void removerUsuario() {
        db.update("DELETE FROM usuario_fotos WHERE user_id = ?", uid());
    }

    // ---------- Apoio ----------
    private Foto buscar(String sql, Long id) {
        List<Foto> r = db.query(sql, (rs, n) -> new Foto(rs.getString(1), rs.getBytes(2), rs.getTimestamp(3).getTime()), id);
        if (r.isEmpty()) throw new NotFoundException("Nenhuma foto cadastrada.");
        return r.get(0);
    }

    private void exigirDonoDoPet(Long petId) {
        List<Long> dono = db.query("SELECT user_tutor_id FROM pets WHERE pet_id = ?", (rs, n) -> rs.getLong(1), petId);
        if (dono.isEmpty()) throw new NotFoundException("Pet não encontrado.");
        if (!uid().equals(dono.get(0))) throw new ForbiddenException("Pet de outro tutor.");
    }

    /** Confere tamanho e o formato pelos primeiros bytes do arquivo (não confia no Content-Type enviado). */
    public static String validar(byte[] d) {
        if (d == null || d.length == 0) throw new RulesException("Escolha uma imagem.");
        if (d.length > TAMANHO_MAXIMO) throw new RulesException("A foto deve ter no máximo 5 MB.");
        if (d.length > 3 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (d.length > 8 && (d[0] & 0xFF) == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G') return "image/png";
        if (d.length > 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F' && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P') return "image/webp";
        throw new RulesException("Formato não aceito. Use JPG, PNG ou WebP.");
    }

    private Long uid() { return SecurityUtils.getAuthenticatedUser().getId(); }
}
