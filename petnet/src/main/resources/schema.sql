-- =====================================================================
-- PetNet - estrutura do banco (PostgreSQL)
--
-- Roda sozinho a cada inicialização do Spring (spring.sql.init.mode=always),
-- antes do Hibernate. Pode rodar quantas vezes quiser: só cria o que falta
-- e nunca apaga nem altera dados existentes.
--
-- Para rodar à mão:  psql -U postgres -d petnetdev -f schema.sql
-- =====================================================================

-- ---------- Contas ----------
CREATE TABLE IF NOT EXISTS usuarios (
    user_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_nome      varchar(255) NOT NULL,
    user_email     varchar(255) NOT NULL UNIQUE,
    user_senha     varchar(255) NOT NULL,           -- hash BCrypt
    user_telefone  varchar(255) NOT NULL UNIQUE,    -- só dígitos, com DDD
    user_endereco  varchar(255) NOT NULL,
    user_datacri   timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------- Serviços oferecidos na plataforma ----------
CREATE TABLE IF NOT EXISTS servicos (
    serv_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    serv_nome  varchar(100) NOT NULL
);

-- ---------- Pets ----------
CREATE TABLE IF NOT EXISTS pets (
    pet_id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_tutor_id            bigint NOT NULL REFERENCES usuarios(user_id) ON DELETE CASCADE,
    pet_nome                 varchar(255) NOT NULL,
    pet_observacoes_medicas  text,
    pet_peso                 double precision NOT NULL,
    pet_datanasc             date,
    pet_especie              varchar(255) NOT NULL,
    pet_raca                 varchar(255) NOT NULL
);

-- ---------- Pet shops e os serviços de cada um ----------
CREATE TABLE IF NOT EXISTS pet_shops (
    shop_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shop_nome       varchar(100) NOT NULL,
    shop_cnpj       varchar(14) NOT NULL UNIQUE,
    shop_dono_id    bigint NOT NULL REFERENCES usuarios(user_id),
    shop_datacri    timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    shop_telefone   varchar(20) NOT NULL,
    shop_avaliacao  double precision DEFAULT 0.0,   -- média das notas, recalculada a cada avaliação
    shop_endereco   varchar(255),
    shop_cidade     varchar(255),
    shop_cep        varchar(255),
    shop_estado     varchar(255)
);

CREATE TABLE IF NOT EXISTS shop_servicos (
    shopserv_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shop_id         bigint NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    servico_id      bigint NOT NULL REFERENCES servicos(serv_id),
    shopserv_desc   varchar(255) NOT NULL,
    shopserv_ativo  boolean NOT NULL DEFAULT true
);

-- ---------- Pedidos: cada pedido tem vários itens (pet + serviço) ----------
CREATE TABLE IF NOT EXISTS pedidos (
    pedi_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_tutor_id     bigint NOT NULL REFERENCES usuarios(user_id),
    pet_id            bigint REFERENCES pets(pet_id),        -- primeiro item (compatibilidade)
    serv_id           bigint REFERENCES servicos(serv_id),   -- primeiro item (compatibilidade)
    pedi_status       varchar(255) NOT NULL DEFAULT 'ABERTO'
                      CHECK (pedi_status IN ('ABERTO', 'EM_ANDAMENTO', 'CONCLUIDO', 'CANCELADO')),
    pedi_datacri      timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pedi_agendamento  timestamp,
    pedi_observacoes  varchar(200)
);

CREATE TABLE IF NOT EXISTS pet_itens (
    petitens_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedi_id      bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
    pet_id       bigint NOT NULL REFERENCES pets(pet_id),
    serv_id      bigint NOT NULL REFERENCES servicos(serv_id),
    concluido    boolean NOT NULL DEFAULT false
);

-- ---------- Propostas (ofertas) e avaliação ----------
-- Os dados da loja são copiados na proposta para o histórico não mudar se a loja for editada.
CREATE TABLE IF NOT EXISTS ofertas (
    ofer_id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    shop_id             bigint NOT NULL REFERENCES pet_shops(shop_id),
    pedi_id             bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
    ofer_desc           varchar(255) NOT NULL,
    ofer_status         boolean NOT NULL DEFAULT true,    -- true = aguardando decisão do tutor
    ofer_datacri        timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ofer_aceita         boolean NOT NULL DEFAULT false,
    ofer_ava_nota       double precision,                 -- 1 a 5
    ofer_ava_desc       varchar(300),
    ofer_shop_nome      varchar(100),
    ofer_shop_endereco  varchar(255),
    ofer_shop_cidade    varchar(255),
    ofer_shop_estado    varchar(255),
    ofer_shop_cep       varchar(255)
);

-- ---------- Lojas chamadas pelo cliente no catálogo ----------
CREATE TABLE IF NOT EXISTS pedido_contatos (
    contato_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedi_id          bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
    shop_id          bigint NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    contato_datacri  timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT petnet_contato_unico UNIQUE (pedi_id, shop_id)
);

-- ---------- Mensagens enviadas em "Ajuda e contato" ----------
CREATE TABLE IF NOT EXISTS petnet_contatos (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES usuarios(user_id),
    assunto    varchar(50) NOT NULL,
    mensagem   varchar(600) NOT NULL,
    criado_em  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------- Fotos (uma por pet e uma por usuário) ----------
CREATE TABLE IF NOT EXISTS pet_fotos (
    pet_id           bigint PRIMARY KEY REFERENCES pets(pet_id) ON DELETE CASCADE,
    foto_tipo        varchar(20) NOT NULL,
    foto_dados       bytea NOT NULL,
    foto_atualizada  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuario_fotos (
    user_id          bigint PRIMARY KEY REFERENCES usuarios(user_id) ON DELETE CASCADE,
    foto_tipo        varchar(20) NOT NULL,
    foto_dados       bytea NOT NULL,
    foto_atualizada  timestamptz NOT NULL DEFAULT now()
);

-- ---------- Chat: uma conversa por pedido e loja ----------
CREATE TABLE IF NOT EXISTS conversas (
    conv_id       bigserial PRIMARY KEY,
    pedi_id       bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
    shop_id       bigint NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    conv_datacri  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (pedi_id, shop_id)
);

CREATE TABLE IF NOT EXISTS mensagens (
    msg_id       bigserial PRIMARY KEY,
    conv_id      bigint NOT NULL REFERENCES conversas(conv_id) ON DELETE CASCADE,
    autor_id     bigint NOT NULL REFERENCES usuarios(user_id) ON DELETE CASCADE,
    msg_texto    varchar(1000) NOT NULL,
    msg_datacri  timestamptz NOT NULL DEFAULT now(),
    msg_lida     timestamptz
);

-- ---------- Central de notificações (o sino) ----------
CREATE TABLE IF NOT EXISTS notificacoes (
    notif_id       bigserial PRIMARY KEY,
    user_id        bigint NOT NULL REFERENCES usuarios(user_id) ON DELETE CASCADE,
    notif_tipo     varchar(40) NOT NULL,      -- ex.: NOVA_PROPOSTA, PROPOSTA_ACEITA
    notif_texto    varchar(300) NOT NULL,
    notif_link     varchar(300),              -- página do site que o aviso abre
    notif_datacri  timestamptz NOT NULL DEFAULT now(),
    notif_lida     timestamptz
);

-- ---------- Proposta completa: valor, horário, leva e traz e contraproposta ----------
-- Colunas acrescentadas depois; ADD COLUMN IF NOT EXISTS mantém o script seguro para bancos já existentes.
ALTER TABLE pet_shops ADD COLUMN IF NOT EXISTS shop_leva_traz  boolean NOT NULL DEFAULT false;
ALTER TABLE pet_shops ADD COLUMN IF NOT EXISTS shop_taxa_leva  numeric(8,2);            -- taxa fixa do leva e traz
ALTER TABLE pedidos   ADD COLUMN IF NOT EXISTS pedi_leva_traz  boolean NOT NULL DEFAULT false;
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_valor       numeric(10,2);          -- valor dos serviços (propostas antigas: nulo = "a combinar")
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_horario     timestamp;              -- data e hora confirmadas pela loja
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_taxa_leva   numeric(8,2);           -- taxa de leva e traz copiada da loja
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_contra_valor numeric(10,2);         -- valor pedido pelo tutor na contraproposta
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_contra_data  timestamptz;           -- quando a contraproposta foi feita (vale 48 h)
-- Estado da negociação: nulo (sem contraproposta), PENDENTE, ACEITA, RECUSADA (loja manteve o valor) ou EXPIRADA (48 h sem resposta)
ALTER TABLE ofertas   ADD COLUMN IF NOT EXISTS ofer_negociacao  varchar(20);

-- ---------- Imagens no chat e fotos do atendimento ----------
-- Imagem anexada a uma mensagem do chat (a mensagem pode ter texto vazio). Até 20 por conversa.
CREATE TABLE IF NOT EXISTS mensagem_imagens (
    msg_id     bigint PRIMARY KEY REFERENCES mensagens(msg_id) ON DELETE CASCADE,
    img_tipo   varchar(20) NOT NULL,
    img_dados  bytea NOT NULL
);

-- Fotos de "como ficou" enviadas pelo pet shop escolhido. Até 6 por pedido.
CREATE TABLE IF NOT EXISTS pedido_fotos (
    foto_id       bigserial PRIMARY KEY,
    pedi_id       bigint NOT NULL REFERENCES pedidos(pedi_id) ON DELETE CASCADE,
    shop_id       bigint NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    foto_tipo     varchar(20) NOT NULL,
    foto_dados    bytea NOT NULL,
    foto_datacri  timestamptz NOT NULL DEFAULT now()
);

-- ---------- Avaliações nos dois sentidos ----------
-- Data de conclusão do pedido: a avaliação (do tutor e da loja) fica aberta por 30 dias a partir dela.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pedi_concluido_em timestamptz;
-- Pedidos concluídos antes desta coluna existir ganham a data de hoje (e, com ela, 30 dias para avaliar).
UPDATE pedidos SET pedi_concluido_em = now() WHERE pedi_status = 'CONCLUIDO' AND pedi_concluido_em IS NULL;
ALTER TABLE ofertas ADD COLUMN IF NOT EXISTS ofer_ava_data       timestamptz;   -- quando o tutor avaliou a loja
ALTER TABLE ofertas ADD COLUMN IF NOT EXISTS ofer_resposta       varchar(500);  -- resposta pública da loja à avaliação
ALTER TABLE ofertas ADD COLUMN IF NOT EXISTS ofer_resposta_data  timestamptz;
-- Nota que a loja dá ao tutor (1 a 5). Os pet shops veem só a média e a quantidade; o tutor vê só a própria média.
ALTER TABLE ofertas ADD COLUMN IF NOT EXISTS ofer_tutor_nota     smallint CHECK (ofer_tutor_nota BETWEEN 1 AND 5);
ALTER TABLE ofertas ADD COLUMN IF NOT EXISTS ofer_tutor_data     timestamptz;

-- ---------- Página pública da loja ----------
ALTER TABLE pet_shops ADD COLUMN IF NOT EXISTS shop_descricao varchar(500);   -- texto de apresentação
ALTER TABLE pet_shops ADD COLUMN IF NOT EXISTS shop_instagram varchar(30);    -- usuário, sem o @
-- Horário de funcionamento: um intervalo por dia (0 = domingo … 6 = sábado). Dia sem linha = fechado.
CREATE TABLE IF NOT EXISTS shop_horarios (
    shop_id  bigint   NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    dia      smallint NOT NULL CHECK (dia BETWEEN 0 AND 6),
    abre     time     NOT NULL,
    fecha    time     NOT NULL,
    PRIMARY KEY (shop_id, dia),
    CHECK (abre < fecha)
);

-- ---------- Perfil da conta ----------
-- Uma conta só: todo usuário é tutor e ganha o papel de lojista ao cadastrar um pet shop.
-- user_perfil guarda o modo em que a pessoa prefere usar o app (escolhido no cadastro e trocado pelo menu).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS user_perfil varchar(10) NOT NULL DEFAULT 'TUTOR' CHECK (user_perfil IN ('TUTOR', 'PET_SHOP'));

-- ---------- Pedido recorrente com o mesmo pet shop ----------
-- Criada a partir de um pedido concluído. Uma tarefa do servidor cria o próximo pedido alguns dias antes de proxima_data,
-- com os mesmos pets e serviços, exclusivo para a loja por 48 h; depois ele abre para todas.
CREATE TABLE IF NOT EXISTS pedido_recorrencias (
    rec_id          bigserial PRIMARY KEY,
    user_tutor_id   bigint   NOT NULL REFERENCES usuarios(user_id) ON DELETE CASCADE,
    shop_id         bigint   NOT NULL REFERENCES pet_shops(shop_id) ON DELETE CASCADE,
    pedi_origem_id  bigint   NOT NULL UNIQUE REFERENCES pedidos(pedi_id) ON DELETE CASCADE,  -- pedido usado como modelo
    semanas         smallint NOT NULL CHECK (semanas BETWEEN 1 AND 4),
    proxima_data    timestamp NOT NULL,           -- data e hora do próximo atendimento (horário de São Paulo)
    ativa           boolean  NOT NULL DEFAULT true,
    rec_datacri     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pedi_recorrencia_id  bigint REFERENCES pedido_recorrencias(rec_id) ON DELETE SET NULL;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pedi_exclusivo_shop  bigint REFERENCES pet_shops(shop_id) ON DELETE SET NULL;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pedi_exclusivo_ate   timestamptz;   -- até quando só a loja da recorrência vê o pedido

-- ---------- Índices ----------
CREATE INDEX IF NOT EXISTS petnet_recorrencias_proximas ON pedido_recorrencias (proxima_data) WHERE ativa;
CREATE INDEX IF NOT EXISTS petnet_ofertas_avaliadas ON ofertas (shop_id, ofer_ava_data DESC) WHERE ofer_ava_nota IS NOT NULL;
CREATE INDEX IF NOT EXISTS pedido_fotos_pedido_idx ON pedido_fotos (pedi_id, foto_id);
CREATE INDEX IF NOT EXISTS notificacoes_usuario_idx    ON notificacoes (user_id, notif_id DESC);
CREATE INDEX IF NOT EXISTS notificacoes_nao_lidas_idx  ON notificacoes (user_id) WHERE notif_lida IS NULL;
CREATE INDEX IF NOT EXISTS petnet_pedidos_tutor     ON pedidos (user_tutor_id);
CREATE INDEX IF NOT EXISTS petnet_itens_pedido      ON pet_itens (pedi_id);
CREATE INDEX IF NOT EXISTS petnet_ofertas_shop      ON ofertas (shop_id, pedi_id);
CREATE UNIQUE INDEX IF NOT EXISTS petnet_uma_oferta_aceita ON ofertas (pedi_id) WHERE ofer_aceita = true;
CREATE INDEX IF NOT EXISTS petnet_contatos_shop     ON pedido_contatos (shop_id);
CREATE INDEX IF NOT EXISTS petnet_shop_servicos     ON shop_servicos (shop_id, servico_id);
CREATE INDEX IF NOT EXISTS mensagens_conv_idx       ON mensagens (conv_id, msg_id);
CREATE INDEX IF NOT EXISTS mensagens_nao_lidas_idx  ON mensagens (conv_id) WHERE msg_lida IS NULL;

-- ---------- Dados iniciais: serviços (só insere os que ainda não existem) ----------
INSERT INTO servicos (serv_nome)
SELECT nome FROM (VALUES (1, 'Banho'), (2, 'Tosa'), (3, 'Passeio'), (4, 'Hospedagem'), (5, 'Veterinário 24h'), (6, 'Pet Sitter'), (7, 'Creche')) AS s(ordem, nome)
WHERE NOT EXISTS (SELECT 1 FROM servicos x WHERE lower(x.serv_nome) = lower(s.nome))
ORDER BY ordem;
