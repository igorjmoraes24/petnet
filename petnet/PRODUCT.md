# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Tutores de pets**: pessoas que cadastram seus pets e montam pedidos de serviços (banho, tosa, passeio, hospedagem) para um ou vários pets de uma vez, e escolhem o pet shop que vai atender.
- **Donos de pet shop**: cadastram estabelecimentos e os serviços que oferecem, recebem pedidos abertos, enviam propostas e concluem os atendimentos.
- Uma mesma conta pode agir como tutor e como pet shop.

## Product Purpose
Conectar tutores e pet shops: o tutor monta um pedido com tudo o que os pets precisam, os pet shops que atendem o pedido inteiro enviam propostas, o tutor aceita uma, o pet shop conclui e o tutor avalia. O contato acontece pelo WhatsApp. Começou como TCC e a intenção é virar produto com tutores e pet shops reais.

## Positioning
Um pedido cobre vários pets e serviços, e só lojas que atendem o pedido inteiro podem propor. O tutor também pode escolher a loja pelo catálogo (filtro por nome, cidade e serviços) e chamá-la direto pelo WhatsApp com os dados do pedido.

## Operating Context
- Usado no celular e no computador com o mesmo peso (apresentação de TCC e uso real).
- Combinação de detalhes e valores acontece fora do sistema, pelo WhatsApp.

## Capabilities and Constraints
- Stack: Spring Boot + PostgreSQL; front em HTML/CSS/JS puro servido pelo Spring (`src/main/resources/static`), um único `script.js` com roteamento por `data-pagina`.
- Fluxo: pedido (ABERTO → EM_ANDAMENTO → CONCLUIDO | CANCELADO), propostas (ofertas), avaliação de 1 a 5, catálogo de pet shops com contato direcionado.
- Terminologia confirmada: **Pedidos, Propostas, Pet shops** (não "Agendamentos" nem "Profissionais"): o horário não fica marcado até a proposta ser aceita.
- Fotos: pets e usuário terão foto guardada no banco; pet shops usam avatar com a inicial.
- Não existe agendamento com horário confirmado nem perfil de profissional individual.

## Brand Commitments
- Nome **PetNet**, slogan "Todos os cuidados, em uma só órbita."
- Mascote: cachorro astronauta com capacete, sentado numa lua roxa com anel dourado; estrelas de quatro pontas.
- Paleta confirmada pelo dono: #0A0F2D (primária), #F9C74F (destaque), #7861FF (secundária), #F8FAFF (neutra). Fonte Poppins.
- Referência visual aprovada: protótipo mobile do TCC (telas claras, cartões brancos, topo/hero azul-marinho, botões amarelos, ícones de linha roxos, chips de status).

## Evidence on Hand
- Marca em `src/main/resources/static/img/`, com fundo transparente: `logo-completo.png` (mascote + nome), `logo-texto.png` (só o nome), `mascote-lua.png` (mascote sem texto), `mascote-cabeca.png` (avatar/ícone). Fonte Poppins hospedada em `static/fonts/`.
- Sem depoimentos, números de uso, parceiros ou preços: não inventar.

## Product Principles
1. O pedido inteiro importa: nada de propostas parciais.
2. O tutor decide: proposta só vira atendimento com aceite dele.
3. Clareza sobre o estado de cada pedido e o próximo passo.
4. Contato humano pelo WhatsApp, com o sistema registrando o que foi combinado.

## Accessibility & Inclusion
Boas práticas WCAG AA: contraste adequado, navegação por teclado, leitores de tela e respeito a movimento reduzido.
