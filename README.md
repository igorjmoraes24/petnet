<p align="center">
  <img src="petnet/src/main/resources/static/img/logo-completo.png" alt="PetNet" width="320">
</p>

<p align="center"><strong>Todos os cuidados, em uma só órbita.</strong></p>

<p align="center">
  <img alt="Java 25" src="https://img.shields.io/badge/Java-25-0A0F2D?logo=openjdk&logoColor=white">
  <img alt="Spring Boot 4.1" src="https://img.shields.io/badge/Spring%20Boot-4.1-7861FF?logo=springboot&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-banco-0A0F2D?logo=postgresql&logoColor=white">
  <img alt="JWT" src="https://img.shields.io/badge/Auth-JWT-F9C74F">
  <img alt="Front em HTML, CSS e JS puro" src="https://img.shields.io/badge/Front-HTML%20%2B%20CSS%20%2B%20JS-7861FF">
</p>

---

O **PetNet** conecta tutores de pets e pet shops. O tutor monta **um pedido com vários pets e serviços** (banho, tosa, passeio, hospedagem…), os pet shops que atendem o pedido inteiro enviam **propostas**, o tutor escolhe uma, a loja conclui o atendimento e o tutor avalia. Toda a conversa acontece **dentro da plataforma**, num chat por pedido.

## Sumário

