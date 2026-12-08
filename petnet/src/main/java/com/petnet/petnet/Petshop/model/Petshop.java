package com.petnet.petnet.Petshop.model;


import jakarta.persistence.*;

import java.util.Date;

@Entity
@Table(name = "pet_shops")
public class Petshop {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "shop_id")
    private Long id;

    @Column(name = "shop_nome",nullable = false, length = 100)
    private String nome;

    @Column(name = "shop_endereco", length = 255)
    private String endereco;

    @Column(name = "shop_cidade", length = 255)
    private String cidade;

    @Column(name = "shop_cep", length = 255)
    private String cep;

    @Column(name = "shop_estado", length = 255)
    private String estado;

    @Column(name = "shop_cnpj",nullable = false, length = 14)
    private String cnpj;

    @Column(name= "shop_dono_id")
    private Long user_id;

    @Column(name= "shop_datacri")
    private Date datacri;

    @Column(name = "shop_telefone", length = 20)
    private String phone;

    @Column(name = "shop_avaliacao")
    private Double avali;

    /** Oferece leva e traz e cobra esta taxa fixa (somada às propostas de pedidos com leva e traz). */
    @Column(name = "shop_leva_traz", nullable = false)
    private boolean levaTraz;

    @Column(name = "shop_taxa_leva", precision = 8, scale = 2)
    private java.math.BigDecimal taxaLeva;

    public boolean isLevaTraz() { return levaTraz; }
    public void setLevaTraz(boolean levaTraz) { this.levaTraz = levaTraz; }
    public java.math.BigDecimal getTaxaLeva() { return taxaLeva; }
    public void setTaxaLeva(java.math.BigDecimal taxaLeva) { this.taxaLeva = taxaLeva; }

    /** Página pública da loja: apresentação (até 500 caracteres) e usuário do Instagram (sem o @). */
    @Column(name = "shop_descricao", length = 500)
    private String descricao;

    @Column(name = "shop_instagram", length = 30)
    private String instagram;

    public String getDescricao() { return descricao; }
    public void setDescricao(String descricao) { this.descricao = descricao; }
    public String getInstagram() { return instagram; }
    public void setInstagram(String instagram) { this.instagram = instagram; }

    /** Horário de funcionamento: dia (0 = domingo … 6 = sábado), abre e fecha em "HH:mm". Dia ausente = fechado. Fica na tabela shop_horarios. */
    public record Horario(Integer dia, String abre, String fecha) {}

    @Transient
    private java.util.List<Horario> horarios;
    public java.util.List<Horario> getHorarios() { return horarios; }
    public void setHorarios(java.util.List<Horario> horarios) { this.horarios = horarios; }

    @Transient
    private java.util.List<Long> tipos;
    public java.util.List<Long> getTipos(){return tipos;}
    public void setTipos(java.util.List<Long> tipos){this.tipos=tipos;}

    public Petshop() {
    }

    public Petshop(Long id, String nome, String endereco, String cidade, String cep, String estado, String cnpj, Long user_id, Date datacri, String phone, Double avali) {
        this.id = id;
        this.nome = nome;
        this.endereco = endereco;
        this.cidade = cidade;
        this.cep = cep;
        this.estado = estado;
        this.cnpj = cnpj;
        this.user_id = user_id;
        this.datacri = datacri;
        this.phone = phone;
        this.avali = avali;
    }

    public String getNome() {
        return nome;
    }
    public void setNome(String nome) {
        this.nome = nome;
    }

    public String getEndereco() {
        return endereco;
    }
    public void setEndereco(String endereco) {
        this.endereco = endereco;
    }

    public String getCidade() {
        return cidade;
    }
    public void setCidade(String cidade) {
        this.cidade = cidade;
    }

    public String getCep() {
        return cep;
    }
    public void setCep(String cep) {
        this.cep = cep;
    }

    public String getEstado() {
        return estado;
    }
    public void setEstado(String estado) {
        this.estado = estado;
    }

    public Long getId() {
        return id;
    }
    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return user_id;
    }
    public void setUserId(Long user_id) {
        this.user_id = user_id;
    }

    public String getCnpj() {
        return cnpj;
    }
    public void setCnpj(String cnpj) {
        this.cnpj = cnpj;
    }

    public Date getDatacri() {
        return datacri;
    }
    public void setDatacri(Date datacri) {
        this.datacri = datacri;
    }

    public String getPhone() {
        return phone;
    }
    public void setPhone(String phone) {
        this.phone = phone;
    }

    public Double getAvali() {
        return avali;
    }
    public void setAvali(Double avali) {
        this.avali = avali;
    }

}