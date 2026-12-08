package com.petnet.petnet.User.model;
import jakarta.persistence.*;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Date;
import java.util.List;

@Entity
@Table(name = "usuarios")
public class User implements UserDetails {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    private Long id;

    @Column(name = "user_nome", nullable = false, length = 255)
    private String nome;

    @Column(name = "user_email", nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "user_senha", nullable = false, length = 255)
    private String senha;

    @Column(name = "user_telefone", nullable = false, unique = true, length = 255)
    private String phone;

    @Column(name = "user_endereco", nullable = false, length = 255)
    private String endereco;

    @Column(name = "user_datacri", nullable = false)
    private Date datacri;

    /** Modo preferido no app: TUTOR ou PET_SHOP. Escolhido no cadastro e trocado pelo menu da conta. */
    @Column(name = "user_perfil", nullable = false, length = 10)
    private String perfil = "TUTOR";

    /** Dono de pelo menos um pet shop. Calculado a cada requisição (não fica gravado). */
    @Transient
    private boolean lojista;

    public User() {}

    public String getPerfil() { return perfil; }
    public void setPerfil(String perfil) { this.perfil = perfil; }
    @JsonIgnore public boolean isLojista() { return lojista; }
    @JsonIgnore public void setLojista(boolean lojista) { this.lojista = lojista; }

    /** Papéis da conta, para o front decidir o que mostrar: todos são TUTOR; quem tem pet shop também é LOJISTA. */
    @JsonProperty(value = "papeis", access = JsonProperty.Access.READ_ONLY)
    public List<String> getPapeis() { return lojista ? List.of("TUTOR", "LOJISTA") : List.of("TUTOR"); }

    @Override
    @JsonIgnore
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return getPapeis().stream().map(p -> new SimpleGrantedAuthority("ROLE_" + p)).toList();
    }

    @Override
    @JsonIgnore
    public String getPassword() {
        return this.senha;
    }

    @Override
    public String getUsername() {
        return this.email;
    }

    @Override
    public boolean isAccountNonExpired() { return true; }

    @Override
    public boolean isAccountNonLocked() { return true; }

    @Override
    public boolean isCredentialsNonExpired() { return true; }

    @Override
    public boolean isEnabled() { return true; }

    // Construtor Completo
    public User(String nome, String email, String senha, String phone, String endereco, Date datacri) {
        this.nome = nome;
        this.email = email;
        this.senha = senha;
        this.phone = phone;
        this.endereco= endereco;
        this.datacri=datacri;
    }

    // Getters e Setters
    public Long getId() {
        return id;
    }
    public void setId(Long id) {
        this.id = id;
    }

    public String getNome() {
        return nome;
    }
    public void setNome(String nome) {
        this.nome = nome;
    }

    public String getEmail() {
        return email;
    }
    public void setEmail(String email) {
        this.email = email;
    }

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    public String getSenha() {
        return senha;
    }
    public void setSenha(String senha) {
        this.senha = senha;
    }

    public String getPhone() {
        return phone;
    }
    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getEndereco() {
        return endereco;
    }
    public void setEndereco(String endereco) {
        this.endereco = endereco;
    }

    public Date getDatacri() {
        return datacri;
    }
    public void setDatacri(Date datacri) {
        this.datacri = datacri;
    }
}