- [Funcionalidades](#funcionalidades)
- [Como funciona](#como-funciona)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Configuração](#configuração)
- [Publicar online](#publicar-online)
- [Estrutura do projeto](#estrutura-do-projeto)
- [API](#api)
- [Banco de dados](#banco-de-dados)
- [Segurança](#segurança)
- [Identidade visual](#identidade-visual)

## Funcionalidades

Uma conta só serve aos dois lados. No cadastro a pessoa escolhe **"Sou tutor"** ou **"Tenho um pet shop"**, e isso define o modo em que o app abre. Quem tem pet shop troca entre o **modo tutor** e o **modo pet shop** pelo menu da conta: cada modo tem o próprio menu, barra de abas no celular e tela inicial.

**Para o tutor**
- Cadastro de pets com espécie, raça, peso, data de nascimento, informações médicas e **foto**.
- **Novo pedido** com vários pets de uma vez, serviços diferentes para cada um e opção de **leva e traz**.
- **Catálogo de pet shops** com filtros por nome, cidade e serviços. A nota de cada loja abre as **avaliações**: média, quantas de cada nota e os comentários com a resposta da loja. Dá para chamar uma loja direto com um pedido aberto.
- **Página de cada pet shop** (`loja.html?id=…`), aberta pelo nome da loja no catálogo e nas propostas: apresentação, serviços, leva e traz, endereço, Instagram, horário de funcionamento com "aberto agora", avaliações e o botão de chamar no chat.
- **Pedido recorrente** com o mesmo pet shop: num pedido concluído, o tutor escolhe repetir toda semana ou a cada 2, 3 ou 4 semanas. O servidor cria o próximo pedido 3 dias antes da data, com os mesmos pets e serviços. Por 48 h só a loja da repetição vê o pedido; depois ele abre para todas. O tutor pode pausar, retomar ou cancelar a repetição.
- **Propostas** em Meus pedidos, ordenadas pelo menor total: valor, data e hora do atendimento e taxa de leva e traz. Dá para aceitar, recusar, fazer **uma contraproposta** de valor, cancelar o pedido e **avaliar** de 1 a 5 estrelas, até 30 dias depois da conclusão.

**Para o pet shop**
- Cadastro de um ou mais estabelecimentos com os serviços oferecidos, **leva e traz** com taxa fixa (opcional) e o conteúdo da **página da loja**: apresentação, Instagram e horário de funcionamento de cada dia.
- **Pedidos recebidos**: pedidos abertos da região que a loja atende por inteiro. Os pedidos em que o cliente chamou a loja pelo catálogo aparecem destacados no topo.
- **Meus serviços**: conclusão de cada serviço, de um pedido inteiro ou de todos os pendentes de uma vez.
- **Fotos do atendimento**: até 6 fotos de "como ficou" por pedido, que o cliente vê no pedido e recebe aviso no sino.
- **Avaliações**: responde publicamente à avaliação de cada cliente (a resposta aparece no catálogo) e dá uma nota de 1 a 5 ao cliente. Nos pedidos, vê a média que os pet shops deram a cada cliente.

**Para os dois**
- **Chat por pedido** entre tutor e cada pet shop, com **fotos** (até 20 por conversa, com legenda e visualização ampliada), contador de não lidas, "visto" e conversa só para leitura quando o pedido termina.
- **Central de notificações** (o sino no topo): avisos de nova proposta, proposta aceita ou recusada, cliente que chamou pelo catálogo, pedido cancelado ou concluído e nova avaliação. Clicar no aviso abre o pedido.
- O **WhatsApp** de cada lado só aparece depois que a proposta é aceita.
- **Foto de perfil** e de pets, guardadas no PostgreSQL e reduzidas no navegador antes do envio.
- Uma mesma conta pode agir como tutor e como pet shop.
- **Instalável como app (PWA)**: no celular, "Instalar app" (Android) ou "Adicionar à Tela de Início" (iPhone) cria o ícone do PetNet, que abre em tela cheia, com atalhos para Novo pedido, Meus pedidos e Mensagens. Sem internet, mostra uma tela de "sem conexão" em vez do erro do navegador.

## Como funciona

```mermaid
flowchart LR
    A[Tutor cria o pedido] --> B{ABERTO}
    B -->|pet shops enviam propostas<br>e conversam pelo chat| C[Tutor aceita uma proposta]
    B -->|tutor desiste| X[CANCELADO]
    C --> D{EM_ANDAMENTO}
    D -->|loja conclui os serviços| E{CONCLUIDO}
    E --> F[Tutor e loja se avaliam<br>em até 30 dias]
```

- Só lojas que oferecem **todos** os serviços do pedido podem enviar proposta.
- A proposta traz valor e data e hora confirmadas. Em pedidos com leva e traz, só lojas que oferecem o serviço podem propor, e a taxa delas entra no total.
- O tutor pode fazer **uma contraproposta** menor por proposta. A loja tem 48 horas para aceitar ou manter o valor; sem resposta, vale o valor original. Enquanto ela não responde, a proposta não pode ser aceita.
- Aceitar uma proposta encerra as outras. A partir daí, só a loja escolhida continua conversando com o tutor.
- A nota média de cada pet shop é recalculada a cada avaliação e aparece no catálogo.
- Depois da conclusão, tutor e loja têm **30 dias** para se avaliar. A loja pode responder à avaliação (e editar a resposta). O tutor vê só a própria média no perfil, nunca a nota de cada loja.

## Tecnologias

| Camada | Ferramentas |
| --- | --- |
| Backend | Java 25, Spring Boot 4.1 (Web MVC, Security, Data JPA), JdbcTemplate |
| Autenticação | JWT (jjwt 0.12), senhas com BCrypt |
| Banco | PostgreSQL |
| Documentação da API | springdoc-openapi (Swagger UI) |
| Front-end | HTML, CSS e JavaScript puros, servidos pelo próprio Spring, sem build |
| Tipografia e ícones | Poppins hospedada no projeto e ícones de linha em SVG |

## Como rodar

### Pré-requisitos

- **JDK 25**
- **PostgreSQL** rodando localmente (porta padrão 5432)
- Não precisa instalar o Maven: o projeto traz o Maven Wrapper (`mvnw`).

### Passo a passo

1. **Clone o repositório**

   ```bash
   git clone https://github.com/igorjmoraes24/petnet.git
   cd petnet/petnet
   ```

2. **Crie o banco**

   ```sql
   CREATE DATABASE petnetdev;
   ```

   Só isso: as tabelas e os serviços iniciais são criados sozinhos na primeira vez que o app sobe (veja [Banco de dados](#banco-de-dados)).

3. **Informe a senha do PostgreSQL** (veja [Configuração](#configuração))

   ```bash
   # Linux / macOS
   export SPRING_DATASOURCE_PASSWORD=sua_senha
   ```

   ```powershell
   # Windows (PowerShell)
   $env:SPRING_DATASOURCE_PASSWORD = "sua_senha"
   ```

4. **Suba a aplicação**

   ```bash
   ./mvnw spring-boot:run        # Linux / macOS
   .\mvnw.cmd spring-boot:run    # Windows
   ```

5. **Acesse**

   | O quê | Endereço |
   | --- | --- |
   | Site | http://localhost:8080 |
   | Swagger UI | http://localhost:8080/swagger-ui.html |

   Para usar outra porta: `./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=8091`

## Configuração

As configurações ficam em `petnet/src/main/resources/application.properties`. Qualquer uma delas pode ser sobrescrita por variável de ambiente, e é assim que credenciais devem ser passadas fora da sua máquina.

| Propriedade | Variável de ambiente | Padrão |
| --- | --- | --- |
| `server.port` | `PORT` | `8080` |
| `spring.jpa.show-sql` | `SHOW_SQL` | `true` (use `false` online) |
| `spring.datasource.url` | `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/petnetdev` |
| `spring.datasource.username` | `SPRING_DATASOURCE_USERNAME` | `postgres` |
| `spring.datasource.password` | `SPRING_DATASOURCE_PASSWORD` | — |
| `jwt.secret` | `JWT_SECRET` | chave de desenvolvimento |
| `jwt.expiration` | `JWT_EXPIRATION` | `86400000` (24 h) |
| `app.cors.allowed-origins` | `APP_CORS_ALLOWED_ORIGINS` | `http://localhost:5173,3000,4200` |
| `spring.servlet.multipart.max-file-size` | — | `5MB` (fotos) |
| `spring.sql.init.mode` | — | `always` (roda o `schema.sql` ao iniciar) |
| `petnet.recorrencia.intervalo-ms` | `PETNET_RECORRENCIA_INTERVALO_MS` | `3600000` (a tarefa dos pedidos recorrentes roda a cada hora) |

> [!IMPORTANT]
> A chave JWT e a senha do banco que estão no arquivo servem só para desenvolvimento. Em qualquer ambiente público, troque as duas por variáveis de ambiente.

**Front em outro servidor:** se o front rodar fora do Spring (por exemplo `localhost:5173`), o `script.js` aponta automaticamente para `http://localhost:8080/api/`. Essa origem precisa estar em `app.cors.allowed-origins`.

## Publicar online

Para demonstração, gratuito: o app roda no **Render** (com o `Dockerfile` da pasta `petnet/`) e o banco fica no **Neon**, que não expira. O banco gratuito do Render é apagado depois de 30 dias, por isso ele não é usado. As tabelas são criadas sozinhas pelo `schema.sql` na primeira subida, e as fotos ficam no próprio banco.

**1. Banco no Neon** ([neon.com](https://neon.com))
1. Crie uma conta e um projeto (região mais próxima: São Paulo, se houver, ou `US East`).
2. Em **Connect**, copie a connection string. Ela vem neste formato:
   `postgresql://USUARIO:SENHA@HOST/NOME_DO_BANCO?sslmode=require`
3. Separe as partes para usar no Render:
   - `SPRING_DATASOURCE_URL` = `jdbc:postgresql://HOST/NOME_DO_BANCO?sslmode=require`
   - `SPRING_DATASOURCE_USERNAME` = `USUARIO`
   - `SPRING_DATASOURCE_PASSWORD` = `SENHA`

**2. App no Render** ([render.com](https://render.com))
1. Crie uma conta entrando com o GitHub e clique em **New → Web Service**.
2. Escolha o repositório `petnet`.
3. Preencha:
   - **Root Directory**: `petnet`
   - **Language / Runtime**: `Docker`
   - **Instance Type**: `Free`
4. Em **Environment Variables**, adicione:

| Variável | Valor |
| --- | --- |
| `SPRING_DATASOURCE_URL` | a URL `jdbc:` montada no passo 1 |
| `SPRING_DATASOURCE_USERNAME` | o usuário do Neon |
| `SPRING_DATASOURCE_PASSWORD` | a senha do Neon |
| `JWT_SECRET` | uma frase longa e aleatória (64 caracteres ou mais), só de vocês |
| `SHOW_SQL` | `false` |

5. Clique em **Deploy**. A primeira compilação leva alguns minutos. No fim, o Render mostra o link `https://NOME.onrender.com`.

**3. Manter acordado (para a apresentação)**

No plano gratuito o Render desliga o app depois de 15 minutos sem acesso, e a próxima visita demora cerca de 1 minuto. Para evitar isso:
1. Crie uma conta no [UptimeRobot](https://uptimerobot.com) (gratuito).
2. Adicione um monitor **HTTP(s)** para `https://NOME.onrender.com/index.html`, a cada **5 minutos**.

As 750 horas gratuitas por mês do Render cobrem o mês inteiro ligado.

**4. Antes da apresentação**
- Crie as contas de demonstração pelo próprio site: um tutor com pets e um pet shop com serviços, horários e apresentação.
- Faça alguns pedidos, propostas e avaliações, para o catálogo e as telas não aparecerem vazios.
- Cada `git push` na `main` publica a versão nova sozinho (Auto-Deploy).

> [!IMPORTANT]
> Nunca coloque a senha do Neon ou o `JWT_SECRET` em arquivos do repositório: eles ficam só nas variáveis de ambiente do Render.

## Estrutura do projeto

```
petnet/
├── pom.xml
├── PRODUCT.md                      # visão de produto, público e marca
└── src/main/
    ├── java/com/petnet/petnet/
    │   ├── security/               # JWT, login, CORS, Swagger
    │   ├── User/                   # contas
    │   ├── Pet/                    # pets do tutor
    │   ├── Petshop/                # estabelecimentos
    │   ├── Servico/                # catálogo de serviços (banho, tosa…)
    │   ├── Order/                  # pedidos + fluxo (propostas, conclusão, avaliação)
    │   ├── Catalogo/               # busca de pet shops por nome, cidade e serviços
    │   ├── Chat/                   # conversas e mensagens por pedido
    │   ├── Foto/                   # fotos de pets e usuários (bytea)
    │   ├── Notificacao/            # central de notificações (o sino)
    │   └── Exception/              # erros padronizados (ProblemDetail)
    └── resources/
        ├── application.properties
        ├── schema.sql              # estrutura do banco + serviços iniciais
        └── static/                 # front-end
            ├── *.html              # uma página por tela
            ├── style.css           # design system completo
            ├── script.js           # toda a lógica, roteada por <body data-pagina>
            ├── manifest.webmanifest # PWA: nome, cores, ícones e atalhos do app instalado
            ├── sw.js               # service worker: cache das páginas e tela sem conexão
            ├── offline.html        # tela mostrada quando não há internet
            ├── img/                # logo, mascote e ícones do app
            └── fonts/              # Poppins
```

### Telas

| Página | Arquivo |
| --- | --- |
| Entrar e criar conta | `index.html` |
| Início | `home.html` |
| Catálogo de pet shops | `catalogo.html` |
| Página de um pet shop | `loja.html?id=…` |
| Novo pedido | `pedido.html` |
| Meus pedidos | `meus-pedidos.html` |
| Meus pets e adicionar pet | `meus-pets.html`, `cadastrar-pet.html` |
| Mensagens | `mensagens.html` |
| Pedidos recebidos | `pedidos-recebidos.html` |
| Meus serviços | `meus-servicos.html` |
| Meus pet shops e cadastrar pet shop | `meus-petshops.html`, `cadastrar-petshop.html` |
| Perfil | `perfil.html` |
| Ajuda e contato | `contato.html` |
| Sem conexão (PWA) | `offline.html` |

## API

Todas as rotas ficam em `/api` e, exceto login e cadastro, exigem o cabeçalho `Authorization: Bearer <token>`. A documentação interativa completa está no **Swagger UI**.

<details>
<summary><strong>Autenticação e contas</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Entra e recebe o token JWT |
| `POST` | `/api/users` | Cria uma conta (pública). Aceita `perfil`: `TUTOR` (padrão) ou `PET_SHOP` |
| `GET` `PUT` `DELETE` | `/api/users/{id}` | Consulta, edita ou remove a própria conta. A resposta traz `perfil` e `papeis` (`TUTOR`, e `LOJISTA` para quem tem pet shop) |
| `PUT` | `/api/users/me/perfil` | Troca o modo do app: `{"perfil": "TUTOR" | "PET_SHOP"}`. O modo pet shop exige ter um pet shop |

</details>

<details>
<summary><strong>Pets, pet shops e serviços</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` `POST` | `/api/pets` | Lista ou cadastra pets |
| `GET` `PUT` `DELETE` | `/api/pets/{id}` | Consulta, edita ou remove um pet |
| `GET` `POST` | `/api/pet_shops` | Lista ou cadastra pet shops |
| `GET` `PUT` `DELETE` | `/api/pet_shops/{id}` | Consulta, edita ou remove um pet shop |
| `GET` | `/api/servicos` | Lista os serviços disponíveis |

</details>

<details>
<summary><strong>Fluxo de pedidos</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/api/fluxo/pedidos` | Cria um pedido com vários pets e serviços |
| `GET` | `/api/fluxo/meus` | Pedidos do tutor, com itens e propostas |
| `GET` | `/api/fluxo/disponiveis` | Pedidos abertos que o pet shop pode atender |
| `GET` | `/api/fluxo/servicos` | Pedidos em que o pet shop enviou proposta |
| `POST` | `/api/fluxo/pedidos/{id}/contatos` | Tutor chama um pet shop do catálogo |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas` | Pet shop envia uma proposta (`valor`, `horario`, `descricao` opcional) |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas/{oferta}/aceitar` | Tutor aceita a proposta |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas/{oferta}/recusar` | Tutor recusa a proposta |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas/{oferta}/contraproposta` | Tutor pede um valor menor (`{valor}`) |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas/{oferta}/contraproposta/aceitar` | Pet shop aceita a contraproposta |
| `POST` | `/api/fluxo/pedidos/{id}/ofertas/{oferta}/contraproposta/recusar` | Pet shop mantém o valor original |
| `POST` | `/api/fluxo/pedidos/{id}/cancelar` | Tutor cancela o pedido |
| `POST` | `/api/fluxo/pedidos/{id}/concluir` | Pet shop conclui todo o pedido |
| `POST` | `/api/fluxo/pedidos/{id}/itens/{item}/concluir` | Pet shop conclui um serviço |
| `POST` | `/api/fluxo/lojas/{id}/concluir` | Conclui todos os pendentes de uma loja |
| `POST` | `/api/fluxo/pedidos/{id}/avaliar` | Tutor avalia a loja de 1 a 5 (até 30 dias após a conclusão) |
| `POST` | `/api/fluxo/pedidos/{id}/avaliacao/resposta` | Loja responde publicamente à avaliação (pode editar) |
| `POST` | `/api/fluxo/pedidos/{id}/avaliar-tutor` | Loja avalia o cliente de 1 a 5 |
| `GET` | `/api/fluxo/minha-nota` | Média e quantidade de notas que o tutor recebeu |
| `POST` | `/api/fluxo/pedidos/{id}/repetir` | Ativa (ou muda a frequência da) repetição de um pedido concluído: `{"semanas": 1-4}` |
| `POST` | `/api/fluxo/recorrencias/{id}/pausar` | Pausa a repetição |
| `POST` | `/api/fluxo/recorrencias/{id}/retomar` | Retoma a repetição a partir da próxima data futura |
| `DELETE` | `/api/fluxo/recorrencias/{id}` | Cancela a repetição (os pedidos já criados continuam) |
| `POST` | `/api/fluxo/contato` | Mensagem para a equipe (Ajuda e contato) |

</details>

<details>
<summary><strong>Catálogo</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/catalogo/pet_shops` | Busca pet shops por nome, cidade e serviços |
| `GET` | `/api/catalogo/cidades` | Cidades com pet shops cadastrados |
| `GET` | `/api/catalogo/pet_shops/{id}` | Página pública de uma loja: dados do catálogo, apresentação, Instagram e horários |
| `GET` | `/api/catalogo/pet_shops/{id}/avaliacoes` | Resumo e últimas 50 avaliações de uma loja, com as respostas |

</details>

<details>
<summary><strong>Chat</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/chat/conversas` | Conversas da conta, mais recentes primeiro |
| `GET` | `/api/chat/nao-lidas` | Total de mensagens não lidas |
| `GET` | `/api/chat/pedidos/{pedido}/lojas/{shop}?depois={id}` | Abre a conversa e marca as recebidas como lidas |
| `POST` | `/api/chat/pedidos/{pedido}/lojas/{shop}/mensagens` | Envia uma mensagem (até 1000 caracteres) |
| `POST` | `/api/chat/pedidos/{pedido}/lojas/{shop}/imagens` | Envia uma foto (multipart `foto`, legenda opcional em `texto`) |
| `GET` | `/api/chat/imagens/{mensagem}` | Mostra a foto de uma mensagem (só para quem participa) |

</details>

<details>
<summary><strong>Notificações</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/notificacoes` | Os 50 avisos mais recentes da conta |
| `GET` | `/api/notificacoes/nao-lidas` | Total de avisos não lidos |
| `POST` | `/api/notificacoes/{id}/lida` | Marca um aviso como lido |
| `POST` | `/api/notificacoes/lidas` | Marca todos como lidos |

</details>

<details>
<summary><strong>Fotos</strong></summary>

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/fotos` | Versões das fotos da conta (para cache) |
| `PUT` `GET` `DELETE` | `/api/pets/{id}/foto` | Envia (multipart, campo `foto`), vê ou remove a foto de um pet |
| `PUT` `GET` `DELETE` | `/api/users/me/foto` | Envia, vê ou remove a foto de perfil |
| `POST` | `/api/fluxo/pedidos/{id}/fotos` | Pet shop escolhido envia uma foto do atendimento (até 6) |
| `GET` `DELETE` | `/api/fluxo/pedidos/{id}/fotos/{foto}` | Vê (tutor ou loja) ou remove (loja) uma foto do atendimento |

Os formatos aceitos são JPG, PNG e WebP, de até 5 MB. O servidor confere o formato pelo conteúdo do arquivo.

</details>

Os erros seguem o padrão `ProblemDetail` (RFC 9457), com a mensagem em português no campo `detail`.

## Banco de dados

Toda a estrutura está em [`petnet/src/main/resources/schema.sql`](petnet/src/main/resources/schema.sql), com tabelas, chaves, restrições e índices. Ele **roda sozinho a cada inicialização** (`spring.sql.init.mode=always`), antes do Hibernate:

- num banco vazio, cria todas as tabelas e cadastra os serviços **Banho, Tosa, Passeio e Hospedagem**;
- num banco que já existe, não faz nada: só cria o que estiver faltando e nunca apaga nem altera dados.

Para rodar à mão, por exemplo num servidor sem o app:

```bash
psql -U postgres -d petnetdev -f petnet/src/main/resources/schema.sql
```

| Tabela | Uso |
| --- | --- |
| `usuarios` | Contas (tutor e/ou dono de pet shop), com o modo preferido do app (`user_perfil`) |
| `pets` | Pets de cada tutor |
| `pet_shops` | Estabelecimentos, com a nota média, apresentação e Instagram |
| `shop_horarios` | Horário de funcionamento de cada loja (um intervalo por dia da semana) |
| `pedido_recorrencias` | Repetições de pedidos: loja, frequência em semanas, próxima data e se está ativa. Os pedidos criados guardam a repetição e até quando ficam reservados para a loja |
| `servicos` | Serviços da plataforma (Banho, Tosa…) |
| `shop_servicos` | Serviços que cada pet shop oferece |
| `pedidos` | Pedidos e seu status |
| `pet_itens` | Cada pet + serviço de um pedido |
| `ofertas` | Propostas (valor, horário, leva e traz, contraproposta) e avaliações nos dois sentidos, com a resposta da loja |
| `pedido_contatos` | Lojas chamadas pelo catálogo |
| `conversas` / `mensagens` | Chat por pedido e loja |
| `pet_fotos` / `usuario_fotos` | Fotos de pets e de perfil, em `bytea` |
| `mensagem_imagens` | Fotos enviadas no chat |
| `pedido_fotos` | Fotos do atendimento enviadas pelo pet shop |
| `notificacoes` | Avisos da central de notificações (o sino) |
| `petnet_contatos` | Mensagens enviadas em Ajuda e contato |

```mermaid
erDiagram
    usuarios ||--o{ pets : "tem"
    usuarios ||--o{ pet_shops : "é dono de"
    usuarios ||--o{ pedidos : "faz"
    pet_shops ||--o{ shop_servicos : "oferece"
    servicos ||--o{ shop_servicos : ""
    pedidos ||--|{ pet_itens : "contém"
    pets ||--o{ pet_itens : ""
    servicos ||--o{ pet_itens : ""
    pedidos ||--o{ ofertas : "recebe"
    pet_shops ||--o{ ofertas : "envia"
    pedidos ||--o{ pedido_contatos : ""
    pet_shops ||--o{ pedido_contatos : "é chamado"
    pedidos ||--o{ conversas : ""
    pet_shops ||--o{ conversas : ""
    conversas ||--o{ mensagens : "tem"
    mensagens ||--o| mensagem_imagens : "pode ter"
    pedidos ||--o{ pedido_fotos : "recebe"
    usuarios ||--o{ notificacoes : "recebe"
```

## Segurança

- Autenticação **stateless com JWT**. O token vale 24 horas e fica no `sessionStorage` do navegador.
- **Papéis**: toda conta é `TUTOR`; quem tem pet shop cadastrado também é `LOJISTA`. O papel é calculado a cada requisição, então vale assim que a loja é criada. As ações do lado da loja (pedidos disponíveis, propostas, concluir serviços, fotos do atendimento, responder avaliações e avaliar clientes) exigem `LOJISTA`.
- Cada rota confere o **dono do recurso**: ninguém vê ou altera pets, pedidos, conversas ou fotos de outra conta.
- Decisões sobre um pedido (aceitar, cancelar, concluir, enviar mensagem) **travam a linha do pedido** (`SELECT … FOR UPDATE`) para evitar condições de corrida.
- O telefone/WhatsApp só é revelado **depois do aceite** da proposta.
- Uploads são validados pelo conteúdo do arquivo e servidos com `X-Content-Type-Options: nosniff` e cache privado.
- O service worker **nunca guarda respostas da API** (`/api/…`): pedidos, mensagens e fotos privadas não ficam salvos no aparelho. Só páginas, estilos, fontes e imagens públicas vão para o cache. A instalação do app exige **HTTPS** (ou `localhost`).

## Identidade visual

| | Cor | Uso |
| --- | --- | --- |
| ![#0A0F2D](https://placehold.co/16/0A0F2D/0A0F2D.png) | `#0A0F2D` | Azul-marinho: topo, hero, textos |
| ![#F9C74F](https://placehold.co/16/F9C74F/F9C74F.png) | `#F9C74F` | Dourado: ações principais |
| ![#7861FF](https://placehold.co/16/7861FF/7861FF.png) | `#7861FF` | Violeta: destaques e ícones |
| ![#F8FAFF](https://placehold.co/16/F8FAFF/F8FAFF.png) | `#F8FAFF` | Gelo: fundo |

O mascote é um cachorro astronauta sentado numa lua roxa com anel dourado. A fonte é a **Poppins**. Mais detalhes de produto e marca estão em [`petnet/PRODUCT.md`](petnet/PRODUCT.md).

---

<p align="center">
  <img src="petnet/src/main/resources/static/img/mascote-cabeca.png" alt="" width="56"><br>
  Feito com carinho para tutores e pet shops.
</p>
