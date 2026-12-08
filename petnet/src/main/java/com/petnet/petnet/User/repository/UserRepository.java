package com.petnet.petnet.User.repository;

import com.petnet.petnet.User.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    // Gera SQL: SELECT * FROM usuário WHERE email = ?
    Optional<User> findByEmail(String email);

    /** A conta é dona de pelo menos um pet shop (papel de lojista). */
    @org.springframework.data.jpa.repository.Query(value = "SELECT EXISTS (SELECT 1 FROM pet_shops WHERE shop_dono_id = :id)", nativeQuery = true)
    boolean temPetshop(@org.springframework.data.repository.query.Param("id") Long id);

    // Gera SQL: SELECT * FROM usuário WHERE LOWER(nm_completo) LIKE LOWER('%' || ? || '%')
    List<User> findByNomeContainingIgnoreCase(String nome);
}