// PetNet — integração com o Java de petnet-main.zip (commit cd1ccb2).
// Hospedagem: mesma origem do Spring, ou front em http://localhost:5173/3000/4200.
// Para outro ambiente, configure a URL real da API e use uma origem autorizada pelo Java.
const PETNET_CONFIG = {
  modo: "api", // "demo" apenas para testes isolados, nunca como fallback de erro HTTP
  baseURL: location.hostname === "localhost" && ["5173","3000","4200"].includes(location.port)
      ? "http://localhost:8080/api/" : "/api/",
  autenticacao: "bearer", csrf: { modo: "nenhum" }, loginFormato: "json",
  loginCampos: { usuario: "email", senha: "senha" }, timeoutMs: 15000,
  rotas: {
    login: ["POST","auth/login"], cadastro: ["POST","users"], usuario: ["GET","users/:id"], usuarioPerfil: ["PUT","users/me/perfil"],
    perfil: ["PUT","users/:id"], pets: ["GET","pets"], petCriar: ["POST","pets"],
    petEditar: ["PUT","pets/:id"], petRemover: ["DELETE","pets/:id"],
    shops: ["GET","pet_shops"], shopCriar: ["POST","pet_shops"],
    shopEditar: ["PUT","pet_shops/:id"], shopRemover: ["DELETE","pet_shops/:id"],
    pedidos: ["GET","pedidos"], pedidoCriar: ["POST","pedidos"], pedidoCancelar: ["PUT","pedidos/:id"],
    pedidoConsultar: ["GET","pedidos/:id"], pedidoAceitar: ["PUT","pedidos/:id"],
    shopConsultar: ["GET","pet_shops/:id"],
    servicos: ["GET","servicos"],
    fluxoMeus:["GET","fluxo/meus"], fluxoDisponiveis:["GET","fluxo/disponiveis"], fluxoServicos:["GET","fluxo/servicos"],
    fluxoCriar:["POST","fluxo/pedidos"], fluxoPropor:["POST","fluxo/pedidos/:id/ofertas"],
    fluxoAceitar:["POST","fluxo/pedidos/:id/ofertas/:oferta/aceitar"], fluxoRecusar:["POST","fluxo/pedidos/:id/ofertas/:oferta/recusar"],
    fluxoContra:["POST","fluxo/pedidos/:id/ofertas/:oferta/contraproposta"], fluxoContraAceitar:["POST","fluxo/pedidos/:id/ofertas/:oferta/contraproposta/aceitar"], fluxoContraRecusar:["POST","fluxo/pedidos/:id/ofertas/:oferta/contraproposta/recusar"],
    fluxoCancelar:["POST","fluxo/pedidos/:id/cancelar"], fluxoConcluir:["POST","fluxo/pedidos/:id/concluir"],
    fluxoItem:["POST","fluxo/pedidos/:id/itens/:item/concluir"], fluxoLote:["POST","fluxo/lojas/:id/concluir"], fluxoAvaliar:["POST","fluxo/pedidos/:id/avaliar"], fluxoRepetir:["POST","fluxo/pedidos/:id/repetir"], fluxoRecPausar:["POST","fluxo/recorrencias/:id/pausar"], fluxoRecRetomar:["POST","fluxo/recorrencias/:id/retomar"], fluxoRecCancelar:["DELETE","fluxo/recorrencias/:id"], fluxoResponder:["POST","fluxo/pedidos/:id/avaliacao/resposta"], fluxoAvaliarTutor:["POST","fluxo/pedidos/:id/avaliar-tutor"], fluxoMinhaNota:["GET","fluxo/minha-nota"], contato:["POST","fluxo/contato"],
    fluxoContatar:["POST","fluxo/pedidos/:id/contatos"], catalogo:["GET","catalogo/pet_shops"], catalogoCidades:["GET","catalogo/cidades"], catalogoAvaliacoes:["GET","catalogo/pet_shops/:id/avaliacoes"], catalogoLoja:["GET","catalogo/pet_shops/:id"], fotos:["GET","fotos"],
    chatConversas:["GET","chat/conversas"], chatNaoLidas:["GET","chat/nao-lidas"], chatAbrir:["GET","chat/pedidos/:pedido/lojas/:loja"], chatEnviar:["POST","chat/pedidos/:pedido/lojas/:loja/mensagens"],
    avisos:["GET","notificacoes"], avisosNaoLidos:["GET","notificacoes/nao-lidas"], avisoLido:["POST","notificacoes/:id/lida"], avisosLidos:["POST","notificacoes/lidas"]
  },
  mapearEnvio: (_op, dados) => dados,
  extrairToken: resposta => resposta?.token
};

// Impede envio nativo (GET com senha) antes de a inicialização assíncrona terminar.
// Os manipuladores próprios continuam a receber o evento de submit.
document.addEventListener("submit", e => e.preventDefault(), true);

(async function iniciarPetNet() {
  "use strict";
  const API = PETNET_CONFIG.modo === "api";
  // PWA: registra o service worker (cache das páginas e tela sem conexão). Não guarda nada da API.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
  const pagina = document.body.dataset.pagina;
  const TOKEN_KEY = "petnet_java_jwt";
  const USER_KEY = "petnet_java_user_id";
  function limparSessao() { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(USER_KEY); }
  function idJava(v) {
    const n = Number(v);
    if (!/^\d+$/.test(String(v)) || !Number.isSafeInteger(n) || n <= 0) throw new ErroApi(0,"Não encontramos esse registro. Atualize a página e tente de novo.");
    return n;
  }
  function listaJava(v) { if (!Array.isArray(v)) throw new ErroApi(0,"Não foi possível carregar os dados. Atualize a página."); return v; }
  function limitar(v, n, nome) { const t=String(v??"").trim(); if(t.length>n) throw new ErroApi(0,`${nome}: use no máximo ${n} caracteres.`); return t; }
  const digitos = v => String(v??"").replace(/\D/g, "");
  function dadosLogin(r) {
    if (typeof r?.token !== "string" || !r.token) throw new ErroApi(0,"Não foi possível entrar agora. Tente de novo.");
    const id=String(idJava(r.userId)); sessionStorage.setItem(TOKEN_KEY,r.token); sessionStorage.setItem(USER_KEY,id); return id;
  }
  function tokenExpirado() {
    try { const p=sessionStorage.getItem(TOKEN_KEY).split(".")[1]; const t=JSON.parse(atob(p.replace(/-/g,"+").replace(/_/g,"/"))); return Number(t.exp)*1000 <= Date.now(); }
    catch { return false; } // servidor é a autoridade final da assinatura/validade
  }
  const colecoes = { petnet_pets: "pets", petnet_petshops: "petshops", petnet_pedidos: "pedidos", petnet_avaliacoes: "avaliacoes", petnet_recusas: "recusas" };
  let estadoApi = null;
  let ocupado = false;
  let erroInicial = null;
  class ErroApi extends Error {
    constructor(status, texto) { super(texto); this.status = status; }
  }
  function mensagemApi(status) {
    return ({400:"Confira os dados informados e tente de novo.",401:"Sua sessão expirou. Entre novamente.",403:"Esta conta não tem permissão para fazer isso.",404:"Não encontramos o que você procurou. Pode ter sido removido.",409:"Não foi possível salvar: esses dados já estão em uso ou têm registros ligados a eles.",412:"Isso foi alterado em outra tela. Atualize a página.",413:"O arquivo é grande demais.",422:"Confira os dados informados e tente de novo.",429:"Muitas tentativas seguidas. Aguarde um pouco e tente de novo."})[status] || (status >= 500 ? "O PetNet está instável agora. Tente de novo em instantes." : "Não foi possível concluir. Tente de novo.");
  }
  function urlApi(rota, params = {}) {
    const raiz = new URL(PETNET_CONFIG.baseURL, location.href);
    if (!/^https?:$/.test(raiz.protocol) || raiz.username || raiz.password || raiz.search || raiz.hash) throw new ErroApi(0,"Configure uma URL HTTP(S) válida para a API.");
    if (raiz.protocol !== "https:" && !["localhost","127.0.0.1","[::1]"].includes(raiz.hostname)) throw new ErroApi(0,"Use HTTPS para enviar dados e credenciais ao servidor (HTTP só em localhost).");
    if (!raiz.pathname.endsWith("/")) raiz.pathname += "/";
    const caminho = rota.replace(/:([A-Za-z]+)\b/g, (_, k) => { if (params[k] == null || params[k] === "") throw new ErroApi(0,`Identificador ${k} ausente.`); return encodeURIComponent(String(params[k])); });
    const url = new URL(caminho, raiz);
    if (params.query) for (const [k, v] of Object.entries(params.query)) if (v != null && v !== "") url.searchParams.set(k, String(v));
    if (url.origin !== raiz.origin) throw new ErroApi(0,"A rota não pertence à origem configurada da API.");
    return url;
  }
  function lerCookie(nome) {
    const item = document.cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(nome+"="));
    return item ? decodeURIComponent(item.slice(nome.length+1)) : "";
  }
  async function requisitar(metodo, rota, params = {}, dados, op = "", semCsrf = false) {
    metodo = metodo.toUpperCase();
    const url = urlApi(rota, params);
    const headers = new Headers({Accept:"application/json"});
    if (PETNET_CONFIG.autenticacao === "bearer") {
      const token = sessionStorage.getItem(TOKEN_KEY);
      if (token && !["login","cadastro"].includes(op)) headers.set("Authorization", `Bearer ${token}`);
    }
    if (!semCsrf && !["GET","HEAD","OPTIONS"].includes(metodo)) {
      const conf = PETNET_CONFIG.csrf;
      if (conf.modo === "endpoint") {
        const csrf = await requisitar("GET", conf.rota, {}, undefined, "csrf", true);
        if (!csrf || typeof csrf.token !== "string" || !csrf.token) throw new ErroApi(0,"O servidor não forneceu o token CSRF esperado.");
        headers.set(csrf.headerName || conf.header, csrf.token);
      } else if (conf.modo === "cookie") {
        const token = lerCookie(conf.cookie);
        if (!token) throw new ErroApi(0,"Cookie CSRF não encontrado. Confira a configuração de segurança.");
        headers.set(conf.header, token);
      } else if (conf.modo !== "nenhum") throw new ErroApi(0,"Modo CSRF inválido.");
    }
    let body;
    if (dados !== undefined && !["GET","HEAD"].includes(metodo)) {
      const dto = PETNET_CONFIG.mapearEnvio(op, dados);
      if (dto !== undefined) {
        if (op === "login" && PETNET_CONFIG.loginFormato === "form") {
          body = new URLSearchParams(dto); headers.set("Content-Type","application/x-www-form-urlencoded;charset=UTF-8");
        } else { body = JSON.stringify(dto); headers.set("Content-Type","application/json"); }
      }
    }
    const ctrl = new AbortController();
    const timer = setTimeout(()=>ctrl.abort(), PETNET_CONFIG.timeoutMs);
    try {
      const resposta = await fetch(url, {method:metodo, headers, body, credentials:PETNET_CONFIG.autenticacao === "cookie" ? "include" : "omit", cache:"no-store", redirect:"error", signal:ctrl.signal});
      if (!resposta.ok) {
        let detalhe="";
        try { const txt=await resposta.text(); const j=JSON.parse(txt); if(typeof j.detail==="string") detalhe=j.detail.slice(0,350); } catch (_) {}
        let orientacao = "";
        if (resposta.status === 409 && ["petCriar", "petEditar"].includes(op)) {
          const causa = detalhe.toLowerCase();
          if (causa.includes("relacionamento") || causa.includes("foreign key")) {
            orientacao = " O banco rejeitou um relacionamento. Confira se a chave estrangeira de pets aponta para o cadastro de usuários correto.";
          } else if (causa.includes("dados únicos") || causa.includes("unique constraint")) {
            orientacao = " O banco rejeitou uma chave única. Pet.java não exige nome único; confira a restrição no PostgreSQL, inclusive a geração da chave primária.";
          } else {
            orientacao = " O Java não informou a restrição exata. Confira a mensagem SQL e o nome da coluna/restrição no console do Spring. Se o problema for a data de nascimento, informe a data real no formulário, se conhecida.";
          }
        }
        console.warn(`[PetNet] ${metodo} ${url.pathname} — HTTP ${resposta.status}`, detalhe, orientacao);
        { const erro = new ErroApi(resposta.status, detalhe || mensagemApi(resposta.status)); erro.detalhe = detalhe; throw erro; }
      }
      if (resposta.status === 204 || resposta.status === 205) return null;
      const texto = await resposta.text();
      if (!texto.trim()) return null;
      if (!/\bjson\b/i.test(resposta.headers.get("content-type") || "")) throw new ErroApi(0,"Não foi possível ler a resposta. Atualize a página e tente de novo.");
      try { return JSON.parse(texto); } catch (_) { throw new ErroApi(0,"Não foi possível ler a resposta. Atualize a página e tente de novo."); }
    } catch (e) {
      if (e instanceof ErroApi) throw e;
      if (e.name === "AbortError") throw new ErroApi(0,"A conexão demorou demais. Confira se a alteração foi salva antes de tentar de novo.");
      throw new ErroApi(0,"Sem conexão com o PetNet. Confira sua internet e tente de novo.");
    } finally { clearTimeout(timer); }
  }
// Adaptadores explícitos para as entidades (não enviam chaves do LocalStorage).
  async function chamar(op, params = {}, dados) {
    const rota=PETNET_CONFIG.rotas[op];
    if (!rota) throw new ErroApi(0,"Esta função ainda não está disponível.");
    return requisitar(rota[0],rota[1],params,dados,op);
  }
  function usuarioJava(u) { return {id:String(idJava(u.id)),nome:u.nome??"",email:u.email??"",telefone:u.phone??"",endereco:{logradouro:u.endereco??""},perfil:u.perfil==="PET_SHOP"?"PET_SHOP":"TUTOR",lojista:(u.papeis||[]).includes("LOJISTA")}; }
  function petJava(p) { return {id:String(idJava(p.id)),dono:String(idJava(p.userId)),nome:p.nomePet??"",peso:p.peso??"",especie:p.especie??"",raca:p.raca??"",medico:p.observ??"",nasc:p.nasc??null}; }
  function shopJava(p) { return {id:String(idJava(p.id)),dono:String(idJava(p.userId)),nome:p.nome??"",cnpj:p.cnpj??"",telefone:p.phone??"",tipos:(p.tipos||[]).map(String),levaTraz:!!p.levaTraz,taxaLeva:p.taxaLeva??null,descricao:p.descricao??"",instagram:p.instagram??"",horarios:p.horarios||[],avali:p.avali??null,datacri:p.datacri??null,endereco:{logradouro:p.endereco??"",cidade:p.cidade??"",uf:p.estado??"",cep:p.cep??""}}; }
  function dtoUsuario(d, criar=false) {
    const dto={nome:limitar(d.nome,255,"Nome"),email:limitar(d.email,255,"E-mail"),phone:digitos(d.telefone),endereco:limitar(d.endereco.logradouro,255,"Endereço")};
    if(!dto.endereco) throw new ErroApi(0,"Informe o endereço.");
    if(criar){ dto.senha=d.senha; dto.perfil=d.perfil==="PET_SHOP"?"PET_SHOP":"TUTOR"; }
    return dto;
  }
// Pet.java usa java.util.Date. Conservar a data original quando não editada.
  function dataNascimentoCampo(valor) {
    if (valor == null || valor === "") return "";
    if(typeof valor==="string" && /^\d{4}-\d{2}-\d{2}/.test(valor))return valor.slice(0,10);
    const data = new Date(valor);
    return Number.isFinite(data.getTime()) ? data.toISOString().slice(0,10) : "";
  }
  function dataLocalHoje() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }
  function dtoPet(d, anterior) {
    const userId = idJava(estadoApi?.usuario?.id);
    if (userId !== idJava(sessionStorage.getItem(USER_KEY))) throw new ErroApi(403,"A conta autenticada mudou. Entre novamente antes de salvar o pet.");
    if (anterior && idJava(anterior.dono) !== userId) throw new ErroApi(403,"Este pet não pertence à conta autenticada.");
    const nomePet = limitar(d.nome,255,"Nome do pet");
    const especie = limitar(d.especie,255,"Espécie");
    const raca = limitar(d.raca,255,"Raça");
    const peso = Number(d.peso);
    if (!nomePet || !especie || !raca || !Number.isFinite(peso) || peso < 0.1) throw new ErroApi(0,"Informe nome, espécie, raça e peso válido do pet.");
    const dia = String(d.nasc ?? "");
    let nasc = anterior?.nasc ?? null;
    if (dia !== dataNascimentoCampo(nasc)) {
      if (!dia) nasc = null;
      else {
        const data = new Date(dia+"T00:00:00.000Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !Number.isFinite(data.getTime()) || data.toISOString().slice(0,10) !== dia || dia > dataLocalHoje()) throw new ErroApi(0,"Informe uma data de nascimento válida, que não esteja no futuro.");
        nasc = dia;
      }
    }
    // Não enviar id no POST: o PostgreSQL/Hibernate gera a chave primária.
    return {userId,nomePet,observ:limitar(d.medico,200,"Observações médicas"),peso,especie,raca,nasc};
  }
  function dtoShop(d, anterior) { return {userId:idJava(sessionStorage.getItem(USER_KEY)),nome:limitar(d.nome,100,"Nome do pet shop"),endereco:limitar(d.endereco.logradouro,255,"Endereço"),cidade:limitar(d.endereco.cidade,255,"Cidade"),cep:digitos(d.endereco.cep),estado:d.endereco.uf,cnpj:cnpjLimpo(d.cnpj),phone:digitos(d.telefone),tipos:(d.tipos||[]).map(idJava),levaTraz:!!d.levaTraz,taxaLeva:d.levaTraz?d.taxaLeva:null,descricao:d.descricao,instagram:d.instagram,horarios:d.horarios,avali:anterior?.avali??null,datacri:anterior?.datacri??new Date().toISOString()}; }
  // ---------- Leva e traz (cadastro e edição do pet shop) ----------
  const reais = (v) => v == null || v === "" ? "a combinar" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  // Lê "15", "15,5" ou "1.234,56" como número; devolve NaN se inválido.
  const lerReais = (s) => { const t = String(s ?? "").trim().replace(/\s|R\$/g, ""); if (!/^\d{1,3}(\.?\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(t)) return NaN; return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); };
  function campoLevaTraz(k, ativo = false, taxa = null) {
    return `<fieldset class="leva-traz-campo"><legend class="titulo-secao-petshop">Leva e traz</legend>
      <label class="opcao-switch"><input type="checkbox" name="levaTraz"${ativo ? " checked" : ""}><span class="switch" aria-hidden="true"></span><span class="opcao-texto"><strong>Oferecemos leva e traz</strong><small>Buscamos o pet na casa do tutor e levamos de volta. Pedidos com leva e traz só aparecem para lojas que oferecem.</small></span></label>
      <div class="taxa-leva"${ativo ? "" : " hidden"}><label for="${k}-taxa">Taxa fixa do leva e traz (R$)</label><input type="text" id="${k}-taxa" name="taxaLeva" inputmode="decimal" placeholder="Ex.: 15,00 (0 para grátis)" value="${taxa == null ? "" : esc(String(Number(taxa).toFixed(2)).replace(".", ","))}"><small class="dica">Somada automaticamente às suas propostas de pedidos com leva e traz.</small></div>
    </fieldset>`;
  }
  document.addEventListener("change", (e) => {
    const c = e.target.closest('.leva-traz-campo input[name="levaTraz"]'); if (!c) return;
    const area = c.closest(".leva-traz-campo").querySelector(".taxa-leva"); area.hidden = !c.checked;
    if (c.checked) area.querySelector("input").focus();
  });
  // Devolve {levaTraz, taxaLeva} ou uma mensagem de erro.
  function lerLevaTraz(raiz) {
    const ativo = !!raiz.querySelector('input[name="levaTraz"]')?.checked;
    if (!ativo) return { levaTraz: false, taxaLeva: null };
    const taxa = lerReais(raiz.querySelector('input[name="taxaLeva"]').value);
    if (Number.isNaN(taxa) || taxa < 0 || taxa > 500) return { erro: "Informe a taxa do leva e traz, de R$ 0 a R$ 500 (use 0 para grátis)." };
    return { levaTraz: true, taxaLeva: taxa };
  }
  // ---------- Página pública da loja: apresentação, Instagram e horário de funcionamento ----------
  const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  function campoPaginaLoja(k, c = {}) {
    const porDia = new Map((c.horarios || []).map(h => [Number(h.dia), h]));
    // Segunda primeiro, domingo por último, como numa placa de horários.
    const linhas = [1, 2, 3, 4, 5, 6, 0].map(d => {
      const h = porDia.get(d), aberto = !!h;
      return `<li class="horario-linha" data-dia="${d}"><label class="horario-dia"><input type="checkbox" name="aberto-${d}"${aberto ? " checked" : ""}><span>${DIAS_SEMANA[d]}</span></label>
        <span class="horario-campos"${aberto ? "" : " hidden"}><label class="sr-only" for="${k}-abre-${d}">${DIAS_SEMANA[d]}: abre às</label><input type="time" id="${k}-abre-${d}" name="abre-${d}" value="${esc(h?.abre || "08:00")}" step="900"><span aria-hidden="true">às</span><label class="sr-only" for="${k}-fecha-${d}">${DIAS_SEMANA[d]}: fecha às</label><input type="time" id="${k}-fecha-${d}" name="fecha-${d}" value="${esc(h?.fecha || "18:00")}" step="900"></span>
        <span class="horario-fechado"${aberto ? " hidden" : ""}>Fechado</span></li>`;
    }).join("");
    return `<fieldset class="pagina-loja-campo"><legend class="titulo-secao-petshop">Página da loja</legend>
      <p class="dica">Aparece para os clientes na página pública do pet shop. Tudo é opcional.</p>
      <label for="${k}-descricao">Apresentação</label><textarea id="${k}-descricao" name="descricao" maxlength="500" rows="3" placeholder="Ex.: Banho e tosa com carinho desde 2015. Atendemos cães e gatos de todos os portes.">${esc(c.descricao || "")}</textarea>
      <label for="${k}-instagram">Instagram</label><input type="text" id="${k}-instagram" name="instagram" maxlength="60" placeholder="@seupetshop" autocapitalize="none" spellcheck="false" value="${c.instagram ? "@" + esc(c.instagram) : ""}">
      <p class="rotulo-campo" id="${k}-rotulo-horarios">Horário de funcionamento</p>
      <ul class="horarios-editar" aria-labelledby="${k}-rotulo-horarios">${linhas}</ul>
    </fieldset>`;
  }
  document.addEventListener("change", (e) => {
    const c = e.target.closest('.horario-dia input[type="checkbox"]'); if (!c) return;
    const li = c.closest(".horario-linha");
    li.querySelector(".horario-campos").hidden = !c.checked;
    li.querySelector(".horario-fechado").hidden = c.checked;
  });
  // Devolve {descricao, instagram, horarios} ou {erro}.
  function lerPaginaLoja(raiz) {
    const campo = raiz.querySelector(".pagina-loja-campo"); if (!campo) return {};
    const descricao = campo.querySelector('[name="descricao"]').value.trim();
    if (descricao.length > 500) return { erro: "A apresentação deve ter no máximo 500 caracteres." };
    const instagram = campo.querySelector('[name="instagram"]').value.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
    if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return { erro: "Instagram inválido. Use só o nome de usuário, como @patasfelizes." };
    const horarios = [];
    for (const li of campo.querySelectorAll(".horario-linha")) {
      if (!li.querySelector('input[type="checkbox"]').checked) continue;
      const d = Number(li.dataset.dia), abre = li.querySelector(`[name="abre-${d}"]`).value, fecha = li.querySelector(`[name="fecha-${d}"]`).value;
      if (!abre || !fecha) return { erro: `Informe o horário de ${DIAS_SEMANA[d].toLowerCase()}.` };
      if (abre >= fecha) return { erro: `${DIAS_SEMANA[d]}: o horário de fechar precisa ser depois do de abrir.` };
      horarios.push({ dia: d, abre, fecha });
    }
    return { descricao, instagram, horarios };
  }
  async function confirmarSenha(senha) {
    const id=sessionStorage.getItem(USER_KEY);
    const r=await chamar("login",{}, {email:usuario.email,senha});
    if(String(idJava(r.userId))!==id) throw new ErroApi(403,"A autenticação retornou outra conta.");
    dadosLogin(r);
  }
  async function carregarEstado(apenasUsuario=false) {
    const id=String(idJava(sessionStorage.getItem(USER_KEY)));
    const u=usuarioJava(await chamar("usuario",{id}));
    if(u.id!==id) throw new ErroApi(403,"O ID do perfil não corresponde ao login.");
    const estado={usuario:u,pets:[],petshops:[],pedidos:[],avaliacoes:[],recusas:[],servicos:[]};
    if(apenasUsuario) return estado;
    const obter=(op,fn)=>chamar(op).then(listaJava).then(xs=>xs.filter(x=>x && String(x.userId)===id).map(fn));
    // A API atual lista todos os registros; filtramos para a conta atual sem armazenar dados de terceiros.
    const tarefas=[];
    if(["home","pet","meuspets","pedido","meus"].includes(pagina)) tarefas.push(obter("pets",petJava).then(x=>estado.pets=x).catch(e=>{if(pagina!=="meus")throw e;}));
    if(["home","meuspetshops","recebidos","meusservicos"].includes(pagina)) tarefas.push(obter("shops",shopJava).then(x=>estado.petshops=x));
    if(["pedido","meus","catalogo","petshop","meuspetshops"].includes(pagina)) tarefas.push(chamar("servicos").then(listaJava).then(xs=>estado.servicos=xs.map(x=>({id:String(idJava(x.id)),nome:String(x.servNome??"Serviço")}))).catch(e=>{if(pagina!=="meus")throw e;}));
    if(["meus","home","catalogo","loja"].includes(pagina)) tarefas.push(chamar("fluxoMeus").then(listaJava).then(xs=>estado.pedidos=xs));
    if(u.lojista && ["recebidos","home"].includes(pagina)) tarefas.push(chamar("fluxoDisponiveis").then(listaJava).then(xs=>estado.disponiveis=xs));
    if(u.lojista && pagina==="meusservicos") tarefas.push(chamar("fluxoServicos").then(listaJava).then(xs=>estado.atendimentos=xs));
    tarefas.push(chamar("fotos").then(f=>estado.fotos=f||{}).catch(()=>estado.fotos={}));
    await Promise.all(tarefas); return estado;
  }
  function ocultarCampo(el) { if(!el)return; el.disabled=true; el.required=false; el.parentElement.hidden=true; el.parentElement.style.display="none"; }
  function ajustarEndereco(prefixo, loja=false) {
    const get=k=>document.getElementById(`${prefixo}-${k}`);
    for(const k of (loja?["bairro","numero","complemento"]:["cep","cidade","uf","bairro","numero","complemento"])) ocultarCampo(get(k));
    const campo=get("logradouro"); campo.maxLength=255;
    const label=document.querySelector(`label[for="${campo.id}"]`); if(label)label.textContent=loja?"Endereço (rua, número, bairro e complemento — até 255 caracteres)":"Endereço completo (até 255 caracteres)";
  }
  function enderecoApiValido(e, loja=false) { return !!e?.logradouro?.trim() && e.logradouro.trim().length<=255 && (!loja || (digitos(e.cep).length===8 && !!e.cidade?.trim() && ufValida(e.uf))); }
  function avisoPagina(t) { const p=document.createElement("p"); p.className="card dica"; p.textContent=t; document.querySelector("main")?.append(p); }
  // Mensagem logo abaixo do formulário ou botão usado, em vez do topo da página.
  function msgPerto(el, depois = false) {
    if (!el) return null;
    const ja = depois ? (el.nextElementSibling?.matches("[data-msg-local]") ? el.nextElementSibling : null) : el.querySelector(":scope > [data-msg-local]");
    if (ja) return ja;
    const m = document.createElement("p"); m.className = "msg"; m.dataset.msgLocal = ""; m.setAttribute("aria-live", "polite");
    depois ? el.after(m) : el.append(m);
    return m;
  }
  function feedbackApi(msg, texto, sucesso = false) {
    if (msg) { msg.className = "msg " + (sucesso ? "ok" : "erro"); msg.setAttribute("role","status"); msg.textContent = texto; }
    else avisar(texto, sucesso ? "ok" : "erro");
  }
  function falhaFatal(e) {
    const area = document.querySelector("main") || document.body;
    const aviso = document.createElement("div"); aviso.className = "card"; aviso.setAttribute("role","alert");
    const t = document.createElement("h2"); t.textContent = "Não foi possível iniciar o PetNet";
    const p = document.createElement("p"); p.textContent = e.message || "Erro inesperado.";
    const b = document.createElement("button"); b.type="button"; b.className="btn btn-ouro"; b.textContent="Tentar novamente"; b.onclick=()=>location.reload();
    const sair=document.createElement("button");sair.type="button";sair.className="btn btn-borda";sair.textContent="Voltar ao login";sair.onclick=()=>{limparSessao();location.assign("index.html");};
    aviso.append(t,p,b,sair); area.replaceChildren(aviso);
  }
// Só confirma sucesso após resposta 2xx. Nunca repete automaticamente gravações.
// Recarregar consulta novamente o servidor; não atualiza uma cópia local como se fosse persistência.
  async function executarApi(op, params, dados, {msg=null, sucesso="Pronto! Alteração salva.", destino=null, recarregar=true, depois=null, senhaConfirmacao=null} = {}) {
    if (ocupado) return false;
    ocupado = true;
    const controles = [...document.querySelectorAll('button:not([disabled]), input[type="submit"]:not([disabled])')];
    controles.forEach(b=>b.disabled=true);
    if (msg) { msg.className="msg"; msg.textContent="Enviando…"; }
    try {
      if(senhaConfirmacao!==null) await confirmarSenha(senhaConfirmacao);
      const resposta = await chamar(op, params, dados);
      if (depois) { const extra = await depois(resposta); if (typeof extra === "string") sucesso = extra; }
      if (sucesso) {
        if (destino || recarregar) sessionStorage.setItem("petnet_api_aviso", sucesso);
        else feedbackApi(msg, sucesso, true);
      }
      if (destino) location.assign(destino);
      else if (recarregar) location.reload();
      return true;
    } catch(e) {
      feedbackApi(msg, e instanceof ErroApi ? e.message : "Não foi possível concluir agora. Tente de novo.");
      if (e.status === 401 && !["login","cadastro"].includes(op) && tokenExpirado()) limparSessao();
      return false;
    } finally { controles.forEach(b=>b.disabled=false); ocupado=false; }
  }

// ---------- Fotos (pets e usuário, guardadas no PostgreSQL) ----------
// <img src> não envia o token JWT; por isso a imagem é baixada com fetch e exibida por URL local (blob:).
  const FOTO_TIPOS = ["image/jpeg", "image/png", "image/webp"];
  const fotosCache = new Map();
  const cabecalhoToken = () => ({ Authorization: `Bearer ${sessionStorage.getItem(TOKEN_KEY) || ""}` });
  const versaoFotoPet = (id) => estadoApi?.fotos?.pets?.[String(id)] ?? null;
  const versaoFotoUsuario = () => estadoApi?.fotos?.usuario ?? null;
  function urlFoto(rota, versao) {
    if (!API || !versao) return Promise.resolve(null);
    const chave = `${rota}?v=${versao}`;
    if (!fotosCache.has(chave)) fotosCache.set(chave, (async () => {
      const url = urlApi(rota); url.searchParams.set("v", versao);
      const r = await fetch(url, { headers: cabecalhoToken(), credentials: "omit", redirect: "error" });
      return r.ok ? URL.createObjectURL(await r.blob()) : null;
    })().catch(() => null));
    return fotosCache.get(chave);
  }
  // Coloca a foto dentro do avatar; sem foto (ou se falhar) fica o ícone ou a inicial.
  async function aplicarFoto(el, rota, versao) {
    if (!el || !versao) return;
    const src = await urlFoto(rota, versao);
    if (!src) return;
    const img = new Image(); img.alt = ""; img.src = src;
    await img.decode().catch(() => {});
    el.replaceChildren(img); el.classList.add("com-foto");
  }
  const aplicarFotosPets = (raiz) => raiz.querySelectorAll("[data-foto-pet]").forEach(el => aplicarFoto(el, `pets/${el.dataset.fotoPet}/foto`, versaoFotoPet(el.dataset.fotoPet)));
  // Recorta no centro (quadrado) e reduz para até 512 px antes de enviar. Com recortar=false, só reduz mantendo a proporção (lado maior = lado).
  async function reduzirImagem(arquivo, lado = 512, recortar = true) {
    if (!arquivo) throw new ErroApi(0, "Escolha uma imagem.");
    if (!FOTO_TIPOS.includes(arquivo.type)) throw new ErroApi(0, "Formato não aceito. Use JPG, PNG ou WebP.");
    if (arquivo.size > 5 * 1024 * 1024) throw new ErroApi(0, "A foto deve ter no máximo 5 MB.");
    let bmp;
    try { bmp = await createImageBitmap(arquivo, { imageOrientation: "from-image" }); }
    catch (_) { throw new ErroApi(0, "Não foi possível ler esta imagem. Tente outro arquivo."); }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (recortar) {
      const corte = Math.min(bmp.width, bmp.height), t = Math.min(lado, corte);
      canvas.width = canvas.height = t; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, (bmp.width - corte) / 2, (bmp.height - corte) / 2, corte, corte, 0, 0, t, t);
    } else {
      const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
      canvas.width = Math.max(1, Math.round(bmp.width * escala)); canvas.height = Math.max(1, Math.round(bmp.height * escala));
      ctx.imageSmoothingQuality = "high"; ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    }
    if (bmp.close) bmp.close();
    const gerar = (tipo) => new Promise(ok => canvas.toBlob(ok, tipo, 0.86));
    let blob = await gerar("image/webp");
    if (!blob || blob.type !== "image/webp") blob = await gerar("image/jpeg");
    if (!blob) throw new ErroApi(0, "Não foi possível preparar a imagem.");
    return blob;
  }
  async function pedirFoto(metodo, rota, body) {
    let r;
    try { r = await fetch(urlApi(rota), { method: metodo, body, headers: { ...cabecalhoToken(), Accept: "application/json" }, credentials: "omit", redirect: "error" }); }
    catch (_) { throw new ErroApi(0, "Não foi possível enviar a foto. Confira sua internet e tente de novo."); }
    if (!r.ok && !(metodo === "DELETE" && r.status === 404)) {
      let detalhe = ""; try { detalhe = (await r.json()).detail || ""; } catch (_) {}
      throw new ErroApi(r.status, detalhe || mensagemApi(r.status));
    }
    return r.status === 204 || metodo === "DELETE" ? null : r.json();
  }
  async function enviarFoto(rota, blob) {
    const dados = new FormData();
    dados.append("foto", blob, blob.type === "image/webp" ? "foto.webp" : "foto.jpg");
    return (await pedirFoto("PUT", rota, dados))?.versao ?? null;
  }
  const removerFoto = (rota) => pedirFoto("DELETE", rota);
  // Envia uma imagem por POST (multipart, campo "foto") com campos extras opcionais.
  async function postarImagem(rota, blob, campos = {}) {
    const dados = new FormData();
    dados.append("foto", blob, blob.type === "image/webp" ? "foto.webp" : "foto.jpg");
    Object.entries(campos).forEach(([k, v]) => { if (v != null && v !== "") dados.append(k, v); });
    return pedirFoto("POST", rota, dados);
  }
  // Miniaturas protegidas: <button data-img-rota="..."> recebe a imagem buscada com o token.
  function carregarImagens(raiz) {
    raiz.querySelectorAll("[data-img-rota]:not([data-img-ok])").forEach(async (el) => {
      el.dataset.imgOk = "1";
      const src = await urlFoto(el.dataset.imgRota, el.dataset.imgRota);
      if (!src) { el.classList.add("img-falhou"); el.setAttribute("aria-label", "Não foi possível carregar a imagem"); return; }
      const img = new Image(); img.alt = el.dataset.imgAlt || ""; img.src = src; img.decoding = "async";
      await img.decode().catch(() => {});
      el.replaceChildren(img); el.classList.add("img-pronta");
    });
  }
  // Avaliações de uma loja (resumo com barras por nota + lista com comentários e respostas). Usado no catálogo.
  function avaliacoesHtml(d) {
    const estrelas = (n) => `<span class="estrelas-nota" role="img" aria-label="Nota ${n} de 5">${[1, 2, 3, 4, 5].map(k => icone("estrela", k <= n ? "ic-preenchido" : "ic-preenchido vazia")).join("")}</span>`;
    const dia = (iso) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
    if (!d.total) return '<p class="dica">Esta loja ainda não recebeu avaliações.</p>';
    const barras = Object.entries(d.notas).sort((a, b) => b[0] - a[0]).map(([n, q]) => `<li><span>${n}</span>${icone("estrela", "ic-preenchido")}<span class="barra-nota" aria-hidden="true"><span style="width:${Math.round(q * 100 / d.total)}%"></span></span><span class="barra-qtd">${q}</span></li>`).join("");
    const itens = d.avaliacoes.map(a => `<li class="avaliacao-item">
        <div class="avaliacao-topo">${estrelas(a.nota)}<strong>${esc(a.autor)}</strong><time datetime="${esc(a.data)}">${esc(dia(a.data))}</time></div>
        ${a.servicos ? `<small class="avaliacao-servicos">${esc(a.servicos)}</small>` : ""}
        ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ""}
        ${a.resposta ? `<div class="resposta-loja"><strong>Resposta da loja</strong><p>${esc(a.resposta)}</p></div>` : ""}
      </li>`).join("");
    return `<div class="avaliacoes-resumo"><div class="avaliacoes-media"><strong>${esc(d.media.toFixed(1).replace(".", ","))}</strong>${estrelas(Math.round(d.media))}<span>${d.total} ${d.total === 1 ? "avaliação" : "avaliações"}</span></div><ul class="avaliacoes-barras" aria-label="Quantidade por nota">${barras}</ul></div>
      <ul class="avaliacoes-lista-itens">${itens}</ul>${d.total > d.avaliacoes.length ? `<p class="dica">Mostrando as ${d.avaliacoes.length} mais recentes.</p>` : ""}`;
  }
  // Visualizador ampliado (um <dialog> só para o site todo). Esc e o botão fecham; o foco volta para a miniatura.
  function abrirVisualizador(src, alt = "") {
    let dlg = document.getElementById("visualizador");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "visualizador"; dlg.className = "visualizador";
      dlg.setAttribute("aria-label", "Imagem ampliada");
      dlg.innerHTML = `<button type="button" class="visualizador-fechar" aria-label="Fechar">${icone("fechar")}</button><img alt="">`;
      dlg.querySelector("button").onclick = () => dlg.close();
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }
    const img = dlg.querySelector("img"); img.src = src; img.alt = alt;
    dlg.showModal(); dlg.querySelector("button").focus();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-img-rota].img-pronta"); if (!b) return;
    abrirVisualizador(b.querySelector("img").src, b.dataset.imgAlt || "");
  });

// ---------- Chat: contador de mensagens não lidas ----------
// Consulta o servidor a cada 30 s (só com a aba visível). A página Mensagens consulta mais rápido.
  function mostrarNaoLidas(total) {
    const bolha = document.getElementById("msgs-novas"), botao = document.getElementById("btn-mensagens");
    if (!bolha || !botao) return;
    const n = Math.max(0, Number(total) || 0);
    bolha.textContent = n > 9 ? "9+" : String(n);
    bolha.hidden = n === 0;
    botao.setAttribute("aria-label", n ? `Mensagens, ${n === 1 ? "1 não lida" : n + " não lidas"}` : "Mensagens");
  }
  function mostrarAvisosNovos(total) {
    const bolha = document.getElementById("avisos-novos"), botao = document.getElementById("btn-avisos");
    if (!bolha || !botao) return;
    const n = Math.max(0, Number(total) || 0);
    bolha.textContent = n > 9 ? "9+" : String(n);
    bolha.hidden = n === 0;
    botao.setAttribute("aria-label", n ? `Notificações, ${n === 1 ? "1 nova" : n + " novas"}` : "Notificações");
  }
  // Atualiza os dois contadores do topo: mensagens (balão) e notificações (sino).
  async function atualizarNaoLidas(forcar = false) {
    if (document.hidden && !forcar) return;
    const [msgs, avisos] = await Promise.allSettled([chamar("chatNaoLidas"), chamar("avisosNaoLidos")]);
    if (msgs.status === "fulfilled") mostrarNaoLidas(msgs.value?.total);
    if (avisos.status === "fulfilled") mostrarAvisosNovos(avisos.value?.total);
  }
  function iniciarContadorMensagens() {
    atualizarNaoLidas();
    setInterval(atualizarNaoLidas, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) atualizarNaoLidas(); });
  }
  // Coloca o número de não lidas nos botões "Conversar" de uma lista de pedidos.
  async function marcarNaoLidasChat(raiz) {
    if (!API || !raiz.querySelector("[data-chat]")) return;
    try {
      const conversas = listaJava(await chamar("chatConversas"));
      for (const c of conversas) {
        if (!c.naoLidas) continue;
        raiz.querySelectorAll(`[data-chat="${CSS.escape(c.pedido + "-" + c.shopId)}"]`).forEach(a => {
          if (a.querySelector(".contador-chat")) return;
          a.insertAdjacentHTML("beforeend", `<span class="contador-chat" aria-label="${c.naoLidas === 1 ? "1 mensagem não lida" : c.naoLidas + " mensagens não lidas"}">${c.naoLidas > 9 ? "9+" : c.naoLidas}</span>`);
        });
      }
    } catch (_) { /* os botões continuam funcionando sem o número */ }
  }
  if (API) {
    window.addEventListener("pageshow", e=>{ if(e.persisted) location.reload(); });
    sessionStorage.removeItem("petnet_logado"); sessionStorage.removeItem("petnet_usuario");
    if(location.protocol==="file:") { falhaFatal(new Error("Abra o site por HTTP(S), não por file://. Use o servidor Java ou localhost:5173, 3000 ou 4200.")); return; }
    if(!sessionStorage.getItem(TOKEN_KEY)||!sessionStorage.getItem(USER_KEY)||tokenExpirado()) {
      limparSessao(); if(pagina!=="login") {location.replace("index.html");return;}
    } else {
      try {estadoApi=await carregarEstado(pagina==="login");}
      catch(e) {
        if(e.status===401 || (e.status===403 && (tokenExpirado() || pagina==="login"))) {limparSessao(); if(pagina!=="login"){location.replace("index.html");return;} erroInicial=e;}
        else if(pagina==="login") {limparSessao();erroInicial=e;}
        else {falhaFatal(e);return;}
      }
    }
  } else if (PETNET_CONFIG.modo!=="demo") {falhaFatal(new Error("Configure modo api ou demo."));return;}

// ===== PetNet - comportamento do site =====
// Identificador legado, sem credenciais de demonstração embutidas.
  const USUARIO = "cosmos";

  const logado = API ? Boolean(estadoApi) : sessionStorage.getItem("petnet_logado") === "sim";
// Dados de quem está logado (nome, telefone e e-mail), guardados ao entrar
  const usuario = API ? (estadoApi?.usuario || {}) : (() => { try { return JSON.parse(sessionStorage.getItem("petnet_usuario")) || {}; } catch (e) { return {}; } })();
// Dono dos dados: cada pet, pet shop e pedido guarda de qual conta ele é
  const DONO = usuario.id || usuario.email || usuario.nome || USUARIO;
// Modo de uso: tutor ou pet shop. Uma conta só; quem tem pet shop troca de modo pelo menu da conta.
// Páginas de um lado só mostram a navegação daquele lado; as demais seguem o modo salvo na conta.
  const LOJISTA = API ? !!usuario.lojista : true;
  const PAGINAS_LOJA = ["recebidos", "meusservicos", "meuspetshops", "petshop"];
  const PAGINAS_TUTOR = ["meus", "pedido", "meuspets", "pet", "catalogo"];
  const MODO = PAGINAS_LOJA.includes(pagina) ? "loja" : PAGINAS_TUTOR.includes(pagina) ? "tutor" : (API && usuario.perfil === "PET_SHOP") ? "loja" : "tutor";
  if (pagina !== "login" && !logado) { location.replace("index.html"); return; }
  if (pagina === "login" && logado) { location.replace("home.html"); return; }
  if (API) {
    const aviso = sessionStorage.getItem("petnet_api_aviso");
    if (aviso) {
      sessionStorage.removeItem("petnet_api_aviso");
      const el = document.createElement("p"); el.className = "card msg ok"; el.setAttribute("role","status"); el.textContent=aviso;
      const area=document.querySelector("main") || document.querySelector(".login-card") || document.body;
      area.prepend(el);
    }
  }

// ---------- Ferramentas ----------
// Sem banco de dados, guardamos tudo no navegador (localStorage).
  const ler = (chave) => {
    if (API) return colecoes[chave] && estadoApi ? structuredClone(estadoApi[colecoes[chave]]) : [];
    try { return JSON.parse(localStorage.getItem(chave)) || []; } catch (e) { return []; }
  };
  const salvar = (chave, valor) => { if (API) throw new Error("Persistência local proibida no modo API"); localStorage.setItem(chave, JSON.stringify(valor)); };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const novoId = () => globalThis.crypto?.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
  const dataBR = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d).split("-").reverse().join("/") : "Data não informada";
  const TIPOS_DEMO = { banho: "Banho e Tosa", vet: "Veterinário", hosp: "Hospedagem", sitter: "Pet Sitter", creche: "Creche", passeio: "Passeio" };
  const TIPOS = API ? Object.fromEntries((estadoApi?.servicos||[]).map(s=>[s.id,s.nome])) : TIPOS_DEMO;

// Valida o CPF conferindo os dois dígitos verificadores.
  function cpfValido(c) {
    const d = String(c || "").replace(/\D/g, "");
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (let t = 9; t < 11; t++) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== Number(d[t])) return false;
    }
    return true;
  }

  const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
  const ufValida = (uf) => UFS.includes(String(uf || "").trim().toUpperCase());
  function opcoesUF(valor = "") {
    return '<option value="">Selecione</option>' + UFS.map(uf => `<option value="${uf}"${uf === String(valor).toUpperCase() ? " selected" : ""}>${uf}</option>`).join("");
  }
  const cnpjLimpo = valor => String(valor || "").toUpperCase().replace(/[.\/\-\s]/g, "");
  function formatarCnpj(valor) {
    const d = String(valor || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0,14);
    return [d.slice(0,2), d.slice(2,5), d.slice(5,8)].filter(Boolean).join(".") + (d.length > 8 ? "/" + d.slice(8,12) : "") + (d.length > 12 ? "-" + d.slice(12) : "");
  }
  function cnpjValido(valor) {
    const d = cnpjLimpo(valor);
    if (!/^[A-Z0-9]{12}\d{2}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
    for (let n = 12; n <= 13; n++) {
      let soma = 0, peso = 2;
      for (let i = n - 1; i >= 0; i--) { soma += (d.charCodeAt(i) - 48) * peso; peso = peso === 9 ? 2 : peso + 1; }
      const resto = soma % 11;
      if (Number(d[n]) !== (resto < 2 ? 0 : 11 - resto)) return false;
    }
    return true;
  }
  const telefoneValido = (valor) => /^[1-9]\d(?:[2-5]\d{7}|9\d{8})$/.test(String(valor || "").replace(/\D/g, ""));
  const telefoneWhatsApp = (valor) => {
    const d = String(valor || "").replace(/\D/g, "");
    return d.length === 12 || d.length === 13 ? d : "55" + d;
  };
  const dataLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const horarioValido = (data, hora) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data || "") || !/^\d{2}:\d{2}$/.test(hora || "")) return false;
    const d = new Date(`${data}T${hora}:00`);
    return Number.isFinite(+d) && dataLocal(d) === data && d.getHours() === Number(hora.slice(0,2)) && d.getMinutes() === Number(hora.slice(3)) && +d >= Math.floor(Date.now() / 60000) * 60000;
  };
  function novoProtocolo(pedidos) {
    const usados = new Set(pedidos.map(p => p.protocolo));
    let n = 1000;
    while (usados.has(`#PN-${n}`)) n++;
    return `#PN-${n}`;
  }

// Recupera os dados mais recentes da conta, sem depender dos dados antigos da sessão.
// O login de teste também ganha um perfil editável, salvo separadamente no navegador.
  function contaLegada() {
    if (API) return null;
    try { const c = JSON.parse(localStorage.getItem("petnet_conta_teste")); return c && cpfValido(c.cpf) && c.email && c.senha ? {...c, id: USUARIO} : null; } catch (_) { return null; }
  }
  function contasComLegado() { const contas = ler("petnet_contas"); const legado = contaLegada(); return legado ? [...contas, legado] : contas; }
  function contaAtual() {
    if (API) return { ...usuario };
    if (DONO === USUARIO) {
      let teste;
      try { teste = JSON.parse(localStorage.getItem("petnet_conta_teste")) || null; } catch (e) { teste = null; }
      if (!teste) {
        teste = { id: USUARIO, nome: usuario.nome || USUARIO, cpf: usuario.cpf || "", telefone: usuario.telefone || "", email: usuario.email || "", endereco: usuario.endereco || null, senha: "" };
        localStorage.setItem("petnet_conta_teste", JSON.stringify(teste));
      }
      return { ...teste, id: USUARIO };
    }

    const contas = ler("petnet_contas");
    const conta = contas.find((c) => (c.id || c.email) === DONO)
        || contas.find((c) => !c.id && (c.email === usuario.email || c.email === usuario.id));
    return conta ? { ...conta, id: conta.id || conta.email || DONO } : { ...usuario, id: DONO, senha: "" };
  }

// Atualiza o cadastro e a sessão sem trocar o identificador interno da conta.
// Assim, mudar o e-mail não desassocia pets, pet shops ou pedidos já cadastrados.
  function salvarContaAtual(conta) {
    if (API) throw new Error("Use a operação perfil da API");
    const atualizada = { ...conta, id: conta.id || DONO };
    if (DONO === USUARIO) {
      localStorage.setItem("petnet_conta_teste", JSON.stringify(atualizada));
    } else {
      const contas = ler("petnet_contas");
      const indice = contas.findIndex((c) => (c.id || c.email) === DONO || c.email === conta.emailAntigo);
      delete atualizada.emailAntigo;
      if (indice >= 0) contas[indice] = atualizada;
      else contas.push(atualizada);
      salvar("petnet_contas", contas);
    }
    sessionStorage.setItem("petnet_usuario", JSON.stringify({
      id: atualizada.id, nome: atualizada.nome, cpf: atualizada.cpf,
      telefone: atualizada.telefone, email: atualizada.email, endereco: atualizada.endereco || null
    }));
    return atualizada;
  }

// Regra de segurança: a conta que criou o pedido não pode atendê-lo usando
// nenhum pet shop da própria conta. Comparamos os IDs internos dos donos,
// e não nomes ou e-mails, porque esses dados podem ser alterados. A função
// também reconhece registros antigos que ainda guardavam o e-mail como dono.
  const donoCanonico = (valor) => {
    const id = String(valor || "").trim();
    if (!id) return "";
    const atual = contaAtual();
    if ([DONO, usuario.id, usuario.email, atual.id, atual.email].filter(Boolean).includes(id)) return DONO;
    const conta = ler("petnet_contas").find((c) => c.id === id || String(c.email || "").toLowerCase() === id.toLowerCase());
    if (conta) return conta.id || conta.email || id;
    if (DONO === USUARIO) {
      const teste = atual;
      if ([USUARIO, teste.id, teste.email].filter(Boolean).includes(id)) return USUARIO;
    }
    return id;
  };

// Dados antigos sem dono passam a pertencer à conta atual; registros que usavam e-mail
// como dono são normalizados para o ID interno correspondente, sem perder seus vínculos.
  if (!API && logado) ["petnet_pets", "petnet_petshops", "petnet_pedidos", "petnet_avaliacoes"].forEach((k) => {
    const itens = ler(k).map((x) => {
      const donoAtualizado = x.dono ? donoCanonico(x.dono) : DONO;
      return x.dono === donoAtualizado ? x : { ...x, dono: donoAtualizado };
    });
    salvar(k, itens);
  });

// Converte os aceites antigos (um por pedido/pet shop) para um por pet/serviço.
// Pedidos antigos não são apagados: cada aceite antigo é desdobrado para os serviços do pedido.
  function migrarPedidos() {
    const pedidos = ler("petnet_pedidos");
    let mudou = false;

    pedidos.forEach((p) => {
      if (!p.id) {
        p.id = novoId();
        mudou = true;
      }
      if (!Array.isArray(p.itens)) {
        p.itens = [];
        mudou = true;
      }
      if (!Array.isArray(p.solicitacoes)) {
        p.solicitacoes = [];
        mudou = true;
      }

      p.itens.forEach((it, indicePet) => {
        if (!it.petId) {
          it.petId = it.id || `${p.id}-pet-${indicePet + 1}`;
          mudou = true;
        }
        if (!Array.isArray(it.servicos)) {
          it.servicos = [];
          mudou = true;
        }
      });

      const antigos = Array.isArray(p.aceites) ? p.aceites : [];
      const convertidos = [];

      antigos.forEach((a) => {
        if (!a || typeof a !== "object") return;

        // O formato novo já identifica o pet e o serviço aceito.
        if (a.petId && a.servico) {
          const pet = p.itens.find((it) => it.petId === a.petId);
          convertidos.push({
            ...a,
            petNome: a.petNome || (pet && pet.nome) || "Pet",
            // Aceites gravados em versões anteriores já foram confirmados pelo fluxo antigo.
            confirmado: a.confirmado !== false,
            concluido: Boolean(a.concluido),
            concluidoEm: a.concluidoEm || null,
          });
          return;
        }

        // No formato antigo, aceitar significava aceitar todos os serviços do pedido.
        p.itens.forEach((it) => {
          it.servicos.forEach((servico) => {
            convertidos.push({
              petshop: a.petshop,
              nome: a.nome || "Pet shop",
              petId: it.petId,
              petNome: it.nome || "Pet",
              servico,
              confirmado: true,
              concluido: Boolean(a.concluido),
              concluidoEm: a.concluidoEm || null,
            });
          });
        });
        mudou = true;
      });

      // Evita duplicar o mesmo serviço caso os dados já tenham sido parcialmente migrados.
      const unicos = new Map();
      convertidos.forEach((a) => {
        const chave = `${a.petshop}::${a.petId}::${a.servico}`;
        const existente = unicos.get(chave);
        if (!existente) {
          unicos.set(chave, a);
        } else if (a.concluido && !existente.concluido) {
          existente.concluido = true;
          existente.concluidoEm = a.concluidoEm || existente.concluidoEm || null;
          mudou = true;
        }
      });

      const novosAceites = [...unicos.values()];
      if (!Array.isArray(p.aceites) || JSON.stringify(p.aceites) !== JSON.stringify(novosAceites)) {
        p.aceites = novosAceites;
        mudou = true;
      }
    });

    if (mudou) salvar("petnet_pedidos", pedidos);
  }
  if (!API) migrarPedidos();

// Só os itens da conta atual, guardando a posição original (para poder remover).
  const doDono = (chave) => ler(chave).map((x, i) => ({ x, i })).filter(({ x }) => x.dono === DONO);

// Consultas usadas nas telas de pedidos e serviços.
// O pet shop precisa oferecer TODOS os serviços de TODOS os pets para enviar uma proposta.
  const todosServicosPedido = (p) => (p.itens || []).flatMap((it) => (it.servicos || []).map((servico) => ({
    petId: it.petId, petNome: it.nome || "Pet", servico
  })));
  const petshopOfereceTodos = (p, c) => {
    const solicitados = todosServicosPedido(p);
    const oferecidos = Array.isArray(c.tipos) ? c.tipos : [];
    return solicitados.length > 0 && solicitados.every((item) => oferecidos.includes(item.servico));
  };
  const solicitacoesDoPetShop = (p, petshopId) =>
      (Array.isArray(p.solicitacoes) ? p.solicitacoes : []).filter((s) => s.petshop === petshopId);
  const solicitacaoDoPetShop = (p, petshopId) => {
    const lista = solicitacoesDoPetShop(p, petshopId);
    return lista.length ? lista[lista.length - 1] : null;
  };
  const aceitesDoPetShop = (p, petshopId) =>
      (Array.isArray(p.aceites) ? p.aceites : []).filter((a) => a.petshop === petshopId && a.confirmado !== false);
  const aceitesDaSolicitacao = (p, solicitacaoId) =>
      (Array.isArray(p.aceites) ? p.aceites : []).filter((a) => a.solicitacaoId === solicitacaoId);
  const aceiteDoServico = (p, petshopId, petId, servico) =>
      (Array.isArray(p.aceites) ? p.aceites : []).find((a) => a.petshop === petshopId && a.petId === petId && a.servico === servico);

  const donoDoPetShop = (petshopId) => {
    const cadastro = ler("petnet_petshops").find((c) => c.id === petshopId);
    return cadastro && cadastro.dono ? cadastro.dono : null;
  };
  const pedidoDoMesmoDonoDoPetShop = (p, c) => Boolean(p && c && donoCanonico(p.dono) && donoCanonico(c.dono) && donoCanonico(p.dono) === donoCanonico(c.dono));
  const propostaDoProprioDono = (p, solicitacao) => {
    if (!p || !solicitacao) return false;
    const donoShop = solicitacao.donoPetshop || donoDoPetShop(solicitacao.petshop);
    return Boolean(p.dono && donoShop && donoCanonico(p.dono) === donoCanonico(donoShop));
  };
  const aceiteDoProprioDono = (p, aceite) => {
    if (!p || !aceite) return false;
    const solicitacao = aceite.solicitacaoId
        ? (p.solicitacoes || []).find((s) => s.id === aceite.solicitacaoId)
        : null;
    const donoShop = aceite.donoPetshop || (solicitacao && solicitacao.donoPetshop) || donoDoPetShop(aceite.petshop);
    return Boolean(p.dono && donoShop && donoCanonico(p.dono) === donoCanonico(donoShop));
  };

// Um pedido cancelado continua no histórico, mas não pode mais receber propostas.
  const pedidoCancelado = (p) => Boolean(p && (p.cancelado === true || p.status === "cancelado" || p.canceladoEm));
// Só uma confirmação válida, feita por um pet shop de outra conta, bloqueia o cancelamento.
// Também reconhece aceites antigos, mas ignora registros da própria conta do cliente.
  const pedidoJaConfirmado = (p) => Boolean(p && (
      (Array.isArray(p.solicitacoes) && p.solicitacoes.some((s) => s.status === "confirmada" && !propostaDoProprioDono(p, s))) ||
      (Array.isArray(p.aceites) && p.aceites.some((a) => a && a.confirmado !== false && !aceiteDoProprioDono(p, a)))
  ));
// Corrige propostas pendentes criadas indevidamente após uma confirmação antiga.
  if (!API && logado) {
    const pedidos = ler("petnet_pedidos");
    let mudou = false;
    pedidos.forEach(p => {
      if (!pedidoJaConfirmado(p)) return;
      (p.solicitacoes || []).filter(s => s.status === "aguardando_cliente").forEach(s => { s.status = "nao_selecionada"; mudou = true; });
    });
    if (mudou) salvar("petnet_pedidos", pedidos);
  }
  const temPropostaDoPetShop = (p, petshopId) => {
    const solicitacao = solicitacaoDoPetShop(p, petshopId);
    if (solicitacao && ["aguardando_cliente", "confirmada", "recusada_cliente", "nao_selecionada"].includes(solicitacao.status)) return true;
    // Registros de versões antigas já equivalem a uma proposta aceita.
    return aceitesDoPetShop(p, petshopId).length > 0;
  };
  function linkZapSolicitacao(p, c) {
    const resumo = todosServicosPedido(p).map((item) =>
        `${item.petNome}: ${TIPOS[item.servico] || item.servico}`).join("; ");
    const texto = `Olá, ${p.nome}! Aqui é do ${c.nome}, pela PetNet. Analisamos seu pedido ${p.protocolo} e oferecemos todos os serviços solicitados (${resumo}). Enviamos uma proposta para você. Para confirmar o atendimento, entre na PetNet e acesse Meus pedidos. Vamos combinar os detalhes por aqui!`;
    const telefone = String(p.whatsapp || "").replace(/\D/g, "");
    const telefoneComPais = telefoneWhatsApp(telefone);
    return "https://wa.me/" + telefoneComPais + "?text=" + encodeURIComponent(texto);
  }

// Compara textos sem se importar com maiúsculas, acentos ou espaços repetidos (usado no login pelo nome)
  const normalizar = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// Endereços completos são salvos no navegador para a demonstração do front-end.
// A compatibilidade regional usa município + UF: não é cálculo de distância por GPS.
  function enderecoCompleto(endereco) {
    if (!endereco) return false;
    return String(endereco.cep || "").replace(/\D/g, "").length === 8
        && Boolean(String(endereco.logradouro || "").trim())
        && Boolean(String(endereco.numero || "").trim())
        && Boolean(String(endereco.bairro || "").trim())
        && Boolean(String(endereco.cidade || "").trim())
        && ufValida(endereco.uf);
  }
  function mesmaRegiao(enderecoA, enderecoB) {
    if (!enderecoCompleto(enderecoA) || !enderecoCompleto(enderecoB)) return false;
    return normalizar(enderecoA.cidade) === normalizar(enderecoB.cidade)
        && normalizar(enderecoA.uf) === normalizar(enderecoB.uf);
  }
  function mascaraCep(campo) {
    if (!campo) return;
    campo.oninput = () => {
      campo.value = campo.value.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
    };
  }
  function aplicarUfMaiuscula(campo) {
    if (!campo) return;
    if (campo.tagName === "SELECT") { const valor = campo.value; campo.innerHTML = opcoesUF(valor); }
  }
  function enderecoDoPedido(pedido) {
    return pedido && (pedido.enderecoCliente || pedido.endereco || null);
  }
  function textoRegiao(endereco) {
    return endereco && endereco.cidade && endereco.uf ? `${endereco.cidade}/${String(endereco.uf).toUpperCase()}` : "Região não informada";
  }

// Máscara de telefone: formata enquanto a pessoa digita
  function mascaraTel(campo) {
    campo.oninput = () => {
      campo.value = campo.value.replace(/\D/g, "").slice(0, 11).replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4,5})(\d{4})$/, "$1-$2");
    };
  }
// Máscara de CPF: 000.000.000-00
  function mascaraCpf(campo) {
    campo.oninput = () => {
      campo.value = campo.value.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    };
  }
// Clique em "Remover": apaga o item da posição data-i
  function ligarRemover(el, chave, depois, pergunta) {
    el.addEventListener("click", async (e) => {
      const b = e.target.closest(".rem");
      if (!b) return;
      if (pergunta && !(await perguntar(pergunta, { confirmar: "Remover", perigo: true }))) return;
      const v = ler(chave);
      v.splice(+b.dataset.i, 1);
      salvar(chave, v);
      depois();
    });
  }
// Detalhes de data e horário do pedido, compartilhados entre as telas.
  function linhaDataPedido(p) {
    return `<p>📅 ${p.data ? dataBR(p.data) : "Data não informada"}${p.hora ? ` às ${esc(p.hora)}` : ""}</p>`;
  }

// Link do WhatsApp com mensagem pronta e somente os serviços aceitos por este pet shop.
  function linkZap(p, c, selecionados) {
    const registros = Array.isArray(selecionados) ? selecionados : aceitesDoPetShop(p, c.id);
    const resumo = registros.map((a) => {
      const pet = (p.itens || []).find((it) => it.petId === a.petId);
      const nomePet = (pet && pet.nome) || a.petNome || "Pet";
      return `${nomePet}: ${TIPOS[a.servico] || a.servico}`;
    }).join("; ");
    const texto = `Olá, ${p.nome}! Aqui é do ${c.nome}, pela PetNet. Vimos o seu pedido ${p.protocolo} (${resumo || "serviços do seu pedido"}) e podemos atender. Vamos combinar os detalhes?`;
    const telefone = String(p.whatsapp || "").replace(/\D/g, "");
    const telefoneComPais = telefoneWhatsApp(telefone);
    return "https://wa.me/" + telefoneComPais + "?text=" + encodeURIComponent(texto);
  }

// Catálogo: o tutor chama a loja. A resposta de POST fluxo/pedidos/:id/contatos traz os dados da mensagem.
  function dataHoraTexto(v) {
    if (v == null || v === "") return "";
    const d = typeof v === "number" ? new Date(v) : new Date(String(v).replace(" ", "T"));
    return Number.isFinite(+d) ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : String(v);
  }
  // Valor para <input type="datetime-local"> no fuso do navegador (vazio se a data não existir ou já passou).
  function paraCampoDataHora(v) {
    if (v == null || v === "") return "";
    const d = typeof v === "number" ? new Date(v) : new Date(String(v).replace(" ", "T"));
    if (!Number.isFinite(+d) || +d < Date.now()) return "";
    const z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
  }
  function linkZapLoja(r) {
    const itens = (r.itens || []).map(i => `- ${i.pet}: ${i.servico}`).join("\n");
    const quando = dataHoraTexto(r.agendamento);
    const texto = `Olá, ${r.loja}! Sou ${r.cliente} e encontrei vocês no catálogo da PetNet. Gostaria de atendimento para o pedido #PN-${r.pedido}:\n${itens}`
      + (quando ? `\nData desejada: ${quando}` : "")
      + (r.observacoes ? `\nObservações: ${r.observacoes}` : "")
      + `\nSe puderem atender, enviem a proposta pela PetNet em Pedidos recebidos.`;
    return "https://wa.me/" + telefoneWhatsApp(r.telefone) + "?text=" + encodeURIComponent(texto);
  }
  // Abre o WhatsApp numa aba reservada no clique (evita bloqueio de pop-up após a chamada à API).
  function reservarAba() { const w = window.open("", "_blank"); if (w) w.opener = null; return w; }
  function botaoZap(href, texto = "Abrir WhatsApp") {
    const a = document.createElement("a"); a.className = "btn btn-ouro"; a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = texto; return a;
  }

// Serviços exibidos ao pet shop. A proposta só pode ser enviada quando todos forem oferecidos.
  function corpoPedidoRecebido(p, c) {
    const oferecidos = Array.isArray(c.tipos) ? c.tipos : [];
    const solicitacao = solicitacaoDoPetShop(p, c.id);
    return linhaDataPedido(p) + (p.itens || []).map((it) => {
      const servicos = (it.servicos || []).map((servico) => {
        const aceite = aceiteDoServico(p, c.id, it.petId, servico);
        let texto = "Disponível";
        let classe = "";
        if (!oferecidos.includes(servico)) {
          texto = "Não oferecido";
          classe = "indisponivel";
        } else if (aceite && aceite.confirmado !== false) {
          texto = aceite.concluido ? "Concluído" : "Confirmado pelo cliente";
          classe = aceite.concluido ? "concluido" : "aceito";
        } else if (solicitacao && solicitacao.status === "aguardando_cliente") {
          texto = "Aguardando cliente";
          classe = "aguardando";
        } else if (solicitacao && solicitacao.status === "recusada_cliente") {
          texto = "Proposta recusada";
          classe = "indisponivel";
        } else if (solicitacao && solicitacao.status === "nao_selecionada") {
          texto = "Outra proposta escolhida";
          classe = "indisponivel";
        }
        return `<span class="chip ${classe}">${esc(TIPOS[servico] || servico)} · ${texto}</span>`;
      }).join("");

      return `<div class="linha-pet">
      <strong>${esc(it.nome)}</strong> <small>${esc(it.especie)} · ${esc(it.raca)} · ${esc(it.peso)} kg</small>
      <div class="servicos-pedido">${servicos}</div>
      ${it.medico ? `<p class="info-linha">${icone("remedio")}<span>${esc(it.medico)}</span></p>` : ""}
    </div>`;
    }).join("") + (p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : "");
  }

// Resumo por serviço para o cliente acompanhar propostas, confirmações e conclusões.
  function corpoPedidoCliente(p) {
    return linhaDataPedido(p) + (p.itens || []).map((it) => {
      const servicos = (it.servicos || []).map((servico) => {
        const registros = (p.aceites || []).filter((a) => a.petId === it.petId && a.servico === servico);
        const situacao = pedidoCancelado(p)
            ? '<span class="status-texto pendente">Pedido cancelado</span>'
            : registros.length
                ? `<div class="aceites-cliente">${registros.map((a) => {
                  const sol = (p.solicitacoes || []).find((s) => s.id === a.solicitacaoId);
                  let texto;
                  let classe;
                  if (aceiteDoProprioDono(p, a) || (sol && propostaDoProprioDono(p, sol))) {
                    texto = "Seu próprio pet shop não pode atender este pedido";
                    classe = "pendente";
                  } else if (a.confirmado !== false) {
                    texto = a.concluido ? "Concluído" : "Confirmado por você";
                    classe = a.concluido ? "feito" : "andamento";
                  } else if (sol && sol.status === "nao_selecionada") {
                    texto = "Outra proposta escolhida";
                    classe = "pendente";
                  } else if (sol && sol.status === "recusada_cliente") {
                    texto = "Proposta recusada";
                    classe = "pendente";
                  } else if (sol && sol.status === "cancelada_cliente") {
                    texto = "Pedido cancelado pelo cliente";
                    classe = "pendente";
                  } else {
                    texto = "Aguardando sua confirmação";
                    classe = "pendente";
                  }
                  return `<span class="status-texto ${classe}">${esc(a.nome || "Pet shop")} · ${texto}</span>`;
                }).join("")}</div>`
                : '<span class="status-texto pendente">Aguardando pet shop</span>';
        return `<div class="status-servico"><span class="chip">${esc(TIPOS[servico] || servico)}</span>${situacao}</div>`;
      }).join("");

      return `<div class="linha-pet">
      <strong>${esc(it.nome)}</strong> <small>${esc(it.especie)} · ${esc(it.raca)} · ${esc(it.peso)} kg</small>
      <div class="lista-status-servicos">${servicos}</div>
      ${it.medico ? `<p class="info-linha">${icone("remedio")}<span>${esc(it.medico)}</span></p>` : ""}
    </div>`;
    }).join("") + (p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : "");
  }

  function statusPedido(p) {
    if (pedidoCancelado(p)) return { texto: "Cancelado", classe: "laranja" };
    const solicitacaoConfirmada = (p.solicitacoes || []).find((s) => s.status === "confirmada" && !propostaDoProprioDono(p, s));
    if (solicitacaoConfirmada) {
      const registros = aceitesDaSolicitacao(p, solicitacaoConfirmada.id);
      if (registros.length && registros.every((a) => a.concluido)) return { texto: "Concluído", classe: "verde" };
      return { texto: "Confirmado", classe: "verde" };
    }

    // Compatibilidade com pedidos aceitos antes da etapa de propostas ao cliente.
    const antigosConfirmados = (p.aceites || []).filter((a) => a.confirmado !== false && !aceiteDoProprioDono(p, a));
    const totalServicos = todosServicosPedido(p).length;
    if (antigosConfirmados.length && antigosConfirmados.every((a) => a.concluido) && antigosConfirmados.length >= totalServicos) {
      return { texto: "Concluído", classe: "verde" };
    }
    if (antigosConfirmados.length >= totalServicos && totalServicos > 0) {
      return { texto: "Confirmado", classe: "verde" };
    }
    if (antigosConfirmados.length) {
      return { texto: "Parcialmente confirmado", classe: "laranja" };
    }
    if ((p.solicitacoes || []).some((s) => s.status === "aguardando_cliente" && !propostaDoProprioDono(p, s))) {
      return { texto: "Aguardando sua confirmação", classe: "laranja" };
    }
    return { texto: "Pendente", classe: "laranja" };
  }

// ---------- Cabeçalho (igual em todas as páginas) ----------
// Conta pedidos completos e compatíveis que ainda não receberam proposta daquele pet shop.
  function calcularNovos() {
    if(API) return (estadoApi?.petshops?.length ? (estadoApi.disponiveis||[]).filter(p=>!(p.ofertas||[]).some(o=>o.pendente||o.aceita)).length : 0);
    const casas = doDono("petnet_petshops").map(({ x }) => x);
    const recusas = ler("petnet_recusas");
    const pedidos = ler("petnet_pedidos");
    const novos = casas.length ? pedidos.filter((p) => !pedidoCancelado(p) && !pedidoJaConfirmado(p) && casas.some((c) => {
      const recusado = recusas.some((r) => r.pedido === p.id && r.petshop === c.id);
      return mesmaRegiao(enderecoDoPedido(p), c.endereco) && !pedidoDoMesmoDonoDoPetShop(p, c) && !recusado && petshopOfereceTodos(p, c) && !temPropostaDoPetShop(p, c.id);
    })).length : 0;
    return novos;
  }
  function contarNovos() {
    const bolha = document.getElementById("novos");
    if (!bolha) return;
    const novos = calcularNovos();
    bolha.textContent = novos > 9 ? "9+" : novos;
    bolha.hidden = novos === 0;
  }

  // Ícones de linha (traço 1.9, cantos arredondados) usados em todo o site.
  const ICONES = {
    inicio: '<path d="m3 10.5 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>',
    catalogo: '<path d="M3 9.5 4.6 4h14.8L21 9.5"/><path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12.2V20h14v-7.8"/><path d="M10 20v-5h4v5"/>',
    pedidos: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 3h6v3H9z"/><path d="M9 11h6M9 15h4"/>',
    pets: '<circle cx="5.5" cy="10.5" r="1.8"/><circle cx="9.3" cy="6" r="1.8"/><circle cx="14.7" cy="6" r="1.8"/><circle cx="18.5" cy="10.5" r="1.8"/><path d="M12 12.2c-2.9 0-5.8 3.4-5.8 6 0 1.7 1.3 2.6 2.8 2.6 1.2 0 1.9-.6 3-.6s1.8.6 3 .6c1.5 0 2.8-.9 2.8-2.6 0-2.6-2.9-6-5.8-6z"/>',
    perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    caixa: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    servicos: '<path d="m4 7 2 2 4-4"/><path d="M13 7h7"/><path d="m4 16 2 2 4-4"/><path d="M13 16h7"/>',
    loja: '<path d="M4 10v10h16V10"/><path d="M2.5 10 5 4h14l2.5 6z"/><path d="M9.5 20v-5h5v5"/>',
    ajuda: '<path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3.5 21l1.4-4.9A8.5 8.5 0 1 1 21 12z"/><path d="M9.8 9.6a2.3 2.3 0 0 1 4.4.9c0 1.5-2.2 2-2.2 3.2"/><path d="M12 16.6h.01"/>',
    sair: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="m10 17-5-5 5-5"/><path d="M5 12h11"/>',
    seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    local: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    telefone: '<path d="M5 4h3.5l2 5-2.4 1.5a11 11 0 0 0 5.4 5.4L15 13.5l5 2V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    conversa: '<path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3.5 21l1.4-4.9A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    estrela: '<path d="M12 2.8l2.8 5.8 6.4.8-4.7 4.4 1.2 6.3L12 17l-5.7 3.1 1.2-6.3-4.7-4.4 6.4-.8z"/>',
    escudo: '<path d="M12 3 5 6v5.5c0 4.2 2.9 7.8 7 9.5 4.1-1.7 7-5.3 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    olho: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
    olhoFechado: '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.6 9.6 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.8 3.6M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 7 9.5 7c1.8 0 3.3-.6 4.6-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    cadeado: '<rect x="4.5" y="10" width="15" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    filtro: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    cachorro: '<path d="M7 8.5a5 5 0 0 1 10 0V14a5 5 0 0 1-10 0z"/><path d="M7.2 9 4.3 7.4a1 1 0 0 0-1.4.7L2.2 12c-.2 1 .8 1.7 1.6 1.2L7 11.6"/><path d="m16.8 9 2.9-1.6a1 1 0 0 1 1.4.7l.7 3.9c.2 1-.8 1.7-1.6 1.2L17 11.6"/><path d="M10 11h.01M14 11h.01"/><path d="M11 14.6h2l-1 1.1z"/>',
    gato: '<path d="M5 9.5 5.6 3.4l4 3.1h4.8l4-3.1.6 6.1c.6 1 1 2.2 1 3.5 0 4.3-3.6 7-8 7s-8-2.7-8-7c0-1.3.4-2.5 1-3.5z"/><path d="M9 12.5h.01M15 12.5h.01"/><path d="M11.2 15.2h1.6L12 16.1z"/>',
    ave: '<path d="M15.5 7.5h.01"/><path d="M13.5 4.6a4 4 0 0 1 5 2.3L21 8l-2.4.9A7.5 7.5 0 0 1 11 18H4l3.4-3.4A7.5 7.5 0 0 1 13.5 4.6z"/><path d="m8.5 14 4-4"/><path d="M10 18v3M13 17.6V21"/>',
    voltar: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    lixeira: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    remedio: '<path d="M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7z"/><path d="m8.5 8.5 7 7"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    seta_dir: '<path d="m9 6 6 6-6 6"/>',
    imagem: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
    repetir: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
    carro: '<path d="M4 16.5V12l2.2-5h11.6l2.2 5v4.5"/><path d="M4 12h16"/><path d="M3 16.5h18"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    dinheiro: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
    sino: '<path d="M6 9.5a6 6 0 0 1 12 0c0 4.5 1.8 6.5 2.5 7.5h-17c.7-1 2.5-3 2.5-7.5"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    enviar: '<path d="M21 3 10.5 13.5"/><path d="m21 3-6.5 18-4-7.5L3 9.5z"/>',
    documento: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    alerta: '<path d="M10.3 4.2 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><path d="M12 17.2h.01"/>'
  };
  const iconeEspecie = (especie) => icone(especie === "Cachorro" ? "cachorro" : especie === "Gato" ? "gato" : especie === "Ave" ? "ave" : "pets");
  const idadePet = (nasc) => {
    const dia = String(nasc || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return "";
    const [a, m, d] = dia.split("-").map(Number), hoje = new Date();
    let meses = (hoje.getFullYear() - a) * 12 + (hoje.getMonth() + 1 - m) - (hoje.getDate() < d ? 1 : 0);
    if (meses < 0) return "";
    if (meses < 12) return meses <= 1 ? "1 mês" : `${meses} meses`;
    const anos = Math.floor(meses / 12);
    return anos === 1 ? "1 ano" : `${anos} anos`;
  };
  const icone = (nome, classe = "") => `<svg class="ic${classe ? " " + classe : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONES[nome] || ""}</svg>`;

// ---------- Modal do PetNet (substitui alert e confirm do navegador) ----------
// Um pedido de cada vez: se dois chegam juntos, o segundo espera o primeiro fechar.
  let filaModal = Promise.resolve();
  function abrirModal({ titulo, texto = "", tom = "pergunta", confirmar = "OK", cancelar = null }) {
    const mostrar = () => new Promise((resolver) => {
      const dlg = document.createElement("dialog");
      dlg.className = `modal modal-${tom}`;
      dlg.setAttribute("aria-labelledby", "modal-titulo");
      if (texto) dlg.setAttribute("aria-describedby", "modal-texto");
      const ic = { pergunta: "ajuda", perigo: "alerta", ok: "check", erro: "alerta", aviso: "alerta" }[tom] || "ajuda";
      dlg.innerHTML = `<span class="modal-ic">${icone(ic)}</span>
        <h2 id="modal-titulo"></h2>${texto ? '<p id="modal-texto"></p>' : ""}
        <div class="modal-acoes">${cancelar ? `<button type="button" class="btn btn-borda" data-r="0"></button>` : ""}<button type="button" class="btn ${tom === "perigo" ? "btn-perigo-cheio" : "btn-ouro"}" data-r="1"></button></div>`;
      dlg.querySelector("h2").textContent = titulo;
      if (texto) dlg.querySelector("p").textContent = texto;
      dlg.querySelector('[data-r="1"]').textContent = confirmar;
      if (cancelar) dlg.querySelector('[data-r="0"]').textContent = cancelar;
      let resposta = false;
      dlg.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-r]");
        if (b) { resposta = b.dataset.r === "1"; dlg.close(); }
        else if (e.target === dlg) dlg.close();
      });
      dlg.addEventListener("close", () => { dlg.remove(); resolver(cancelar ? resposta : true); });
      document.body.append(dlg);
      dlg.showModal();
      (dlg.querySelector(tom === "perigo" && cancelar ? '[data-r="0"]' : '[data-r="1"]')).focus();
    });
    const vez = filaModal.then(mostrar);
    filaModal = vez.catch(() => {});
    return vez;
  }
  const perguntar = (titulo, { texto = "", confirmar = "Confirmar", cancelar = "Cancelar", perigo = false } = {}) =>
    abrirModal({ titulo, texto, tom: perigo ? "perigo" : "pergunta", confirmar, cancelar });
  const avisar = (texto, tom = "aviso") =>
    abrirModal({ titulo: { ok: "Pronto!", erro: "Não foi possível concluir" }[tom] || "Atenção", texto, tom, confirmar: "Entendi" });
  // Pergunta de cada botão de ação dos pedidos (data-acao); o rótulo do botão completa as que dependem de valor ou serviço.
  function perguntaAcao(op, b) {
    const rotulo = (b.dataset.confirmar || b.textContent).trim();
    return {
      fluxoAceitar: ["Aceitar esta proposta?", { texto: "O pet shop será avisado e o atendimento fica confirmado.", confirmar: "Aceitar proposta" }],
      fluxoRecusar: ["Recusar esta proposta?", { texto: "O pet shop será avisado.", confirmar: "Recusar", perigo: true }],
      fluxoCancelar: ["Cancelar este pedido?", { texto: "Os pet shops deixam de vê-lo, mas ele continua no seu histórico.", confirmar: "Cancelar pedido", cancelar: "Voltar", perigo: true }],
      fluxoConcluir: ["Concluir todos os serviços deste pedido?", { texto: "O cliente será avisado.", confirmar: "Concluir" }],
      fluxoLote: ["Concluir todos os serviços pendentes?", { confirmar: "Concluir" }],
      fluxoItem: [`${rotulo}?`, { texto: "O cliente será avisado.", confirmar: "Concluir" }],
      fluxoContraAceitar: [`${rotulo}?`, { texto: "Esse passa a ser o valor dos serviços.", confirmar: "Aceitar" }],
      fluxoContraRecusar: [`${rotulo}?`, { texto: "O cliente será avisado de que o valor continua o mesmo.", confirmar: "Manter valor" }],
      fluxoRecPausar: ["Pausar a repetição?", { texto: "Nenhum pedido novo é criado até você retomar.", confirmar: "Pausar" }],
      fluxoRecRetomar: ["Retomar a repetição?", { texto: "O próximo pedido será criado automaticamente.", confirmar: "Retomar" }],
      fluxoRecCancelar: ["Cancelar a repetição?", { texto: "Nenhum pedido novo será criado automaticamente.", confirmar: "Cancelar repetição", cancelar: "Voltar", perigo: true }]
    }[op] || [`${rotulo}?`, {}];
  }
  const iniciais = (nome) => (String(nome || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("") || "P").toUpperCase();

  const topo = document.getElementById("topo");
  if (topo) {
    const nomeConta = contaAtual().nome || usuario.nome || USUARIO;
    const emailConta = contaAtual().email || usuario.email || "";
    const LOJA = MODO === "loja";
    const secoes = LOJA ? {
      home: ["home"], recebidos: ["recebidos"], servicos: ["meusservicos"], lojas: ["meuspetshops", "petshop", "loja"],
      perfil: ["perfil", "contato"]
    } : {
      home: ["home"], catalogo: ["catalogo", "loja"], pedidos: ["meus", "pedido"], pets: ["meuspets", "pet"],
      perfil: ["perfil", "contato"]
    };
    const atual = (s) => (secoes[s] || []).includes(pagina) ? ' aria-current="page"' : "";
    const pag = (p) => pagina === p ? ' aria-current="page"' : "";
    const itens = LOJA
      ? [["home", "home.html", "Início", "inicio"], ["recebidos", "pedidos-recebidos.html", "Pedidos", "caixa"], ["servicos", "meus-servicos.html", "Serviços", "servicos"], ["lojas", "meus-petshops.html", "Lojas", "loja"]]
      : [["home", "home.html", "Início", "inicio"], ["catalogo", "catalogo.html", "Catálogo", "catalogo"], ["pedidos", "meus-pedidos.html", "Pedidos", "pedidos"], ["pets", "meus-pets.html", "Pets", "pets"]];
    // Troca de modo: só para quem tem pet shop; quem não tem vê o convite para cadastrar.
    const trocaModo = !API ? "" : LOJA
      ? `<button class="menu-modo" type="button" data-modo="TUTOR">${icone("pets")}<span>Mudar para modo tutor<small>Pedidos e cuidados dos seus pets</small></span></button>`
      : LOJISTA ? `<button class="menu-modo" type="button" data-modo="PET_SHOP">${icone("loja")}<span>Mudar para modo pet shop<small>Pedidos recebidos e serviços</small></span></button>`
      : `<a class="menu-modo" href="cadastrar-petshop.html">${icone("loja")}<span>Tenho um pet shop<small>Cadastre sua loja e receba pedidos</small></span></a>`;
    const menuModo = LOJA
      ? `<a href="pedidos-recebidos.html"${pag("recebidos")}>${icone("caixa")}Pedidos recebidos</a>
      <a href="meus-servicos.html"${pag("meusservicos")}>${icone("servicos")}Meus serviços</a>
      <a href="meus-petshops.html"${pag("meuspetshops")}>${icone("loja")}Meus pet shops</a>`
      : `<a href="meus-pedidos.html"${pag("meus")}>${icone("pedidos")}Meus pedidos</a>
      <a href="meus-pets.html"${pag("meuspets")}>${icone("pets")}Meus pets</a>`;
    topo.innerHTML = `<div class="topo-interno">
   <a class="logo" href="home.html" aria-label="PetNet, página inicial"><img class="logo-avatar" src="img/mascote-cabeca.png" alt="" width="42" height="42"><span>Pet<b>Net</b></span>${LOJA ? '<span class="selo-modo">Pet shop</span>' : ""}</a>
   <nav class="nav-principal" aria-label="Navegação principal">${itens.map(([s, href, txt]) => `<a href="${href}"${atual(s)}>${txt}</a>`).join("")}</nav>
   <div class="topo-acoes">
    ${LOJA ? "" : `<a class="btn btn-ouro topo-cta" href="pedido.html"${pag("pedido")}>${icone("mais")}Novo pedido</a>`}
    ${API ? `<a class="icone-botao" href="mensagens.html" id="btn-mensagens" aria-label="Mensagens" title="Mensagens"${pag("mensagens")}>${icone("conversa")}<span class="contador" id="msgs-novas" hidden></span></a>` : ""}
    ${API ? `<div class="avisos">
     <button class="icone-botao" type="button" id="btn-avisos" aria-controls="painel-avisos" aria-expanded="false" aria-label="Notificações" title="Notificações">${icone("sino")}<span class="contador" id="avisos-novos" hidden></span></button>
     <section class="painel-avisos" id="painel-avisos" aria-labelledby="titulo-avisos">
      <header class="painel-avisos-topo"><h2 id="titulo-avisos">Notificações</h2><button type="button" class="link-botao" id="avisos-todas" hidden>Marcar todas como lidas</button></header>
      <ul class="lista-avisos" id="lista-avisos" aria-busy="true"></ul>
     </section>
    </div>` : ""}
    ${LOJA ? `<a class="icone-botao" href="pedidos-recebidos.html" aria-label="Pedidos recebidos pelos seus pet shops" title="Pedidos recebidos"${pag("recebidos")}>${icone("caixa")}<span class="contador" id="novos" hidden></span></a>` : ""}
    <div class="perfil">
     <button class="avatar-botao${secoes.perfil.includes(pagina) ? " ativo" : ""}" id="btn-perfil" type="button" aria-controls="menu-perfil" aria-expanded="false" aria-label="Abrir menu da conta">${esc(iniciais(nomeConta))}</button>
     <div class="menu-perfil" id="menu-perfil">
      <div class="menu-conta"><span class="avatar-botao" aria-hidden="true">${esc(iniciais(nomeConta))}</span><span><strong>${esc(nomeConta)}</strong>${emailConta ? `<small>${esc(emailConta)}</small>` : ""}</span></div>
      <a href="perfil.html"${pag("perfil")}>${icone("perfil")}Meu perfil</a>
      ${menuModo}
      ${API ? `<a href="mensagens.html"${pag("mensagens")}>${icone("conversa")}Mensagens</a>` : ""}
      ${trocaModo ? `<hr>${trocaModo}` : ""}
      <hr>
      <a href="contato.html"${pag("contato")}>${icone("ajuda")}Ajuda e contato</a>
      <button class="sair" type="button">${icone("sair")}Sair</button>
     </div>
    </div>
   </div>
  </div>`;
    contarNovos();
    if (API) iniciarContadorMensagens();
    aplicarFoto(document.getElementById("btn-perfil"), "users/me/foto", versaoFotoUsuario());
    aplicarFoto(topo.querySelector(".menu-conta .avatar-botao"), "users/me/foto", versaoFotoUsuario());

    // Barra de abas fixa no celular
    const abas = document.createElement("nav");
    abas.className = "barra-abas";
    abas.setAttribute("aria-label", "Navegação principal");
    abas.innerHTML = [...itens, ["perfil", "perfil.html", "Perfil", "perfil"]]
      .map(([s, href, txt, ic]) => `<a href="${href}"${atual(s)}><span class="ic-fundo">${icone(ic)}</span>${txt}</a>`).join("");
    topo.after(abas);
    document.body.classList.add("com-abas");
    // Duas navs com o mesmo papel: no celular só a barra inferior fica visível (a do topo some via CSS).

    const btn = document.getElementById("btn-perfil");
    const menu = document.getElementById("menu-perfil");
    const fecharPerfil = (devolverFoco = false) => {
      if (!menu.classList.contains("aberto")) return;
      menu.classList.remove("aberto"); btn.setAttribute("aria-expanded", "false");
      if (devolverFoco) btn.focus();
    };
    btn.onclick = () => {
      const abrir = !menu.classList.contains("aberto");
      menu.classList.toggle("aberto", abrir);
      btn.setAttribute("aria-expanded", String(abrir));
      if (abrir) menu.querySelector("a")?.focus({ preventScroll: true });
    };
    document.addEventListener("click", (e) => { if (!menu.contains(e.target) && !btn.contains(e.target)) fecharPerfil(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.classList.contains("aberto")) fecharPerfil(true); });
    menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== btn) fecharPerfil(); });
    // Troca de modo (tutor x pet shop): salva na conta e volta para o início do novo modo.
    menu.querySelector("button[data-modo]")?.addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await chamar("usuarioPerfil", {}, { perfil: b.dataset.modo }); location.href = "home.html"; }
      catch (err) { b.disabled = false; avisar(err.detalhe || err.message, "erro"); }
    });

    // ----- Sino: central de notificações -----
    const btnAvisos = document.getElementById("btn-avisos");
    const painelAvisos = document.getElementById("painel-avisos");
    if (btnAvisos && painelAvisos) {
      const listaAvisos = document.getElementById("lista-avisos");
      const todas = document.getElementById("avisos-todas");
      const iconeAviso = { RECORRENTE_LOJA: "repetir", RECORRENTE_CRIADO: "repetir", RECORRENCIA_PAUSADA: "repetir", NOVA_PROPOSTA: "documento", PROPOSTA_ACEITA: "check", PROPOSTA_RECUSADA: "pedidos", OUTRA_ESCOLHIDA: "pedidos", PEDIDO_CANCELADO: "pedidos", CLIENTE_CHAMOU: "catalogo", SERVICO_CONCLUIDO: "check", NOVA_AVALIACAO: "estrela", CONTRAPROPOSTA: "conversa", CONTRAPROPOSTA_ACEITA: "check", CONTRAPROPOSTA_RECUSADA: "documento", CONTRAPROPOSTA_EXPIRADA: "relogio", FOTOS_ATENDIMENTO: "imagem", AVALIACAO_RESPONDIDA: "conversa" };
      const tomAviso = { RECORRENTE_LOJA: "ouro", RECORRENCIA_PAUSADA: "neutro", PROPOSTA_ACEITA: "ok", SERVICO_CONCLUIDO: "ok", NOVA_AVALIACAO: "ouro", PROPOSTA_RECUSADA: "neutro", OUTRA_ESCOLHIDA: "neutro", PEDIDO_CANCELADO: "neutro", CONTRAPROPOSTA_ACEITA: "ok", CONTRAPROPOSTA: "ouro", CONTRAPROPOSTA_EXPIRADA: "neutro", FOTOS_ATENDIMENTO: "ok", AVALIACAO_RESPONDIDA: "ouro" };
      const quando = (iso) => {
        const min = Math.round((Date.now() - new Date(iso)) / 60000);
        if (min < 1) return "agora";
        if (min < 60) return `há ${min} min`;
        if (min < 1440) return `há ${Math.round(min / 60)} h`;
        const dias = Math.round(min / 1440);
        return dias === 1 ? "ontem" : dias < 7 ? `há ${dias} dias` : new Date(iso).toLocaleDateString("pt-BR");
      };
      // Só aceita links para páginas do próprio site (ex.: meus-pedidos.html?pedido=12).
      const linkSeguro = (l) => /^[a-z-]+\.html(\?[\w=&-]*)?$/.test(String(l || "")) ? l : "home.html";
      async function carregarAvisos() {
        listaAvisos.setAttribute("aria-busy", "true");
        try {
          const xs = listaJava(await chamar("avisos"));
          listaAvisos.innerHTML = xs.map(n => `<li><a class="aviso${n.lida ? "" : " nao-lido"}" href="${esc(linkSeguro(n.link))}" data-id="${esc(n.id)}">
            <span class="aviso-ic ${tomAviso[n.tipo] || ""}" aria-hidden="true">${icone(iconeAviso[n.tipo] || "sino")}</span>
            <span class="aviso-texto"><span>${esc(n.texto)}</span><time datetime="${esc(n.data)}">${esc(quando(n.data))}</time></span>
            ${n.lida ? "" : '<span class="aviso-ponto"><span class="sr-only">Não lida</span></span>'}</a></li>`).join("")
            || `<li class="avisos-vazio">${icone("sino")}<p>Nenhuma notificação por enquanto.</p><small>Propostas, aceites, conclusões e avaliações aparecem aqui.</small></li>`;
          todas.hidden = !xs.some(n => !n.lida);
        } catch (_) { listaAvisos.innerHTML = '<li class="avisos-vazio"><p>Não foi possível carregar as notificações.</p></li>'; }
        finally { listaAvisos.removeAttribute("aria-busy"); }
      }
      const fecharAvisos = (devolverFoco = false) => {
        if (!painelAvisos.classList.contains("aberto")) return;
        painelAvisos.classList.remove("aberto"); btnAvisos.setAttribute("aria-expanded", "false");
        if (devolverFoco) btnAvisos.focus();
      };
      btnAvisos.onclick = () => {
        const abrir = !painelAvisos.classList.contains("aberto");
        if (abrir) { fecharPerfil(); carregarAvisos(); }
        painelAvisos.classList.toggle("aberto", abrir);
        btnAvisos.setAttribute("aria-expanded", String(abrir));
      };
      btn.addEventListener("click", () => fecharAvisos());
      document.addEventListener("click", (e) => { if (!painelAvisos.contains(e.target) && !btnAvisos.contains(e.target)) fecharAvisos(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && painelAvisos.classList.contains("aberto")) fecharAvisos(true); });
      // Ao clicar num aviso: marca como lido e abre a página do pedido.
      listaAvisos.addEventListener("click", async (e) => {
        const a = e.target.closest("a.aviso"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        if (a.classList.contains("nao-lido")) { try { await chamar("avisoLido", { id: a.dataset.id }); } catch (_) { /* abre mesmo assim */ } }
        location.assign(a.getAttribute("href"));
      });
      todas.addEventListener("click", async () => {
        todas.disabled = true;
        try { await chamar("avisosLidos"); await carregarAvisos(); atualizarNaoLidas(true); }
        catch (_) { /* tenta de novo no próximo clique */ }
        finally { todas.disabled = false; }
      });
    }
  }
// ---------- Rodapé compartilhado (somente computador, páginas internas) ----------
  if (topo && pagina !== "login") {
    const rodape = document.createElement("footer");
    rodape.className = "rodape-site";
    const link = (href, texto) => `<a href="${href}"${location.pathname.split("/").pop() === href ? ' aria-current="page"' : ''}>${texto}</a>`;
    rodape.innerHTML = `
   <div class="rodape-interno">
    <div class="rodape-grade">
     <div class="rodape-marca">
      <a class="logo" href="home.html" aria-label="PetNet, página inicial"><img class="logo-avatar" src="img/mascote-cabeca.png" alt="" width="38" height="38"><span>Pet<b>Net</b></span></a>
      <p class="rodape-slogan">Todos os cuidados, em uma só órbita.</p>
      <p>Conectamos tutores e pet shops da sua região para facilitar os cuidados com quem você ama.</p>
     </div>
     <nav class="rodape-coluna" aria-label="Links para tutores">
      <h2>Para tutores</h2>
      ${link("pedido.html", "Novo pedido")}
      ${link("catalogo.html", "Catálogo de pet shops")}
      ${link("meus-pets.html", "Meus pets")}
      ${link("meus-pedidos.html", "Meus pedidos")}
     </nav>
     <nav class="rodape-coluna" aria-label="Links para pet shops">
      <h2>Para pet shops</h2>
      ${link("cadastrar-petshop.html", "Cadastrar pet shop")}
      ${link("meus-petshops.html", "Meus pet shops")}
      ${link("pedidos-recebidos.html", "Pedidos recebidos")}
      ${link("meus-servicos.html", "Meus serviços")}
     </nav>
     <nav class="rodape-coluna" aria-label="Ajuda e atendimento">
      <h2>Ajuda</h2>
      <a class="rodape-contato" href="contato.html"${pagina === "contato" ? ' aria-current="page"' : ''}>${icone("email")}<span>Fale com a gente</span></a>
      ${link("contato.html#perguntas-frequentes", "Perguntas frequentes")}
     </nav>
    </div>
    <div class="rodape-base"><p>© ${new Date().getFullYear()} PetNet</p><span><span class="rodape-estrela" aria-hidden="true"></span>Conectando pessoas, pets e cuidados.</span></div>
   </div>`;
    document.body.append(rodape);
  }

  document.querySelectorAll(".sair").forEach((b) => {
    b.onclick = async () => {
      if (API) {limparSessao();location.assign("index.html");return;}
      sessionStorage.removeItem("petnet_logado"); sessionStorage.removeItem("petnet_usuario"); location.href = "index.html";
    };
  });

// ---------- Blocos que abrem e fecham (<details>) com animação suave ----------
// Vale para todos os blocos com seta do site. Quem prefere menos movimento no sistema não vê a animação.
  const semMovimento = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animandoDetails = new WeakSet();
  document.addEventListener("click", (e) => {
    const resumo = e.target.closest("details > summary");
    if (!resumo || semMovimento || !resumo.parentElement.animate) return;
    e.preventDefault();
    const det = resumo.parentElement;
    if (animandoDetails.has(det)) return; // ignora cliques durante a animação
    const abrir = !det.open;
    // mede a altura do bloco aberto e do fechado para deslizar entre as duas
    const medir = (aberto) => { const era = det.open; det.open = aberto; const h = det.offsetHeight; det.open = era; return h; };
    const de = det.offsetHeight;
    const ate = medir(abrir);
    animandoDetails.add(det);
    det.style.overflow = "hidden";
    if (abrir) det.open = true;
    const fim = () => { det.open = abrir; det.style.overflow = ""; animandoDetails.delete(det); };
    const anim = det.animate({ height: [de + "px", ate + "px"] }, { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    anim.onfinish = fim;
    anim.oncancel = fim;
  });

// ---------- Login e criar conta ----------
  if (pagina === "login") {
    const formLogin = document.getElementById("form-login");
    const formCriar = document.getElementById("form-criar");
    const msg = document.getElementById("mensagem");
    const abaEntrar = document.getElementById("aba-entrar");
    const abaCriar = document.getElementById("aba-criar");
    mascaraCpf(document.getElementById("c-cpf"));
    mascaraTel(document.getElementById("c-tel"));
    mascaraCep(document.getElementById("c-cep"));
    aplicarUfMaiuscula(document.getElementById("c-uf"));
    if(API) {
      const campo=document.getElementById("usuario"); campo.type="email";
      document.querySelector('label[for="usuario"]').textContent="E-mail";
      ocultarCampo(document.getElementById("c-cpf")); ajustarEndereco("c");
      document.querySelector(".endereco-ajuda").textContent="Informe rua, número, bairro, cidade e estado. Usamos sua cidade para mostrar pet shops da região.";
    }

    const forms = document.getElementById("forms");
    const abas = document.querySelector(".abas");
    const tituloLogin = document.getElementById("login-titulo");
    const subLogin = document.getElementById("login-sub");
    const TEXTOS = { entrar: ["Bem-vindo de volta", "Entre para acompanhar seus pedidos."], criar: ["Crie sua conta", "Leva menos de um minuto."] };
    let animando = false;
    let pendente = null; // se a pessoa clicar de novo no meio da troca, lembramos o último pedido

    // Parte que muda na hora: a faixa amarela desliza e os textos do topo trocam
    function pintarAbas(criar) {
      abaEntrar.classList.toggle("ativa", !criar);
      abaCriar.classList.toggle("ativa", criar);
      abaEntrar.setAttribute("aria-selected", String(!criar));
      abaCriar.setAttribute("aria-selected", String(criar));
      abas.classList.toggle("na-direita", criar);
      const [titulo, sub] = TEXTOS[criar ? "criar" : "entrar"];
      tituloLogin.textContent = titulo;
      subLogin.textContent = sub;
      [tituloLogin, subLogin].forEach((el) => { el.classList.remove("troca"); void el.offsetWidth; el.classList.add("troca"); });
    }

    // Troca de formulário: o atual sai deslizando, a altura do cartão se ajusta e o novo entra
    function mostrar(criar) {
      if (animando) { pendente = criar; return; }
      const entra = criar ? formCriar : formLogin;
      const sai = criar ? formLogin : formCriar;
      msg.textContent = "";
      pintarAbas(criar);
      if (!entra.hidden) return;
      if (semMovimento || !forms.animate) { sai.hidden = true; entra.hidden = false; return; }
      animando = true;
      const dir = criar ? 1 : -1;
      const alturaAntes = forms.offsetHeight;
      forms.style.overflow = "hidden";
      const saida = sai.animate({ opacity: [1, 0], transform: ["none", `translateX(${-12 * dir}px)`] }, { duration: 130, easing: "ease-in", fill: "forwards" });
      saida.onfinish = () => {
        sai.hidden = true;
        saida.cancel();
        entra.hidden = false;
        const alturaDepois = forms.offsetHeight;
        forms.animate({ height: [alturaAntes + "px", alturaDepois + "px"] }, { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
        const chegada = entra.animate({ opacity: [0, 1], transform: [`translateX(${12 * dir}px)`, "none"] }, { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
        chegada.onfinish = () => {
          forms.style.overflow = "";
          animando = false;
          if (pendente !== null) { const outro = pendente; pendente = null; if (outro !== criar) mostrar(outro); }
        };
      };
    }
    abaEntrar.onclick = () => mostrar(false);
    abaCriar.onclick = () => mostrar(true);

    // Mostrar / ocultar senha (ícone de olho)
    document.querySelectorAll(".ver-senha").forEach((b) => {
      b.innerHTML = icone("olho");
      b.onclick = () => {
        const campo = b.previousElementSibling;
        const revelar = campo.type === "password";
        campo.type = revelar ? "text" : "password";
        b.innerHTML = icone(revelar ? "olhoFechado" : "olho");
        b.setAttribute("aria-pressed", String(revelar));
      };
    });

    // guarda quem entrou e vai para a Home
    function entrar(u) {
      sessionStorage.setItem("petnet_logado", "sim");
      sessionStorage.setItem("petnet_usuario", JSON.stringify(u));
      location.href = "home.html";
    }
    if (erroInicial) feedbackApi(msg, erroInicial.message);
    formLogin.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById("usuario").value.trim();
      const senha = document.getElementById("senha").value;
      if (API) {
        const campos = PETNET_CONFIG.loginCampos;
        return executarApi("login", {}, {[campos.usuario]:id,[campos.senha]:senha}, {msg, sucesso:"", destino:"home.html", depois:async resposta=>{
            dadosLogin(resposta);
            try { await carregarEstado(true); } catch(e) { limparSessao(); throw e; }
          }});
      }
      const soNumeros = /^[\d.\-]+$/.test(id) && cpfValido(id) ? id.replace(/\D/g, "") : "";
      // Perfis de demonstração antigos com dados completos continuam acessíveis por e-mail/CPF.
      let legado;
      try { legado = JSON.parse(localStorage.getItem("petnet_conta_teste")); } catch (_) {}
      if (legado && cpfValido(legado.cpf) && legado.email && legado.senha &&
          (String(legado.email).toLowerCase() === id.toLowerCase() || (soNumeros.length === 11 && String(legado.cpf).replace(/\D/g, "") === soNumeros)) && legado.senha === senha) {
        return entrar({ id: USUARIO, nome: legado.nome, cpf: legado.cpf, telefone: legado.telefone, email: legado.email, endereco: legado.endereco || null });
      }
      // 2) conta criada no site: entra com e-mail ou CPF
      const contas = ler("petnet_contas");
      let conta = contas.find((c) => (String(c.email || "").toLowerCase() === id.toLowerCase() || (soNumeros && String(c.cpf || "").replace(/\D/g, "") === soNumeros)) && c.senha === senha);
      // 3) ou com o nome completo. Se duas contas tiverem o mesmo nome, a senha escolhe a certa.
      if (!conta && normalizar(id)) {
        const mesmoNome = contas.filter((c) => normalizar(c.nome) === normalizar(id) && c.senha === senha);
        if (mesmoNome.length > 1) {
          msg.className = "msg erro";
          msg.textContent = "Mais de uma conta tem esse nome e essa senha. Entre com o e-mail ou o CPF.";
          return;
        }
        conta = mesmoNome[0];
      }
      if (conta) return entrar({ id: conta.id || conta.email, nome: conta.nome, cpf: conta.cpf, telefone: conta.telefone, email: conta.email, endereco: conta.endereco || null });
      msg.className = "msg erro";
      msg.textContent = "Dados incorretos. Confira e tente de novo.";
    };

    formCriar.onsubmit = async (e) => {
      e.preventDefault();
      msg.className = "msg erro";
      const nome = document.getElementById("c-nome").value.trim().replace(/\s+/g, " ");
      const cpf = document.getElementById("c-cpf").value;
      const telefone = document.getElementById("c-tel").value;
      const email = document.getElementById("c-email").value.trim().toLowerCase();
      const senha = document.getElementById("c-senha").value;
      const endereco = {
        cep: document.getElementById("c-cep").value.trim(),
        logradouro: document.getElementById("c-logradouro").value.trim(),
        numero: document.getElementById("c-numero").value.trim(),
        complemento: document.getElementById("c-complemento").value.trim(),
        bairro: document.getElementById("c-bairro").value.trim(),
        cidade: document.getElementById("c-cidade").value.trim(),
        uf: document.getElementById("c-uf").value.trim().toUpperCase()
      };
      if (nome.split(" ").length < 2) { msg.textContent = "Digite o nome completo (nome e sobrenome)."; return; }
      if (!API && !cpfValido(cpf)) { msg.textContent = "CPF inválido. Confira os números."; return; }
      if (!telefoneValido(telefone)) { msg.textContent = "Digite o telefone com DDD."; return; }
      if (!(API ? enderecoApiValido(endereco) : enderecoCompleto(endereco))) { msg.textContent = API ? "Informe o endereço completo (até 255 caracteres)." : "Preencha o endereço completo, incluindo CEP, rua, número, bairro, cidade e UF."; return; }
      if (senha.length < 6 || !senha.trim()) { msg.textContent = "Crie uma senha de pelo menos 6 caracteres."; return; }
      if (API) {try {return await executarApi("cadastro", {}, dtoUsuario({nome,telefone,email,senha,endereco,perfil:formCriar.elements.perfil?.value},true), {msg,sucesso:formCriar.elements.perfil?.value==="PET_SHOP"?"Conta registrada. Entre para cadastrar o seu pet shop.":"Conta registrada. Entre com suas credenciais.",destino:"index.html"});} catch(e){feedbackApi(msg,e.message);return;}}
      const contas = ler("petnet_contas");
      if (contasComLegado().some((c) => String(c.cpf || "").replace(/\D/g, "") === cpf.replace(/\D/g, "") || String(c.email || "").toLowerCase() === email)) { msg.textContent = "Já existe uma conta com esse CPF ou e-mail."; return; }
      // O identificador é único e nunca muda (nem se o e-mail for trocado ou reaproveitado por outra pessoa).
      const id = "c" + novoId();
      contas.push({ id, nome, cpf, telefone, email, endereco, senha });
      salvar("petnet_contas", contas);
      entrar({ id, nome, cpf, telefone, email, endereco });
    };
  }

// ---------- Novo pedido (cliente) ----------
  if (pagina === "pedido") {
    const pets = doDono("petnet_pets").map(({ x }) => x);
    const form = document.getElementById("form-pedido");
    const blocos = document.getElementById("blocos");
    const msg = document.getElementById("mensagem");
    const resumoContato = document.getElementById("resumo-contato");
    const conta = contaAtual();
    const campoData = document.getElementById("data");
    const campoHora = document.getElementById("hora");
    // Limites da data só na carga: regravar min/max enquanto a pessoa digita faz o navegador redesenhar o campo.
    // O max (1 ano) também limita o ano a 4 dígitos.
    { const hoje = new Date(); const limite = new Date(hoje); limite.setFullYear(hoje.getFullYear() + 1); campoData.min = dataLocal(hoje); campoData.max = dataLocal(limite); }
    const atualizarLimites = () => {
      const agora = new Date();
      const min = campoData.value === dataLocal(agora) ? `${String(agora.getHours()).padStart(2,"0")}:${String(agora.getMinutes()).padStart(2,"0")}` : "";
      if (campoHora.min !== min) campoHora.min = min;
    };
    campoHora.addEventListener("focus", atualizarLimites);
    atualizarLimites();
    if(API) {
      // texto da página já descreve o fluxo da API
    }

    if (resumoContato) {
      const contatoValido = telefoneValido(conta.telefone);
      const enderecoValido = enderecoCompleto(conta.endereco);
      resumoContato.innerHTML = contatoValido && enderecoValido
          ? `Pedido em nome de <strong>${esc(conta.nome)}</strong>. O contato será feito pelo WhatsApp <strong>${esc(conta.telefone)}</strong>. Os pet shops serão filtrados pela sua região (${esc(textoRegiao(conta.endereco))}).`
          : `Antes de enviar um pedido, complete seu nome, WhatsApp e endereço no <a href="perfil.html"><u>Perfil</u></a>. O endereço é necessário para encontrar pet shops da sua região.`;
    }

    if(API && resumoContato) resumoContato.textContent="Os pet shops da sua região recebem o pedido e enviam propostas. Os detalhes vocês combinam pelo chat.";
    // Vindo do catálogo (?shop=ID): ao enviar, o pedido já chama essa loja pelo WhatsApp.
    let lojaAlvo = null;
    const shopParam = new URLSearchParams(location.search).get("shop");
    if (API && /^\d+$/.test(shopParam || "")) {
      try {
        const todas = listaJava(await requisitar("GET", "catalogo/pet_shops", {}, undefined, "catalogo"));
        lojaAlvo = todas.find(l => String(l.id) === shopParam && !l.proprio) || null;
      } catch (e) { feedbackApi(msg, e.message); }
      if (!lojaAlvo) avisoPagina("O pet shop escolhido no catálogo não foi encontrado. O pedido será criado normalmente, sem chamar uma loja.");
    }
    if (lojaAlvo) {
      const atende = lojaAlvo.servicos.map(s => s.nome).join(", ") || "nenhum serviço ativo";
      const aviso = document.createElement("div"); aviso.className = "card dica pedido-loja-alvo";
      aviso.innerHTML = `${icone("catalogo")}<p>Este pedido será enviado para <strong>${esc(lojaAlvo.nome)}</strong>. A loja atende: ${esc(atende)}. Os outros serviços ficam desativados.</p>`;
      form.before(aviso);
      form.querySelector('button[type="submit"]').textContent = `Enviar pedido e chamar ${lojaAlvo.nome}`;
    }
    if (!pets.length) {
      form.hidden = true;
      document.getElementById("sem-pets").hidden = false;
    } else {
      if(API && !Object.keys(TIPOS).length) {form.hidden=true;avisoPagina("Ainda não há serviços cadastrados. Tente de novo mais tarde.");}
      // um bloco por pet: marcou o pet, aparecem os serviços dele
      blocos.innerHTML = pets.map((p) => `<div class="card pet-bloco">
      <label class="pet-escolha"><input type="checkbox" class="usar" data-id="${esc(p.id)}" aria-label="Incluir ${esc(p.nome)} no pedido"><span class="pet-avatar p" aria-hidden="true" data-foto-pet="${esc(p.id)}">${iconeEspecie(p.especie)}</span><span><strong>${esc(p.nome)}</strong><small>${esc([p.especie, p.raca].filter(Boolean).join(" · "))}</small></span><span class="marca-escolha" aria-hidden="true">${icone("check")}</span></label>
      <div class="opcoes" hidden><p class="dica-pet">Serviços para ${esc(p.nome)}</p><div class="pills">${Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${esc(k)}"><span>${esc(v)}</span></label>`).join("")}</div></div></div>`).join("");
      aplicarFotosPets(blocos);
      if (lojaAlvo) {
        const oferecidos = new Set(lojaAlvo.servicos.map(s => String(s.id)));
        blocos.querySelectorAll(".opcoes input").forEach(c => { if (!oferecidos.has(c.value)) { c.disabled = true; c.closest(".pill").classList.add("pill-indisponivel"); c.closest(".pill").title = "Esta loja não oferece este serviço"; } });
        const leva = document.getElementById("leva-traz");
        if (leva && !lojaAlvo.levaTraz) { leva.disabled = true; leva.closest(".opcao-switch").classList.add("desativada"); document.getElementById("leva-traz-dica").textContent = `${lojaAlvo.nome} não oferece leva e traz.`; }
        else if (leva) document.getElementById("leva-traz-dica").textContent = `${lojaAlvo.nome} cobra ${reais(lojaAlvo.taxaLeva ?? 0)} pelo leva e traz.`;
      }
      if (!API) document.querySelector(".campo-leva-pedido")?.remove();
      const servicoInicial = new URLSearchParams(location.search).get("servico");
      if (Object.hasOwn(TIPOS, servicoInicial)) {
        blocos.querySelectorAll(`.opcoes input[value="${servicoInicial}"]`).forEach(campo => { campo.checked = true; });
      }
      blocos.addEventListener("change", (e) => {
        const u = e.target.closest(".usar");
        if (u) u.closest(".pet-bloco").querySelector(".opcoes").hidden = !u.checked;
      });
      form.onsubmit = async (e) => {
        e.preventDefault();
        msg.className = "msg erro";
        const itens = [];
        for (const b of blocos.querySelectorAll(".pet-bloco")) {
          const usar = b.querySelector(".usar");
          if (!usar.checked) continue;
          const pet = pets.find((p) => p.id === usar.dataset.id);
          const servicos = [...b.querySelectorAll(".opcoes input:checked")].map((c) => c.value);
          if (!servicos.length) { msg.textContent = "Escolha pelo menos um serviço para " + pet.nome + "."; return; }
          itens.push({ petId: pet.id, nome: pet.nome, especie: pet.especie, raca: pet.raca, peso: pet.peso, medico: pet.medico, servicos });
        }
        if (!itens.length) { msg.textContent = "Marque pelo menos um pet."; return; }
        if(API) {
          if(!horarioValido(campoData.value,campoHora.value)){msg.textContent="Escolha uma data e horário atuais ou futuros.";return;}
          const dadosPedido={itens:itens.flatMap(i=>i.servicos.map(servicoId=>({petId:idJava(i.petId),servicoId:idJava(servicoId)}))),agendamento:campoData.value+"T"+campoHora.value+":00",observacoes:document.getElementById("obs").value.trim(),levaTraz:!!document.getElementById("leva-traz")?.checked};
          if(!lojaAlvo){try {return await executarApi("fluxoCriar",{},dadosPedido,{msg,sucesso:"Pedido enviado! Avisaremos quando chegarem propostas.",destino:"meus-pedidos.html"});}catch(e){feedbackApi(msg,e.message);return;}}
          await executarApi("fluxoCriar",{},dadosPedido,{msg,sucesso:null,recarregar:false,depois:async r=>{
            const pedidoId=idJava(r?.id);
            form.hidden=true;
            const card=document.createElement("div");card.className="card sucesso-card";
            try {
              await chamar("fluxoContatar",{id:pedidoId},{shopId:idJava(lojaAlvo.id)});
              card.innerHTML=`<span class="estado-vazio-ic" aria-hidden="true">${icone("check")}</span><h2>Pedido enviado!</h2><p>Pedido <strong>#PN-${esc(pedidoId)}</strong> registrado e enviado para <strong>${esc(lojaAlvo.nome)}</strong>. A loja vê o selo "O cliente chamou você" e pode responder pelo chat ou enviar a proposta pela PetNet.</p><div class="acoes"><a class="btn btn-ouro" href="mensagens.html?pedido=${encodeURIComponent(pedidoId)}&loja=${encodeURIComponent(lojaAlvo.id)}">${icone("conversa")}Conversar com ${esc(lojaAlvo.nome)}</a></div>`;
            } catch(erro) {
              card.innerHTML=`<span class="estado-vazio-ic" aria-hidden="true">${icone("check")}</span><h2>Pedido criado</h2><p>O pedido <strong>#PN-${esc(pedidoId)}</strong> foi registrado e já está aberto para todos os pet shops, mas não foi possível chamar ${esc(lojaAlvo.nome)}: ${esc(erro.message)}</p><div class="acoes"><a class="btn btn-borda" href="catalogo.html">Voltar ao catálogo</a></div>`;
            }
            const meus=document.createElement("a");meus.className="btn btn-borda";meus.href="meus-pedidos.html";meus.textContent="Ver meus pedidos";
            card.querySelector(".acoes").append(meus);
            document.getElementById("sucesso").replaceChildren(card);
          }});
          return;
        }
        const contaAtualizada = contaAtual();
        const nome = String(contaAtualizada.nome || "").trim();
        const whatsapp = String(contaAtualizada.telefone || "").trim();
        if (nome.split(/\s+/).filter(Boolean).length < 2 || !telefoneValido(whatsapp)) {
          msg.textContent = "Complete seu nome completo e telefone com DDD no Perfil antes de enviar o pedido.";
          return;
        }
        if (!enderecoCompleto(contaAtualizada.endereco)) {
          msg.textContent = "Complete seu endereço no Perfil antes de enviar o pedido. Assim, ele será encaminhado somente a pet shops da sua cidade e estado.";
          return;
        }
        if (!horarioValido(campoData.value, campoHora.value)) { msg.textContent = "Escolha uma data e horário atuais ou futuros."; return; }

        const pedidos = ler("petnet_pedidos");
        const protocolo = novoProtocolo(pedidos);
        const enderecoCliente = { ...contaAtualizada.endereco };
        pedidos.push({ id: novoId(), protocolo, nome, whatsapp, enderecoCliente, data: document.getElementById("data").value, hora: document.getElementById("hora").value, obs: document.getElementById("obs").value.trim(), itens, aceites: [], dono: DONO });
        salvar("petnet_pedidos", pedidos);
        form.hidden = true;
        document.getElementById("sucesso").innerHTML = `<div class="card"><h2 style="margin-top:0">Pedido enviado!</h2>
        <p>Protocolo <strong>${protocolo}</strong>. Seu pedido ficará visível para pet shops cadastrados em ${esc(textoRegiao(enderecoCliente))}.</p>
        <div class="acoes"><a class="btn btn-ouro" href="meus-pedidos.html">Ver meus pedidos</a><a class="btn btn-borda" href="pedido.html">Fazer outro pedido</a></div></div>`;
      };
    }
  }

// Fluxo real: propostas e itens persistidos nas tabelas existentes do PostgreSQL.
  if(API && ["meus","recebidos","meusservicos"].includes(pagina)) {
    const lista=document.getElementById("lista"), intro=document.querySelector("main .sub");
    const msg=document.createElement("p");msg.className="msg";msg.setAttribute("role","status");lista.before(msg);
    const barra=document.getElementById("barra");if(barra)barra.remove();
    const rotulos={ABERTO:"Aberto",EM_ANDAMENTO:"Em andamento",CONCLUIDO:"Concluído",CANCELADO:"Cancelado"};
    const cores={ABERTO:"laranja",EM_ANDAMENTO:"verde",CONCLUIDO:"violeta",CANCELADO:"vermelho"};
    const selo=p=>`<span class="selo ${cores[p.status]||"laranja"}">${esc(rotulos[p.status]||p.status)}</span>`;
    const botao=(acao,id,texto,extra="",tipo="ouro",ic="")=>`<button type="button" class="btn btn-${tipo}" data-acao="${acao}" data-id="${esc(id)}" data-confirmar="${esc(texto)}" ${extra}>${ic?icone(ic):""}${texto}</button>`;
    // A API envia datas em UTC (ex.: 2026-12-12T13:30:00.000Z); converte para o fuso do navegador.
    const data=v=>dataHoraTexto(v)||"Não informado";
    const servicosDoPedido=p=>[...new Set((p.itens||[]).map(i=>i.servico))].join(" · ")||`Pedido #PN-${p.id}`;
    const estrelasSvg=n=>{const v=Math.round(Number(n)||0);return `<span class="estrelas-nota" role="img" aria-label="Nota ${v} de 5">${[1,2,3,4,5].map(k=>icone("estrela",k<=v?"ic-preenchido":"ic-preenchido vazia")).join("")}</span>`;};
    // Itens agrupados por pet: cada pet com seus serviços (e, no pet shop, o botão de concluir cada um).
    const itens=(p,concluir=false)=>{
      const porPet=new Map();(p.itens||[]).forEach(i=>{if(!porPet.has(i.pet))porPet.set(i.pet,[]);porPet.get(i.pet).push(i);});
      if(!porPet.size)return '<p class="dica">Pedido antigo sem itens identificados.</p>';
      return `<ul class="itens-pedido">${[...porPet].map(([pet,xs])=>`<li class="item-pedido"><strong>${esc(pet)}</strong>${xs.map(i=>`<span class="tag-servico">${esc(i.servico)}</span>${i.concluido?`<span class="item-feito">${icone("check")}Concluído</span>`:concluir?`<span class="item-acao">${botao("fluxoItem",p.id,"Concluir "+i.servico.toLowerCase(),`data-item="${esc(i.id)}"`,"borda btn-pequeno")}</span>`:""}`).join("")}</li>`).join("")}</ul>`;
    };
    // Reputação do cliente (só nas telas do pet shop): média das notas que os pet shops deram a ele.
    const notaTexto=n=>Number(n).toFixed(1).replace(".",",");
    const clienteInfo=p=>p.tutor?`<li class="info-linha info-cliente">${icone("perfil")}<span>Cliente: <strong>${esc(p.tutor.nome)}</strong> · ${p.tutor.avaliacoes?`<span class="nota-cliente">${icone("estrela","ic-preenchido")}${esc(notaTexto(p.tutor.media))}</span> (${p.tutor.avaliacoes} ${p.tutor.avaliacoes===1?"avaliação":"avaliações"} de pet shops)`:"ainda sem avaliações de pet shops"}</span></li>`:"";
    const infos=p=>`<ul class="info-linhas">${clienteInfo(p)}<li class="info-linha">${icone("calendario")}<span>Data desejada: <strong>${esc(data(p.agendamento))}</strong></span></li>${p.observacoes?`<li class="info-linha">${icone("conversa")}<span>${esc(p.observacoes)}</span></li>`:""}${p.levatraz?`<li class="info-linha">${icone("carro")}<span><strong>Leva e traz</strong> solicitado pelo tutor</span></li>`:""}<li class="info-linha">${icone("relogio")}<span>Criado em ${esc(data(p.datacri))}</span></li></ul>`;
    const topoPedido=(p,extra="")=>`<span class="pedido-ic" aria-hidden="true">${icone("pedidos")}</span><span class="pedido-resumo"><strong>${esc(servicosDoPedido(p))}</strong><small>Pedido #PN-${esc(p.id)} · ${esc(data(p.agendamento))}</small></span><span class="pedido-lado">${selo(p)}${extra}</span>`;
    // Leva à conversa do pedido com aquela loja; o número de não lidas entra depois (marcarNaoLidas).
    const linkChat=(pedido,loja,texto="Conversar")=>`<a class="btn btn-borda btn-pequeno link-chat" href="mensagens.html?pedido=${encodeURIComponent(pedido)}&loja=${encodeURIComponent(loja)}" data-chat="${esc(pedido)}-${esc(loja)}">${icone("conversa")}${esc(texto)}</a>`;
    const endereco=o=>[o.endereco,o.cidade,o.uf,o.cep].filter(Boolean).join(" · ")||"Endereço não informado";
    const corLoja=id=>"cor-"+(Math.abs([...String(id)].reduce((a,c)=>a*31+c.charCodeAt(0),7))%4);
    const estadoOferta=o=>o.aceita?'<span class="selo verde">Aceita</span>':o.pendente&&o.negociacao==="PENDENTE"?'<span class="selo violeta">Aguardando a loja</span>':o.pendente?'<span class="selo laranja">Aguardando você</span>':'<span class="selo vermelho">Encerrada</span>';
    // ---------- Avaliações (tutor avalia a loja, a loja responde e avalia o cliente; prazo de 30 dias) ----------
    const escolhaNota=(id,legenda)=>`<fieldset class="escolha-nota"><legend class="sr-only">${legenda}</legend>${[5,4,3,2,1].map(n=>`<input type="radio" name="nota" id="${id}-${n}" value="${n}" required><label for="${id}-${n}" title="${n} de 5">${icone("estrela")}<span class="sr-only">${n} de 5</span></label>`).join("")}</fieldset>`;
    const prazoAvaliar=p=>p.avaliarate?new Date(p.avaliarate).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):"";
    const formAvaliar=p=>`<form class="form-avaliacao" data-avaliar="${esc(p.id)}"><p>Como foi o atendimento?</p>${escolhaNota("nota-"+esc(p.id),"Nota de 1 a 5")}<label for="coment-${esc(p.id)}">Comentário (opcional)</label><textarea id="coment-${esc(p.id)}" name="comentario" maxlength="300" rows="2"></textarea><p class="dica">A avaliação aparece no catálogo e pode ser feita até ${esc(prazoAvaliar(p))}.</p><button class="btn btn-ouro btn-pequeno" type="submit">Enviar avaliação</button></form>`;
    const respostaLoja=(o,titulo)=>o.resposta?`<div class="resposta-loja"><strong>${esc(titulo)}</strong><p>${esc(o.resposta)}</p></div>`:"";
    const avaliacaoFeita=(o,rotulo,tituloResposta)=>`<div class="avaliacao-feita"><span>${rotulo} ${estrelasSvg(o.nota)}</span>${o.comentario?`<span>"${esc(o.comentario)}"</span>`:""}${respostaLoja(o,tituloResposta)}</div>`;
    // Tutor: avaliação feita (com a resposta da loja), formulário dentro do prazo ou aviso de prazo encerrado.
    const avaliacaoTutor=(p,o)=>o.nota!=null?avaliacaoFeita(o,"Sua avaliação:","Resposta de "+o.loja):p.podeavaliar?formAvaliar(p):'<p class="dica">O prazo de 30 dias para avaliar este atendimento terminou.</p>';
    // Pet shop: a avaliação recebida com a resposta pública, e a nota que a loja dá ao cliente.
    const formResposta=(p,o)=>{
      const form=`<form class="form-resposta" data-responder="${esc(p.id)}"><label for="resp-${esc(p.id)}">${o.resposta?"Editar sua resposta":"Responder publicamente"}</label><textarea id="resp-${esc(p.id)}" name="texto" maxlength="500" rows="2" required>${esc(o.resposta||"")}</textarea><p class="dica">A resposta aparece junto da avaliação no catálogo.</p><button class="btn btn-borda btn-pequeno" type="submit">${o.resposta?"Salvar resposta":"Publicar resposta"}</button></form>`;
      return o.resposta?`<details class="editar-resposta"><summary>Editar resposta</summary>${form}</details>`:form;
    };
    const notaDoCliente=(p,o)=>o.tutornota!=null?`<p class="info-linha nota-dada">${icone("check")}<span>Você avaliou o cliente com ${estrelasSvg(o.tutornota)}</span></p>`
      :p.podeavaliar?`<form class="form-avaliacao form-avaliar-cliente" data-avaliar-tutor="${esc(p.id)}"><p>Como foi atender este cliente?</p>${escolhaNota("tutor-"+esc(p.id),"Nota do cliente de 1 a 5")}<p class="dica">Outros pet shops veem só a média do cliente; ele não vê a nota de cada loja. Disponível até ${esc(prazoAvaliar(p))}.</p><button class="btn btn-borda btn-pequeno" type="submit">Avaliar cliente</button></form>`:"";
    const avaliacoesLoja=(p,o)=>`${o.nota!=null?avaliacaoFeita(o,"Avaliação do cliente:","Sua resposta")+formResposta(p,o):p.podeavaliar?'<p class="dica">O cliente ainda não avaliou este atendimento.</p>':""}${notaDoCliente(p,o)}`;
    // ---------- Pedido recorrente com o mesmo pet shop ----------
    const diaMes=s=>{const [a,m,d]=String(s).slice(0,10).split("-");return `${d}/${m}`;};
    const frequencia=n=>n===1?"toda semana":`a cada ${n} semanas`;
    const reservaTexto=p=>p.exclusivoate?dataHoraTexto(p.exclusivoate):"";
    // Tutor: ativar a repetição num pedido concluído, ou ver, pausar, retomar e cancelar a que já existe.
    const blocoRepetir=p=>{
      const r=p.recorrencia, aceita=(p.ofertas||[]).find(o=>o.aceita);
      if(r){
        const situacao=r.ativa
          ?`O próximo pedido é criado em <strong>${esc(diaMes(r.criarEm))}</strong> para <strong>${esc(dataHoraTexto(r.proxima))}</strong>. Por 48 h, só ${esc(r.loja)} pode enviar proposta.`
          :"Repetição pausada. Nenhum pedido novo é criado até você retomar.";
        return `<div class="pedido-bloco repetir-bloco${r.ativa?"":" pausada"}"><h3>${icone("repetir")}Repete ${esc(frequencia(r.semanas))} com ${esc(r.loja)}</h3><p class="dica">${situacao}</p><div class="acoes">${r.ativa?botao("fluxoRecPausar",r.id,"Pausar repetição","","borda btn-pequeno"):botao("fluxoRecRetomar",r.id,"Retomar repetição","","ouro btn-pequeno","repetir")}${botao("fluxoRecCancelar",r.id,"Cancelar repetição","","perigo btn-pequeno")}</div></div>`;
      }
      if(p.status!=="CONCLUIDO"||!aceita)return "";
      return `<details class="pedido-bloco repetir-det"><summary>${icone("repetir")}Repetir com ${esc(aceita.loja)}</summary>
        <form class="form-repetir" data-repetir="${esc(p.id)}">
          <label for="sem-${esc(p.id)}">Com que frequência?</label>
          <div class="contra-linha"><select id="sem-${esc(p.id)}" name="semanas" required>${[1,2,3,4].map(n=>`<option value="${n}"${n===2?" selected":""}>${frequencia(n)[0].toUpperCase()+frequencia(n).slice(1)}</option>`).join("")}</select><button class="btn btn-ouro btn-pequeno" type="submit">Ativar repetição</button></div>
          <small class="dica">Criamos o pedido com os mesmos pets e serviços 3 dias antes da data. Por 48 h só ${esc(aceita.loja)} vê o pedido; depois, outros pet shops também podem enviar proposta. Você pode pausar ou cancelar quando quiser.</small>
        </form></details>`;
    };
    // Tutor: pedido criado pela repetição, ainda reservado para a loja.
    const avisoReserva=p=>p.exclusivoate&&p.status==="ABERTO"?`<p class="info-linha reserva-linha">${icone("repetir")}<span>Pedido recorrente. Reservado para ${esc(p.recorrencia?.loja||"o seu pet shop")} até <strong>${esc(reservaTexto(p))}</strong>; depois, outros pet shops também podem enviar proposta.</span></p>`:"";
    // ---------- Fotos do atendimento ("como ficou") ----------
    const MAX_FOTOS=6;
    const galeriaFotos=(p,editavel=false)=>{
      const fs=p.fotos||[];
      if(!fs.length&&!editavel)return "";
      const itensGal=fs.map((f,i)=>`<li><button type="button" class="galeria-item" data-img-rota="fluxo/pedidos/${esc(p.id)}/fotos/${esc(f)}" data-img-alt="Foto ${i+1} do atendimento" aria-label="Ver foto ${i+1} ampliada"></button>${editavel?`<button type="button" class="galeria-remover" data-foto-remover="fluxo/pedidos/${esc(p.id)}/fotos/${esc(f)}" aria-label="Remover foto ${i+1}">${icone("lixeira")}</button>`:""}</li>`).join("");
      const adicionar=editavel&&fs.length<MAX_FOTOS?`<li><button type="button" class="galeria-add" data-foto-add="${esc(p.id)}">${icone("imagem")}<span>Adicionar</span></button><input type="file" data-foto-input="${esc(p.id)}" data-restam="${MAX_FOTOS-fs.length}" accept="image/jpeg,image/png,image/webp" multiple hidden></li>`:"";
      const dica=editavel?`<p class="dica">${fs.length?`${fs.length} de ${MAX_FOTOS} fotos.`:"Mostre ao cliente como o pet ficou."} O cliente recebe um aviso quando você envia.</p>`:"";
      return `<div class="pedido-bloco"><h3>Fotos do atendimento</h3>${dica}<ul class="galeria">${itensGal}${adicionar}</ul></div>`;
    };
    // ---------- Valor, horário e negociação de uma proposta ----------
    const prazoContra=o=>o.contradata?dataHoraTexto(new Date(new Date(o.contradata).getTime()+48*3600000).toISOString()):"";
    const precoProposta=o=>{
      if(o.valor==null)return `<div class="preco-proposta"><span class="preco-total a-combinar">Valor a combinar</span><small>Proposta enviada antes dos valores no app. Combine pelo chat.</small></div>`;
      const partes=[];
      if(o.negociacao==="ACEITA")partes.push(`serviços <s>${reais(o.valor)}</s> ${reais(o.contravalor)}`);
      else if(o.taxaleva!=null)partes.push(`serviços ${reais(o.valor)}`);
      if(o.taxaleva!=null)partes.push(`leva e traz ${Number(o.taxaleva)?reais(o.taxaleva):"grátis"}`);
      return `<div class="preco-proposta"><span class="preco-total">${reais(o.total)}</span>${partes.length?`<small>${partes.join(" + ")}</small>`:""}</div>`;
    };
    const horarioProposta=o=>o.horario?`<p class="info-linha">${icone("calendario")}<span>Atendimento: <strong>${esc(dataHoraTexto(o.horario))}</strong></span></p>`:"";
    // paraLoja: o texto muda de ponto de vista (tutor x pet shop).
    const negociacao=(o,paraLoja=false)=>{
      const n=o.negociacao;if(!n)return "";
      const t={
        PENDENTE:paraLoja?`O cliente propôs <strong>${reais(o.contravalor)}</strong> em vez de ${reais(o.valor)}. Responda até ${esc(prazoContra(o))}; sem resposta, vale o seu valor.`:`Você propôs <strong>${reais(o.contravalor)}</strong>. A loja tem até ${esc(prazoContra(o))} para responder.`,
        ACEITA:paraLoja?`Você aceitou a contraproposta de ${reais(o.contravalor)}.`:`A loja aceitou sua contraproposta de ${reais(o.contravalor)}.`,
        RECUSADA:paraLoja?`Você manteve o valor de ${reais(o.valor)} (o cliente propôs ${reais(o.contravalor)}).`:`A loja manteve o valor de ${reais(o.valor)} (você propôs ${reais(o.contravalor)}).`,
        EXPIRADA:paraLoja?`A contraproposta de ${reais(o.contravalor)} expirou sem resposta. Vale o seu valor.`:`A loja não respondeu em 48 h. Vale o valor original de ${reais(o.valor)}.`
      }[n];
      return t?`<p class="negociacao ${n.toLowerCase()}">${icone(n==="PENDENTE"?"relogio":n==="ACEITA"?"check":"documento")}<span>${t}</span></p>`:"";
    };
    const formContra=(p,o)=>`<details class="contra-det"><summary>${icone("dinheiro")}Fazer contraproposta</summary>
      <form class="form-contra" data-contra="${esc(p.id)}" data-oferta="${esc(o.id)}" data-original="${esc(o.valor)}">
        <label for="contra-${esc(o.id)}">Quanto você quer pagar pelos serviços? (R$)</label>
        <div class="contra-linha"><input type="text" id="contra-${esc(o.id)}" name="valor" inputmode="decimal" placeholder="Menos que ${esc(reais(o.valor))}" required><button class="btn btn-borda btn-pequeno" type="submit">Enviar</button></div>
        <small class="dica">Só uma contraproposta por proposta. A loja tem 48 h para aceitar ou manter o valor${o.taxaleva!=null?"; a taxa de leva e traz não muda":""}.</small>
      </form></details>`;
    const acoesTutor=(p,o)=>{
      if(!(p.status==="ABERTO"&&o.pendente&&!o.aceita))return "";
      const aceitar=o.negociacao==="PENDENTE"?"":botao("fluxoAceitar",p.id,"Aceitar proposta",`data-oferta="${esc(o.id)}"`,"ouro btn-pequeno","check");
      return aceitar+botao("fluxoRecusar",p.id,"Recusar",`data-oferta="${esc(o.id)}"`,"borda btn-pequeno");
    };
    const oferta=(p,o)=>`<div class="proposta${o.aceita?" aceita":""}"><span class="loja-avatar-p ${corLoja(o.shopid)}" aria-hidden="true">${esc(iniciais(o.loja).slice(0,1))}</span><div class="proposta-topo"><strong><a class="loja-link" href="loja.html?id=${encodeURIComponent(o.shopid)}">${esc(o.loja)}</a></strong>${estadoOferta(o)}</div><div class="proposta-corpo">${precoProposta(o)}${horarioProposta(o)}${o.descricao?`<p class="proposta-texto">${esc(o.descricao)}</p>`:""}<p class="info-linha">${icone("local")}<span>${esc(endereco(o))}</span></p>${negociacao(o)}<div class="acoes">${acoesTutor(p,o)}${linkChat(p.id,o.shopid)}</div>${p.status==="ABERTO"&&o.pendente&&!o.aceita&&o.valor!=null&&!o.negociacao?formContra(p,o):""}${p.status==="CONCLUIDO"&&o.aceita?avaliacaoTutor(p,o):""}</div></div>`;
    const grupo=(titulo,ps,render,aberto=true)=>`<details class="grupo-det"${aberto?" open":""}><summary>${titulo} <span class="segmento-num">${ps.length}</span></summary><div class="lista-cartoes-grupo">${ps.map(render).join("")||'<p class="dica">Nenhum registro.</p>'}</div></details>`;
    // Abas segmentadas: mostra um grupo por vez.
    const abas=(id,grupos)=>{
      const ativo=Math.max(0,grupos.findIndex(g=>g.itens.length));
      return `<div class="segmentos" role="tablist" aria-label="Filtrar pedidos">${grupos.map((g,k)=>`<button type="button" role="tab" id="aba-${id}-${k}" aria-controls="painel-${id}-${k}" aria-selected="${k===ativo}" tabindex="${k===ativo?0:-1}">${g.titulo}<span class="segmento-num">${g.itens.length}</span></button>`).join("")}</div>${grupos.map((g,k)=>`<div class="painel-pedidos lista-pedidos" role="tabpanel" id="painel-${id}-${k}" aria-labelledby="aba-${id}-${k}"${k===ativo?"":" hidden"}>${g.itens.map(g.render).join("")||`<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("pedidos")}</span><h3>${g.vazio}</h3></div>`}</div>`).join("")}`;
    };
    lista.addEventListener("click",e=>{
      const t=e.target.closest('.segmentos [role="tab"]');if(!t)return;
      const barra=t.parentElement;
      barra.querySelectorAll('[role="tab"]').forEach(b=>{const sel=b===t;b.setAttribute("aria-selected",String(sel));b.tabIndex=sel?0:-1;document.getElementById(b.getAttribute("aria-controls")).hidden=!sel;});
    });
    lista.addEventListener("keydown",e=>{
      const t=e.target.closest('.segmentos [role="tab"]');if(!t||!["ArrowLeft","ArrowRight"].includes(e.key))return;
      const todas=[...t.parentElement.querySelectorAll('[role="tab"]')];const prox=todas[(todas.indexOf(t)+(e.key==="ArrowRight"?1:-1)+todas.length)%todas.length];
      prox.focus();prox.click();
    });
    if(pagina==="meus"){
      intro.textContent="Abra um pedido para ver as propostas, aceitar a que preferir e avaliar o atendimento.";
      const ps=estadoApi.pedidos;
      const render=p=>{
        const pendentes=p.status==="ABERTO"?p.ofertas.filter(o=>o.pendente&&!o.aceita).length:0;
        const avaliar=p.status==="CONCLUIDO"&&p.podeavaliar&&p.ofertas.some(o=>o.aceita&&o.nota==null);
        const aviso=pendentes?`<span class="selo laranja">${pendentes===1?"1 proposta":pendentes+" propostas"}</span>`:avaliar?'<span class="selo laranja">Avaliar</span>':"";
        return `<article data-ancora="${esc(p.id)}" class="card pedido-card"><details class="pedido-detalhes"${pendentes||avaliar?" open":""}><summary>${topoPedido(p,aviso+'<span class="seta-detalhes" aria-hidden="true"></span>')}</summary><div class="pedido-conteudo">
          ${infos(p)}${avisoReserva(p)}
          <div class="pedido-bloco"><h3>Pets e serviços</h3>${itens(p)}</div>
          ${galeriaFotos(p)}
          ${(p.contatos||[]).length?`<p class="chamados info-linha">${icone("catalogo")}<span>Chamados pelo catálogo: ${esc(p.contatos.map(c=>c.loja).join(", "))}</span></p><div class="acoes">${p.contatos.filter(c=>!p.ofertas.some(o=>String(o.shopid)===String(c.shopid))).map(c=>linkChat(p.id,c.shopid,"Conversar com "+c.loja)).join("")}</div>`:""}
          <div class="pedido-bloco"><h3>Propostas</h3><div class="propostas">${p.ofertas.map(o=>oferta(p,o)).join("")||(p.exclusivoate?'<p class="dica">Nenhuma proposta ainda. O pet shop da repetição foi avisado.</p>':'<p class="dica">Nenhuma proposta ainda. Os pet shops da região já podem ver este pedido.</p>')}</div></div>
          ${blocoRepetir(p)}
          ${p.status==="ABERTO"?`<div class="pedido-acoes-finais">${botao("fluxoCancelar",p.id,"Cancelar pedido","","perigo btn-pequeno")}</div>`:""}
        </div></details></article>`;
      };
      lista.innerHTML=ps.length?abas("meus",[
        {titulo:"Em andamento",itens:ps.filter(p=>["ABERTO","EM_ANDAMENTO"].includes(p.status)),render,vazio:"Nenhum pedido em andamento"},
        {titulo:"Concluídos",itens:ps.filter(p=>p.status==="CONCLUIDO"),render,vazio:"Nenhum pedido concluído"},
        {titulo:"Cancelados",itens:ps.filter(p=>p.status==="CANCELADO"),render,vazio:"Nenhum pedido cancelado"}
      ]):`<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("pedidos")}</span><h2>Você ainda não fez pedidos</h2><p class="sub">Monte um pedido com os seus pets e receba propostas dos pet shops.</p><a class="btn btn-ouro" href="pedido.html">${icone("mais")}Fazer um pedido</a></div>`;
    } else if(pagina==="recebidos"){
      const ps=estadoApi.disponiveis||[], lojas=estadoApi.petshops||[];
      const chamados=ps.filter(p=>(p.contatos||[]).length).length;
      intro.textContent=!lojas.length?"Cadastre um pet shop para receber pedidos e enviar propostas."
        :ps.length?`${ps.length===1?"1 pedido aberto":ps.length+" pedidos abertos"} que seus pet shops podem atender${chamados?`. ${chamados===1?"1 cliente chamou":chamados+" clientes chamaram"} você pelo catálogo (no topo)`:""}.`:"Nenhum pedido aberto no momento.";
      const chamado=p=>(p.contatos||[]).length?`<p class="selo-chamado"><span class="selo">O cliente chamou você</span>${esc(p.contatos.map(c=>c.loja).join(", "))}</p><div class="acoes">${p.contatos.map(c=>linkChat(p.id,c.shopid,"Conversar com o cliente")).join("")}</div>`:"";
      const lojaChamada=(p,l)=>(p.contatos||[]).some(c=>String(c.shopid)===l.id);
      lista.className="lista-pedidos formulario-largo";
      lista.innerHTML=!lojas.length?`<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("loja")}</span><h2>Você ainda não tem pet shop</h2><p class="sub">Cadastre seu estabelecimento para receber pedidos da sua região.</p><a class="btn btn-ouro" href="cadastrar-petshop.html">${icone("mais")}Cadastrar pet shop</a></div>`
        :ps.map(p=>`<article data-ancora="${esc(p.id)}" class="card pedido-card cartao-recebido${(p.contatos||[]).length?" ped-chamado":""}"><div class="pedido-topo">${topoPedido(p)}</div><div class="pedido-conteudo">
          ${p.recorrente&&p.exclusivoate?`<p class="selo-chamado"><span class="selo violeta">${icone("repetir")}Pedido recorrente</span>Cliente que você já atendeu. Só você vê este pedido até ${esc(reservaTexto(p))}.</p>`:p.recorrente?`<p class="selo-chamado"><span class="selo violeta">${icone("repetir")}Pedido recorrente</span></p>`:""}${chamado(p)}${infos(p)}
          <div class="pedido-bloco"><h3>Pets e serviços</h3>${itens(p)}</div>
          ${galeriaFotos(p)}
          <form class="form-proposta" data-propor="${esc(p.id)}" data-leva="${p.levatraz?"1":""}">
            ${lojas.length>1?`<label for="shop-${esc(p.id)}">Enviar como</label><select id="shop-${esc(p.id)}" name="shop" required>${lojas.map(l=>`<option value="${esc(l.id)}" data-leva="${l.levaTraz?"1":""}" data-taxa="${esc(l.taxaLeva??0)}"${lojaChamada(p,l)?" selected":""}>${esc(l.nome)}</option>`).join("")}</select>`:`<input type="hidden" name="shop" value="${esc(lojas[0].id)}" data-leva="${lojas[0].levaTraz?"1":""}" data-taxa="${esc(lojas[0].taxaLeva??0)}">`}
            <div class="linha proposta-campos">
              <div><label for="valor-${esc(p.id)}">Valor dos serviços (R$)</label><input type="text" id="valor-${esc(p.id)}" name="valor" inputmode="decimal" placeholder="Ex.: 80,00" required></div>
              <div><label for="horario-${esc(p.id)}">Data e hora do atendimento</label><input type="datetime-local" id="horario-${esc(p.id)}" name="horario" value="${esc(paraCampoDataHora(p.agendamento))}" min="${esc(paraCampoDataHora(new Date(Date.now()+5*60000).toISOString()))}" max="${esc(paraCampoDataHora(new Date(Date.now()+366*86400000).toISOString()))}" required></div>
            </div>
            <label for="desc-${esc(p.id)}">Observações (opcional)</label>
            <textarea id="desc-${esc(p.id)}" name="descricao" maxlength="255" rows="2" placeholder="O que está incluso, condições, cuidados"></textarea>
            <p class="total-proposta" data-total aria-live="polite"></p>
            <button class="btn btn-ouro btn-pequeno" type="submit">Enviar proposta</button>
            <div data-zap aria-live="polite"></div>
          </form>
          ${p.ofertas.length?`<div class="propostas-enviadas">${p.ofertas.map(o=>`<span>${esc(o.loja)}: ${o.pendente&&o.negociacao==="PENDENTE"?`o cliente fez uma contraproposta. <a href="meus-servicos.html?pedido=${esc(p.id)}">Responder em Meus serviços</a>`:o.pendente?`proposta de ${reais(o.total)} enviada, aguardando o cliente`:"proposta encerrada"}</span>${(p.contatos||[]).some(c=>String(c.shopid)===String(o.shopid))?"":linkChat(p.id,o.shopid,"Conversar com o cliente")}`).join("")}</div>`:""}
        </div></article>`).join("")||`<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("caixa")}</span><h2>Nenhum pedido aberto agora</h2><p class="sub">Quando um tutor da sua região fizer um pedido que seus pet shops atendem, ele aparece aqui.</p></div>`;
    } else {
      intro.textContent="Acompanhe as propostas enviadas e conclua os serviços dos pedidos que o cliente aceitou.";
      const ps=estadoApi.atendimentos||[];
      lista.innerHTML=(estadoApi.petshops||[]).map(l=>{
        const registros=ps.filter(p=>p.ofertas.some(o=>String(o.shopid)===l.id));
        const aceito=p=>p.ofertas.some(o=>String(o.shopid)===l.id&&o.aceita);
        const ativos=registros.filter(p=>p.status==="EM_ANDAMENTO"&&aceito(p));
        const seloMinha=o=>o.aceita?'<span class="selo verde">Aceita</span>':o.pendente&&o.negociacao==="PENDENTE"?'<span class="selo laranja">Responda a contraproposta</span>':o.pendente?'<span class="selo laranja">Aguardando cliente</span>':'<span class="selo vermelho">Encerrada</span>';
        const responderContra=(p,o)=>p.status==="ABERTO"&&o.pendente&&o.negociacao==="PENDENTE"?botao("fluxoContraAceitar",p.id,`Aceitar ${reais(o.contravalor)}`,`data-oferta="${esc(o.id)}"`,"ouro btn-pequeno","check")+botao("fluxoContraRecusar",p.id,`Manter ${reais(o.valor)}`,`data-oferta="${esc(o.id)}"`,"borda btn-pequeno"):"";
        const minhaOferta=p=>p.ofertas.filter(o=>String(o.shopid)===l.id).map(o=>`<div class="proposta${o.aceita?" aceita":""}"><span class="loja-avatar-p ${corLoja(l.id)}" aria-hidden="true">${esc(iniciais(l.nome).slice(0,1))}</span><div class="proposta-topo"><strong>Sua proposta</strong>${seloMinha(o)}</div><div class="proposta-corpo">${precoProposta(o)}${horarioProposta(o)}${o.descricao?`<p class="proposta-texto">${esc(o.descricao)}</p>`:""}${negociacao(o,true)}${p.status==="CONCLUIDO"&&o.aceita?avaliacoesLoja(p,o):""}<div class="acoes">${responderContra(p,o)}${linkChat(p.id,l.id,"Conversar com o cliente")}</div></div></div>`).join("");
        const render=p=>{const podeConcluir=p.status==="EM_ANDAMENTO"&&aceito(p);return `<article data-ancora="${esc(p.id)}" class="card pedido-card"><div class="pedido-topo">${topoPedido(p)}</div><div class="pedido-conteudo">${infos(p)}<div class="pedido-bloco"><h3>Pets e serviços</h3>${itens(p,podeConcluir)}</div>${aceito(p)&&["EM_ANDAMENTO","CONCLUIDO"].includes(p.status)?galeriaFotos(p,true):""}${minhaOferta(p)}${podeConcluir&&(p.itens||[]).filter(i=>!i.concluido).length>1?`<div class="pedido-acoes-finais">${botao("fluxoConcluir",p.id,"Concluir todos deste pedido","","ouro btn-pequeno","check")}</div>`:""}</div></article>`;};
        const aguardando=registros.filter(p=>p.status==="ABERTO"&&p.ofertas.some(o=>String(o.shopid)===l.id&&o.pendente));
        const concluidos=registros.filter(p=>p.status==="CONCLUIDO"&&aceito(p));
        const encerrados=registros.filter(p=>!ativos.includes(p)&&!concluidos.includes(p)&&!aguardando.includes(p));
        return `<section class="card loja-secao" aria-labelledby="loja-${esc(l.id)}"><div class="loja-secao-topo"><span class="loja-avatar-p ${corLoja(l.id)}" aria-hidden="true">${esc(iniciais(l.nome).slice(0,1))}</span><h2 id="loja-${esc(l.id)}">${esc(l.nome)}</h2>${ativos.length>1?botao("fluxoLote",l.id,"Concluir todos os serviços pendentes","","ouro btn-pequeno","check"):""}</div><div class="loja-secao-corpo">${grupo("Em andamento",ativos,render)}${grupo("Aguardando cliente",aguardando,render)}${grupo("Concluídos",concluidos,render,false)}${grupo("Encerrados ou recusados",encerrados,render,false)}</div></section>`;
      }).join("")||`<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("loja")}</span><h2>Você ainda não tem pet shop</h2><p class="sub">Cadastre um estabelecimento para enviar propostas e acompanhar serviços.</p><a class="btn btn-ouro" href="cadastrar-petshop.html">${icone("mais")}Cadastrar pet shop</a></div>`;
    }
    // Proposta: mostra o total que o cliente verá (serviços + taxa de leva e traz da loja escolhida).
    const totalProposta=f=>{
      const saida=f.querySelector("[data-total]");if(!saida)return;
      const loja=f.elements.shop.tagName==="SELECT"?f.elements.shop.selectedOptions[0]:f.elements.shop;
      const botao=f.querySelector('button[type="submit"]');
      if(f.dataset.leva&&!loja.dataset.leva){saida.className="total-proposta alerta";saida.textContent="Este pedido pede leva e traz e esta loja não oferece. Ative o leva e traz em Meus pet shops para enviar proposta.";botao.disabled=true;return;}
      botao.disabled=false;
      const valor=lerReais(f.elements.valor.value),taxa=f.dataset.leva?Number(loja.dataset.taxa||0):0;
      saida.className="total-proposta";
      if(Number.isNaN(valor)||valor<=0){saida.textContent=f.dataset.leva?`O cliente pediu leva e traz: sua taxa de ${reais(taxa)} será somada ao valor.`:"";return;}
      saida.innerHTML=f.dataset.leva?`Total para o cliente: <strong>${reais(valor+taxa)}</strong> <small>(serviços ${reais(valor)} + leva e traz ${reais(taxa)})</small>`:`Total para o cliente: <strong>${reais(valor)}</strong>`;
    };
    lista.querySelectorAll(".form-proposta").forEach(totalProposta);
    lista.addEventListener("input",e=>{const f=e.target.closest(".form-proposta");if(f)totalProposta(f);});
    lista.addEventListener("change",e=>{const f=e.target.closest(".form-proposta");if(f)totalProposta(f);});
    marcarNaoLidasChat(lista);
    carregarImagens(lista);
    // Fotos do atendimento: escolher, reduzir (lado maior 1280 px), enviar uma a uma e recarregar.
    lista.addEventListener("click",async e=>{
      const add=e.target.closest("[data-foto-add]");
      if(add){add.parentElement.querySelector("[data-foto-input]").click();return;}
      const rem=e.target.closest("[data-foto-remover]");if(!rem)return;
      if(!(await perguntar("Remover esta foto do atendimento?",{texto:"O cliente deixa de ver esta foto.",confirmar:"Remover",perigo:true})))return;
      try{await pedirFoto("DELETE",rem.dataset.fotoRemover);sessionStorage.setItem("petnet_api_aviso","Foto removida.");location.reload();}
      catch(er){feedbackApi(msg,er.detalhe||er.message);}
    });
    lista.addEventListener("change",async e=>{
      const inp=e.target.closest("[data-foto-input]");if(!inp)return;
      const arquivos=[...inp.files];inp.value="";if(!arquivos.length)return;
      const restam=Number(inp.dataset.restam)||0;
      if(arquivos.length>restam)feedbackApi(msg,`Só cabem mais ${restam===1?"1 foto":restam+" fotos"} neste pedido; as primeiras foram enviadas.`);
      const botao=inp.parentElement.querySelector("[data-foto-add]");botao.disabled=true;botao.classList.add("enviando");
      let enviadas=0;
      try{for(const f of arquivos.slice(0,restam)){await postarImagem(`fluxo/pedidos/${encodeURIComponent(inp.dataset.fotoInput)}/fotos`,await reduzirImagem(f,1280,false));enviadas++;}}
      catch(er){feedbackApi(msg,er.detalhe||er.message);}
      finally{botao.disabled=false;botao.classList.remove("enviando");}
      if(enviadas){sessionStorage.setItem("petnet_api_aviso",enviadas===1?"Foto enviada ao cliente.":`${enviadas} fotos enviadas ao cliente.`);location.reload();}
    });
    // Link vindo do sino ou do chat (ex.: meus-pedidos.html?pedido=12): mostra a aba certa, abre o pedido e rola até ele.
    (()=>{
      const alvo=new URLSearchParams(location.search).get("pedido");if(!alvo)return;
      const card=lista.querySelector(`[data-ancora="${CSS.escape(alvo)}"]`);
      if(!card){feedbackApi(msg,pagina==="recebidos"?`O pedido #PN-${alvo} não está mais aberto para propostas.`:`O pedido #PN-${alvo} não foi encontrado nesta página.`);return;}
      const painel=card.closest('[role="tabpanel"]');
      if(painel&&painel.hidden)document.querySelector(`[aria-controls="${painel.id}"]`)?.click();
      for(let d=card.parentElement.closest("details");d;d=d.parentElement.closest("details"))d.open=true;
      const det=card.querySelector("details.pedido-detalhes");if(det)det.open=true;
      card.classList.add("pedido-destaque");
      if("scrollRestoration" in history)history.scrollRestoration="manual";
      const rolar=()=>card.scrollIntoView({block:"start"});
      setTimeout(rolar,60);if(document.readyState!=="complete")addEventListener("load",()=>setTimeout(rolar,60),{once:true});
      card.setAttribute("tabindex","-1");card.focus({preventScroll:true});
      setTimeout(()=>card.classList.remove("pedido-destaque"),2600);
    })();
    lista.addEventListener("click",async e=>{
      const b=e.target.closest("button[data-acao]");if(!b)return;
      const op=b.dataset.acao; if(!Object.hasOwn(PETNET_CONFIG.rotas,op))return;
      if(!(await perguntar(...perguntaAcao(op,b))))return;
      await executarApi(op,{id:b.dataset.id,oferta:b.dataset.oferta,item:b.dataset.item},undefined,{msg:msgPerto(b.parentElement,true),sucesso:"Pronto! Alteração salva."});
    });
    lista.addEventListener("submit",async e=>{
      const f=e.target;e.preventDefault();
      const msg=msgPerto(f);
      if(f.hasAttribute("data-avaliar"))return executarApi("fluxoAvaliar",{id:f.dataset.avaliar},{nota:Number(f.elements.nota.value),comentario:f.elements.comentario.value},{msg,sucesso:"Avaliação registrada."});
      if(f.hasAttribute("data-responder"))return executarApi("fluxoResponder",{id:f.dataset.responder},{texto:f.elements.texto.value},{msg,sucesso:"Resposta publicada."});
      if(f.hasAttribute("data-repetir"))return executarApi("fluxoRepetir",{id:f.dataset.repetir},{semanas:Number(f.elements.semanas.value)},{msg,sucesso:"Repetição ativada. Avisamos quando o próximo pedido for criado."});
      if(f.hasAttribute("data-avaliar-tutor"))return executarApi("fluxoAvaliarTutor",{id:f.dataset.avaliarTutor},{nota:Number(f.elements.nota.value)},{msg,sucesso:"Avaliação do cliente registrada."});
      if(f.hasAttribute("data-contra")){
        const valor=lerReais(f.elements.valor.value);
        if(Number.isNaN(valor)||valor<=0)return feedbackApi(msg,"Informe o valor da contraproposta, por exemplo 70,00.");
        const original=Number(f.dataset.original);
        if(original>0&&valor>=original)return feedbackApi(msg,`A contraproposta precisa ser menor que o valor da loja (${reais(original)}).`);
        return executarApi("fluxoContra",{id:f.dataset.contra,oferta:f.dataset.oferta},{valor},{msg,sucesso:"Contraproposta enviada. A loja tem até 48 h para responder."});
      }
      if(!f.hasAttribute("data-propor"))return;
      const valor=lerReais(f.elements.valor.value);
      if(Number.isNaN(valor)||valor<=0)return feedbackApi(msg,"Informe o valor dos serviços, por exemplo 80,00.");
      if(!f.elements.horario.value)return feedbackApi(msg,"Informe a data e a hora do atendimento.");
      if(new Date(f.elements.horario.value)<=new Date())return feedbackApi(msg,"A data e a hora do atendimento precisam ser no futuro.");
      const descricao=f.elements.descricao.value.trim();
      await executarApi("fluxoPropor",{id:f.dataset.propor},{shopId:idJava(f.elements.shop.value),descricao,valor,horario:f.elements.horario.value+":00"},{msg,recarregar:false,sucesso:"Proposta enviada. O cliente já pode vê-la em Meus pedidos.",depois:r=>{
        f.querySelector("[data-zap]").innerHTML=linkChat(f.dataset.propor,r.shopId??f.elements.shop.value,"Conversar com o cliente");
      }});
    });
    return;
  }

// ---------- Meus pedidos (cliente) ----------
  if (pagina === "meus") {
    const lista = document.getElementById("lista");

    function painelAvaliacao(p, solicitacao) {
      const avaliacoes = ler("petnet_avaliacoes");
      const doPetShop = avaliacoes.filter((a) => a.petshop === solicitacao.petshop);
      const media = doPetShop.length
          ? Math.round(doPetShop.reduce((soma, a) => soma + Number(a.nota || 0), 0) / doPetShop.length)
          : null;
      const minha = doPetShop.find((a) => a.pedido === p.id && a.dono === DONO);
      const registros = aceitesDaSolicitacao(p, solicitacao.id);
      const concluido = registros.length > 0 && registros.every((a) => a.concluido);
      const resumo = media
          ? `<p class="media-avaliacao">★ ${media}/5 · ${doPetShop.length} avaliação(ões)</p>`
          : '<p class="dica">Este pet shop ainda não recebeu avaliações.</p>';
      const listaAvaliacoes = doPetShop.length
          ? `<details class="avaliacoes-lista"><summary>Ver avaliações deste pet shop (${doPetShop.length})</summary>
          ${[...doPetShop].sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 5).map((a) => `
            <div class="avaliacao-item"><strong>${esc(a.nomeCliente || "Cliente PetNet")} · ${"★".repeat(Number(a.nota || 0))}${"☆".repeat(5 - Number(a.nota || 0))}</strong>
              ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ""}
              <small>${a.data ? new Date(a.data).toLocaleDateString("pt-BR") : ""}</small>
            </div>`).join("")}
        </details>`
          : "";

      let acaoAvaliacao = "";
      if (minha) {
        acaoAvaliacao = `<div class="minha-avaliacao"><strong>Sua avaliação: ${"★".repeat(Number(minha.nota))}${"☆".repeat(5 - Number(minha.nota))}</strong>${minha.comentario ? `<p>${esc(minha.comentario)}</p>` : ""}</div>`;
      } else if (concluido) {
        acaoAvaliacao = `<form class="form-avaliacao" data-pedido="${esc(p.id)}" data-shop="${esc(solicitacao.petshop)}">
        <strong>Avalie o atendimento</strong>
        <label>Sua nota</label>
        <div class="estrelas" role="radiogroup" aria-label="Nota de 1 a 5 estrelas">${[5, 4, 3, 2, 1].map((n) => {
          const idNota = `nota-${n}-${esc(solicitacao.id)}`;
          const nome = n === 1 ? "1 estrela" : `${n} estrelas`;
          return `<input type="radio" name="nota" id="${idNota}" value="${n}"${n === 5 ? " required" : ""}><label for="${idNota}" title="${nome}" aria-label="${nome}">★</label>`;
        }).join("")}</div>
        <label>Comentário (opcional)</label>
        <textarea name="comentario" rows="3" maxlength="500" placeholder="Conte como foi sua experiência"></textarea>
        <button class="btn btn-ouro" type="submit">Enviar avaliação</button>
      </form>`;
      } else {
        acaoAvaliacao = '<p class="dica">A avaliação ficará disponível quando o pet shop concluir todos os serviços.</p>';
      }
      return `<section class="painel-avaliacao"><h4>Avaliações de ${esc(solicitacao.nome || "Pet shop")}</h4>${resumo}${listaAvaliacoes}${acaoAvaliacao}</section>`;
    }

    function cartaoSolicitacao(p, s) {
      const registros = aceitesDaSolicitacao(p, s.id);
      const total = todosServicosPedido(p).length;
      // A proposta guarda um retrato do endereço no momento do envio.
      // Para propostas antigas, recupera o endereço cadastrado atualmente.
      const cadastroPetShop = ler("petnet_petshops").find((c) => c.id === s.petshop);
      const enderecoPetShop = s.enderecoPetshop || (cadastroPetShop && cadastroPetShop.endereco);
      const linhaEndereco = enderecoPetShop
          ? [
            [enderecoPetShop.logradouro, enderecoPetShop.numero].filter(Boolean).join(", ") +
            (enderecoPetShop.complemento ? ` - ${enderecoPetShop.complemento}` : ""),
            enderecoPetShop.bairro,
            [enderecoPetShop.cidade, enderecoPetShop.uf].filter(Boolean).join("/") ,
            enderecoPetShop.cep ? `CEP: ${enderecoPetShop.cep}` : ""
          ].filter((parte) => String(parte || "").trim()).join(" · ")
          : "Endereço não informado pelo pet shop.";
      const finalizados = registros.filter((a) => a.concluido).length;
      let estado = "Aguardando sua confirmação";
      let detalhe = "O pet shop enviou uma proposta pelo WhatsApp. Confira os serviços e confirme se deseja seguir com este atendimento.";
      let acoes = `<div class="acoes"><button class="btn btn-ouro acao" type="button" data-a="confirmar-solicitacao" data-pedido="${esc(p.id)}" data-solicitacao="${esc(s.id)}">Confirmar atendimento</button><button class="btn btn-borda acao" type="button" data-a="recusar-solicitacao" data-pedido="${esc(p.id)}" data-solicitacao="${esc(s.id)}">Recusar proposta</button></div>`;
      if (pedidoCancelado(p) || s.status === "cancelada_cliente") {
        estado = "Pedido cancelado";
        detalhe = "O cliente cancelou este pedido antes de confirmar o atendimento. O histórico foi preservado.";
        acoes = "";
      } else if (propostaDoProprioDono(p, s)) {
        estado = "Proposta inválida";
        detalhe = "Este pet shop é seu. Você não pode aceitar uma proposta do seu próprio pet shop.";
        acoes = "";
      } else if (s.status === "confirmada") {
        estado = "Confirmado por você";
        detalhe = `O pet shop concluiu ${finalizados} de ${registros.length || total} serviço(s). A conclusão é marcada pelo próprio pet shop.`;
        acoes = "";
      } else if (s.status === "recusada_cliente") {
        estado = "Proposta recusada";
        detalhe = "Você recusou esta proposta.";
        acoes = "";
      } else if (s.status === "nao_selecionada" || (s.status === "aguardando_cliente" && pedidoJaConfirmado(p))) {
        estado = "Outra proposta escolhida";
        detalhe = "Você confirmou a proposta de outro pet shop para este pedido.";
        acoes = "";
      }

      const servicos = (s.servicos || todosServicosPedido(p)).map((item) => {
        const pet = (p.itens || []).find((it) => it.petId === item.petId);
        return `<span class="chip">${esc((pet && pet.nome) || item.petNome || "Pet")}: ${esc(TIPOS[item.servico] || item.servico)}</span>`;
      }).join("");
      return `<div class="solicitacao-cliente">
      <div class="topo-item"><strong>${esc(s.nome || "Pet shop")}</strong><span class="selo ${s.status === "confirmada" ? "verde" : "laranja"}">${estado}</span></div>
      <p>${detalhe}</p>
      <div class="endereco-petshop-proposta">
        <strong>Endereço do pet shop</strong>
        <p>${esc(linhaEndereco)}</p>
      </div>
      <div class="servicos-pedido">${servicos}</div>${acoes}
      ${s.status === "confirmada" && !propostaDoProprioDono(p, s) ? painelAvaliacao(p, s) : ""}
    </div>`;
    }

    function desenhar() {
      const detalhesAbertos = new Set([...lista.querySelectorAll("details.pedido-detalhes[open]")].map((d) => d.dataset.pedido));
      const gruposAbertos = new Map([...lista.querySelectorAll("details.grupo-pedidos-status")].map((d) => [d.dataset.statusgrupo, d.open]));
      const todos = ler("petnet_pedidos").map((p, i) => ({ p, i })).filter(({ p }) => p.dono === DONO).reverse();

      const cartaoPedido = ({ p }) => {
        const estado = statusPedido(p);
        const solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
        const antigos = (p.aceites || []).filter((a) => a.confirmado !== false && !a.solicitacaoId);
        const nomesAntigos = [...new Set(antigos.map((a) => a.nome || "um pet shop"))].map(esc).join(", ");
        const solicitacoesDaRegiao = solicitacoes.filter((s) => {
          const cadastroPetShop = ler("petnet_petshops").find((c) => c.id === s.petshop);
          const enderecoPetShop = s.enderecoPetshop || (cadastroPetShop && cadastroPetShop.endereco);
          // Registros antigos sem endereço continuam no histórico; propostas novas são conferidas pela região salva.
          if (!enderecoCompleto(enderecoDoPedido(p)) || !enderecoCompleto(enderecoPetShop)) return true;
          return mesmaRegiao(enderecoDoPedido(p), enderecoPetShop);
        });
        const propostas = solicitacoesDaRegiao.length
            ? solicitacoesDaRegiao.map((s) => cartaoSolicitacao(p, s)).join("")
            : solicitacoes.length
                ? '<p class="dica">As propostas de pet shops fora da região deste pedido não são exibidas.</p>'
                : antigos.length
                    ? `<p class="sub">Este pedido foi aceito por ${nomesAntigos} em uma versão anterior do PetNet, antes do envio de propostas.</p>`
                    : '<p class="sub">Nenhum pet shop enviou uma solicitação ainda.</p>';
        const avisoCancelamento = pedidoCancelado(p)
            ? `<p class="dica">Pedido cancelado em ${p.canceladoEm ? new Date(p.canceladoEm).toLocaleString("pt-BR") : "uma data anterior"}. Os detalhes foram mantidos no histórico.</p>`
            : "";
        const acaoCancelamento = pedidoCancelado(p)
            ? ""
            : pedidoJaConfirmado(p)
                ? '<p class="dica">Este pedido já foi confirmado. Depois da confirmação, o cancelamento pelo cliente não fica disponível.</p>'
                : `<div class="acoes"><button class="btn btn-borda rem cancelar-pedido" type="button" data-id="${esc(p.id)}">Cancelar pedido</button></div>`;
        return `<article class="card ped pedido-card">
        <details class="pedido-detalhes" data-pedido="${esc(p.id)}"${detalhesAbertos.has(p.id) ? " open" : ""}>
          <summary><span><strong>Pedido ${esc(p.protocolo)}</strong><small>${p.data ? dataBR(p.data) : "Data não informada"}${p.hora ? " · " + esc(p.hora) : ""}</small></span><span class="selo ${estado.classe}">${estado.texto}</span><span class="seta-detalhes" aria-hidden="true"></span></summary>
          <div class="pedido-conteudo">
            ${corpoPedidoCliente(p)}
            <h4 class="titulo-solicitacoes">Solicitações dos pet shops</h4>
            ${avisoCancelamento}
            ${propostas}
            ${acaoCancelamento}
          </div>
        </details>
      </article>`;
      };

      const emAndamento = todos.filter(({ p }) => !pedidoCancelado(p) && statusPedido(p).texto !== "Concluído");
      const concluidos = todos.filter(({ p }) => !pedidoCancelado(p) && statusPedido(p).texto === "Concluído");
      const cancelados = todos.filter(({ p }) => pedidoCancelado(p));
      const renderizarGrupo = (chave, titulo, itens, vazio) => {
        const aberto = gruposAbertos.has(chave) ? gruposAbertos.get(chave) : true;
        return `<details class="grupo-det grupo-pedidos-status" data-statusgrupo="${chave}"${aberto ? " open" : ""}>
        <summary>${titulo} (${itens.length})</summary>
        <div class="lista-cartoes-grupo">${itens.map(cartaoPedido).join("") || `<p class="sub">${vazio}</p>`}</div>
      </details>`;
      };

      lista.innerHTML = todos.length
          ? renderizarGrupo("andamento", "Em andamento", emAndamento, "Você não tem pedidos em andamento.")
          + renderizarGrupo("concluidos", "Concluídos", concluidos, "Você ainda não concluiu nenhum pedido.")
          + renderizarGrupo("cancelados", "Cancelados", cancelados, "Você não tem pedidos cancelados.")
          : '<p class="sub">Você ainda não fez nenhum pedido. <a href="pedido.html"><u>Fazer um pedido</u></a></p>';
      contarNovos();
    }

    lista.addEventListener("click", async (e) => {
      const botaoCancelar = e.target.closest(".cancelar-pedido");
      if (botaoCancelar) {
        const pedidos = ler("petnet_pedidos");
        const pedido = pedidos.find((x) => x.id === botaoCancelar.dataset.id && x.dono === DONO);
        if (!pedido || pedidoCancelado(pedido)) return;
        if (pedidoJaConfirmado(pedido)) {
          avisar("Este pedido já foi confirmado. Não é possível cancelá-lo por aqui.");
          return;
        }
        if (!(await perguntar("Cancelar este pedido?", { texto: "Os pet shops deixam de vê-lo, mas ele continua no seu histórico.", confirmar: "Cancelar pedido", cancelar: "Voltar", perigo: true }))) return;

        pedido.cancelado = true;
        pedido.canceladoEm = new Date().toISOString();
        pedido.canceladoPor = DONO;
        (pedido.solicitacoes || []).forEach((s) => {
          if (s.status === "aguardando_cliente") {
            s.status = "cancelada_cliente";
            s.canceladaEm = pedido.canceladoEm;
          }
        });
        salvar("petnet_pedidos", pedidos);
        avisar("Pedido cancelado. Ele continua no seu histórico.", "ok");
        desenhar();
        return;
      }

      const b = e.target.closest(".acao");
      if (!b) return;
      const pedidos = ler("petnet_pedidos");
      const p = pedidos.find((x) => x.id === b.dataset.pedido && x.dono === DONO);
      const solicitacao = p && (p.solicitacoes || []).find((s) => s.id === b.dataset.solicitacao);
      if (!p || !solicitacao || pedidoCancelado(p)) return;

      if (propostaDoProprioDono(p, solicitacao)) {
        avisar("Você não pode aceitar uma proposta do seu próprio pet shop.");
        return;
      }

      if (b.dataset.a === "confirmar-solicitacao") {
        if (solicitacao.status !== "aguardando_cliente") return;
        if (pedidoJaConfirmado(p)) { avisar("Este pedido já foi confirmado."); desenhar(); return; }
        const shopAtual = ler("petnet_petshops").find(c => c.id === solicitacao.petshop);
        if (!shopAtual || !petshopOfereceTodos(p, shopAtual) || !mesmaRegiao(enderecoDoPedido(p), shopAtual.endereco)) { avisar("Este pet shop não está mais disponível para este pedido."); return; }
        const outraConfirmada = (p.solicitacoes || []).some((s) => s.id !== solicitacao.id && s.status === "confirmada");
        if (outraConfirmada) {
          avisar("Este pedido já foi confirmado com outro pet shop.");
          return;
        }

        solicitacao.status = "confirmada";
        solicitacao.confirmadaEm = new Date().toISOString();
        p.aceites = Array.isArray(p.aceites) ? p.aceites : [];
        p.aceites.filter((a) => a.solicitacaoId === solicitacao.id).forEach((a) => {
          a.confirmado = true;
          a.confirmadoEm = solicitacao.confirmadaEm;
        });
        (p.solicitacoes || []).filter((s) => s.id !== solicitacao.id && s.status === "aguardando_cliente").forEach((s) => {
          s.status = "nao_selecionada";
        });
        salvar("petnet_pedidos", pedidos);
        avisar("Proposta aceita! O pet shop já foi avisado.", "ok");
        desenhar();
      } else if (b.dataset.a === "recusar-solicitacao") {
        if (solicitacao.status !== "aguardando_cliente") return;
        if (!(await perguntar("Recusar esta proposta?", { texto: "O pet shop será avisado.", confirmar: "Recusar", perigo: true }))) return;

        solicitacao.status = "recusada_cliente";
        solicitacao.recusadaEm = new Date().toISOString();
        salvar("petnet_pedidos", pedidos);
        desenhar();
      }
    });

    lista.addEventListener("submit", async (e) => {
      const form = e.target.closest(".form-avaliacao");
      if (!form) return;
      e.preventDefault();
      const pedidoId = form.dataset.pedido;
      const petshopId = form.dataset.shop;
      const pedidos = ler("petnet_pedidos");
      const pedido = pedidos.find((p) => p.id === pedidoId && p.dono === DONO);
      const solicitacao = pedido && (pedido.solicitacoes || []).find((s) => s.petshop === petshopId && s.status === "confirmada");
      if (!pedido || !solicitacao) return;
      if (propostaDoProprioDono(pedido, solicitacao)) {
        avisar("Você não pode avaliar o seu próprio pet shop.");
        return;
      }
      const registros = aceitesDaSolicitacao(pedido, solicitacao.id);
      if (!registros.length || !registros.every((a) => a.concluido)) {
        avisar("Você poderá avaliar quando todos os serviços forem concluídos.");
        return;
      }
      const avaliacoes = ler("petnet_avaliacoes");
      if (avaliacoes.some((a) => a.pedido === pedidoId && a.petshop === petshopId && a.dono === DONO)) {
        avisar("Você já avaliou este atendimento.");
        return;
      }
      const nota = Number(form.elements.nota.value);
      if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
        avisar("Escolha uma nota de 1 a 5 estrelas.");
        return;
      }
      const comentario = form.elements.comentario.value.trim();

      avaliacoes.push({
        id: novoId(), pedido: pedidoId, protocolo: pedido.protocolo,
        petshop: petshopId, nomePetshop: solicitacao.nome || "Pet shop",
        dono: DONO, nomeCliente: contaAtual().nome || usuario.nome || "Cliente PetNet",
        nota, comentario, data: new Date().toISOString()
      });
      salvar("petnet_avaliacoes", avaliacoes);
      avisar("Obrigado pela avaliação!", "ok");
      desenhar();
    });
    desenhar();
  }

// ---------- Pedidos recebidos (pet shop) ----------
  if (pagina === "recebidos") {
    const casas = doDono("petnet_petshops").map(({ x }) => x);
    const lista = document.getElementById("lista");
    const resumo = document.getElementById("resumo-recebidos");
    // A escolha do estabelecimento existe apenas na demonstração, para ações, nunca para filtrar a lista.
    const contexto = document.createElement("div");
    const sel = document.createElement("select"); sel.id = "qual";
    const label = document.createElement("label"); label.htmlFor = sel.id; label.textContent = "Pet shop para realizar ações (demonstração)";
    contexto.append(label, sel); lista.before(contexto);
    contexto.hidden = !casas.length;
    sel.innerHTML = casas.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("");
    const atual = () => ler("petnet_petshops").find(c => c.id === sel.value && c.dono === DONO);
    {
      function desenhar() {
        const c = atual();
        const pedidos = ler("petnet_pedidos").slice().reverse();
        resumo.textContent = `${pedidos.length} pedido(s) na demonstração, sem filtros.`;
        lista.innerHTML = pedidos.map((p) => {
          const estadoGeral = statusPedido(p);
          if (!c) return `<article class="card ped"><h3>Pedido ${esc(p.protocolo)}</h3><p>${esc(estadoGeral.texto)}</p>${linhaDataPedido(p)}${(p.itens || []).map(it => `<div class="linha-pet"><strong>${esc(it.nome)}</strong><p>${(it.servicos || []).map(s => esc(TIPOS[s] || s)).join(", ")}</p></div>`).join("")}</article>`;
          const compativel = petshopOfereceTodos(p, c);
          const solicitacao = solicitacaoDoPetShop(p, c.id);
          const aceitesAntigos = aceitesDoPetShop(p, c.id);
          let estado = "Novo · compatível";
          let classe = "laranja";
          let dica = "Seu pet shop oferece todos os serviços deste pedido. Envie uma solicitação ao cliente para que ele confirme o atendimento em Meus pedidos.";
          let botoes = "";

          if (pedidoCancelado(p) || pedidoDoMesmoDonoDoPetShop(p, c)) {
            estado = estadoGeral.texto; dica = "Não há ações disponíveis para este pedido.";
          } else if (pedidoJaConfirmado(p) && !temPropostaDoPetShop(p, c.id)) {
            estado = estadoGeral.texto; dica = "Este pedido já foi confirmado e não recebe novas propostas.";
          } else if (!mesmaRegiao(enderecoDoPedido(p), c.endereco) && !temPropostaDoPetShop(p, c.id)) {
            estado = estadoGeral.texto; dica = "Na demonstração, a proposta exige um estabelecimento da mesma região.";
          } else if (!compativel && !temPropostaDoPetShop(p, c.id)) {
            estado = "Serviços incompatíveis";
            classe = "";
            dica = "Seu pet shop não oferece todos os serviços solicitados. Para evitar um atendimento incompleto, não é possível enviar proposta para este pedido.";
            botoes = "";
          } else if (solicitacao && solicitacao.status === "aguardando_cliente") {
            estado = "Aguardando cliente";
            dica = "A solicitação foi enviada. O cliente precisa confirmar o atendimento na página Meus pedidos.";
            botoes = '<button class="btn btn-borda acao" type="button" data-a="zap-pedido" data-id="' + esc(p.id) + '">Reenviar mensagem no WhatsApp</button>';
          } else if (solicitacao && solicitacao.status === "confirmada") {
            estado = statusPedido(p).texto === "Concluído" ? "Concluído" : "Confirmado pelo cliente";
            classe = "verde";
            dica = "O cliente confirmou! Acesse Meus serviços para acompanhar e concluir cada serviço individualmente.";
            botoes = '<button class="btn btn-borda acao" type="button" data-a="zap" data-id="' + esc(p.id) + '">Abrir WhatsApp</button><a class="btn btn-ouro" href="meus-servicos.html">Ir para Meus serviços</a>';
          } else if (solicitacao && solicitacao.status === "recusada_cliente") {
            estado = "Proposta recusada";
            dica = "O cliente recusou esta proposta.";
          } else if (solicitacao && solicitacao.status === "nao_selecionada") {
            estado = "Outra proposta escolhida";
            dica = "O cliente confirmou a proposta de outro pet shop.";
          } else if (aceitesAntigos.length) {
            estado = "Confirmado (pedido antigo)";
            classe = "verde";
            dica = "Este pedido foi aceito em uma versão anterior do PetNet. Continue o atendimento em Meus serviços.";
            botoes = '<a class="btn btn-ouro" href="meus-servicos.html">Ir para Meus serviços</a>';
          } else {
            botoes = '<button class="btn btn-ouro acao" type="button" data-a="solicitar" data-id="' + esc(p.id) + '">Enviar solicitação ao cliente pelo WhatsApp</button>';
          }

          return `<article class="card ped" data-pedido="${esc(p.id)}">
          <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p><p class="dica">Região do cliente: ${esc(textoRegiao(enderecoDoPedido(p)))}</p></div>
            <span class="selo ${classe}">${estado}</span></div>
          ${corpoPedidoRecebido(p, c)}
          <p class="dica">${dica}</p>
          <div class="acoes">${botoes}</div>
        </article>`;
        }).join("") || '<p class="card sub">Nenhum pedido cadastrado.</p>';
        contarNovos();
      }

      sel.onchange = desenhar;
      lista.addEventListener("click", async (e) => {
        const b = e.target.closest(".acao");
        if (!b) return;
        const c = atual();
        const pedidos = ler("petnet_pedidos");
        const p = pedidos.find((x) => x.id === b.dataset.id);
        if (!p || !c || pedidoCancelado(p)) return;
        if (b.dataset.a === "solicitar" && pedidoJaConfirmado(p)) { avisar("Este pedido já foi confirmado e não recebe novas propostas."); desenhar(); return; }
        if (b.dataset.a === "solicitar" && !mesmaRegiao(enderecoDoPedido(p), c.endereco)) {
          avisar("Este pedido é de outra cidade. Você só pode enviar propostas para clientes da sua cidade.");
          desenhar();
          return;
        }
        if (pedidoDoMesmoDonoDoPetShop(p, c)) {
          avisar("Este pedido é da sua própria conta. Você não pode enviar proposta para ele.");
          desenhar();
          return;
        }

        if (b.dataset.a === "zap-pedido") {
          const sol = solicitacaoDoPetShop(p, c.id);
          if (sol && sol.status === "aguardando_cliente" && !pedidoJaConfirmado(p)) window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
          return;
        } else if (b.dataset.a === "zap") {
          window.open(linkZap(p, c, aceitesDoPetShop(p, c.id)), "_blank", "noopener");
          return;
        } else if (b.dataset.a === "solicitar") {
          if (!petshopOfereceTodos(p, c)) {
            avisar("Para enviar proposta, seu pet shop precisa oferecer todos os serviços do pedido.");
            return;
          }
          if (temPropostaDoPetShop(p, c.id)) {
            avisar("Você já enviou uma proposta para este pedido.");
            return;
          }

          p.solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
          p.aceites = Array.isArray(p.aceites) ? p.aceites : [];
          const solicitacao = {
            id: novoId(), petshop: c.id, donoPetshop: c.dono || DONO, nome: c.nome,
            enderecoPetshop: { ...c.endereco },
            status: "aguardando_cliente", criadaEm: new Date().toISOString(),
            servicos: todosServicosPedido(p)
          };
          p.solicitacoes.push(solicitacao);
          solicitacao.servicos.forEach((item) => {
            p.aceites.push({
              solicitacaoId: solicitacao.id,
              petshop: c.id, donoPetshop: c.dono || DONO, nome: c.nome,
              petId: item.petId, petNome: item.petNome,
              servico: item.servico,
              confirmado: false, confirmadoEm: null,
              concluido: false, concluidoEm: null
            });
          });
          salvar("petnet_pedidos", pedidos);
          window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
        }
        desenhar();
      });
      desenhar();
    }
  }

// ---------- Meus serviços (pet shop: aceitos e concluídos) ----------
  if (pagina === "meusservicos") {
    const casas = doDono("petnet_petshops").map(({ x }) => x);
    const area = document.getElementById("lista");
    const barra = document.getElementById("barra");
    if (!casas.length) {
      area.innerHTML = '<p class="sub">Esta área é para pet shops. <a href="cadastrar-petshop.html"><u>Cadastre o seu pet shop</u></a> para ver seus serviços.</p>';
    } else {
      const fechados = new Set(); // grupos que a pessoa recolheu (a seta)
      const filtros = new Set();  // tipos de serviço marcados

      const cartao = (p, c, registros) => `<article class="card ped">
      <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div></div>
      ${linhaDataPedido(p)}
      ${registros.map((a) => {
        const pet = (p.itens || []).find((it) => it.petId === a.petId);
        const nomePet = (pet && pet.nome) || a.petNome || "Pet";
        return `<div class="servico-aceito-row">
          <div class="servico-aceito-info">
            <strong>${esc(nomePet)}</strong>
            <span>${esc(TIPOS[a.servico] || a.servico)}</span>
            ${pet && pet.medico ? `<small>${esc(pet.medico)}</small>` : ""}
            ${a.concluido ? `<small class="status-texto feito">Concluído${a.concluidoEm ? " em " + new Date(a.concluidoEm).toLocaleDateString("pt-BR") : ""}</small>` : '<small class="status-texto andamento">Aguardando conclusão</small>'}
          </div>
          <div class="servico-aceito-acoes">
            ${a.concluido ? "" : `<button class="btn btn-ouro acao" type="button" data-a="concluir" data-id="${esc(p.id)}" data-shop="${esc(c.id)}" data-pet="${esc(a.petId)}" data-servico="${esc(a.servico)}">Marcar como concluído</button>`}
            <button class="btn btn-borda acao" type="button" data-a="zap" data-id="${esc(p.id)}" data-shop="${esc(c.id)}" data-pet="${esc(a.petId)}" data-servico="${esc(a.servico)}">Abrir WhatsApp</button>
          </div>
        </div>`;
      }).join("")}
      ${p.obs ? `<p class="linha-pet">💬 ${esc(p.obs)}</p>` : ""}
    </article>`;

      // Agrupa vários serviços do mesmo pedido em um único cartão.
      function agruparPorPedido(registros) {
        const mapa = new Map();
        registros.forEach(({ p, a }) => {
          if (!mapa.has(p.id)) mapa.set(p.id, { p, aceites: [] });
          mapa.get(p.id).aceites.push(a);
        });
        return [...mapa.values()].reverse();
      }

      // Grupo com seta: clicar no título esconde ou mostra os pedidos.
      const grupo = (chave, titulo, itens, vazio, c) => `<details class="grupo-det" data-chave="${esc(chave)}"${fechados.has(chave) ? "" : " open"}>
      <summary>${titulo} (${itens.length})</summary>
      <div class="lista-cartoes-grupo">${itens.map((x) => cartao(x.p, c, x.aceites)).join("") || `<p class="sub">${filtros.size ? "Nenhum serviço com esse filtro." : vazio}</p>`}</div></details>`;

      function cartoesAguardandoCliente(c, pedidos) {
        const pendentes = pedidos.filter(p => !pedidoCancelado(p) && !pedidoJaConfirmado(p)).flatMap((p) => (p.solicitacoes || [])
            .filter((s) => s.petshop === c.id && s.status === "aguardando_cliente")
            .map((s) => ({ p, s })));
        return `<details class="grupo-det" data-chave="${esc(c.id)}-aguardando"${fechados.has(c.id + "-aguardando") ? "" : " open"}>
        <summary>Solicitações enviadas · aguardando cliente (${pendentes.length})</summary>
        <div class="lista-cartoes-grupo">${pendentes.map(({ p, s }) => `<article class="card ped">
          <div class="topo-item"><div><h3>Pedido ${esc(p.protocolo)}</h3><p>Cliente: ${esc(p.nome)}</p></div><span class="selo laranja">Aguardando confirmação</span></div>
          ${linhaDataPedido(p)}
          <div class="servicos-pedido">${s.servicos.map((item) => {
          const pet = (p.itens || []).find((it) => it.petId === item.petId);
          return `<span class="chip">${esc((pet && pet.nome) || item.petNome || "Pet")}: ${esc(TIPOS[item.servico] || item.servico)}</span>`;
        }).join("")}</div>
          <p class="dica">A proposta foi enviada. O cliente precisa confirmar em Meus pedidos antes de os serviços aparecerem como aceitos.</p>
          <div class="acoes"><button class="btn btn-borda acao" type="button" data-a="zap-pedido" data-id="${esc(p.id)}" data-shop="${esc(c.id)}">Reenviar mensagem no WhatsApp</button></div>
        </article>`).join("") || '<p class="sub">Nenhuma solicitação aguardando resposta.</p>'}</div>
      </details>`;
      }

      function desenhar() {
        const pedidos = ler("petnet_pedidos");
        area.innerHTML = casas.map((c) => {
          // Nunca exibe na área do estabelecimento um pedido criado pela própria conta.
          const pedidosDestePetShop = pedidos.filter((p) => !pedidoCancelado(p) && !pedidoDoMesmoDonoDoPetShop(p, c));
          const registros = pedidosDestePetShop.flatMap((p) => aceitesDoPetShop(p, c.id)
              .filter((a) => !filtros.size || filtros.has(a.servico))
              .map((a) => ({ p, a })));
          const aceitos = agruparPorPedido(registros.filter(({ a }) => !a.concluido));
          const concluidos = agruparPorPedido(registros.filter(({ a }) => a.concluido));
          const totalPendentes = registros.filter(({ a }) => !a.concluido).length;
          const acaoConcluirTodos = `<div class="acoes acao-concluir-todos">
          <button class="btn btn-ouro acao" type="button" data-a="concluir-todos" data-shop="${esc(c.id)}"${totalPendentes ? "" : " disabled"}>
            ${totalPendentes ? `Concluir ${filtros.size ? "serviços filtrados" : "todos os serviços pendentes"} (${totalPendentes})` : "Nenhum serviço pendente"}
          </button>
        </div>`;
          return `<h2>${esc(c.nome)}</h2>${acaoConcluirTodos}` + cartoesAguardandoCliente(c, pedidosDestePetShop) +
              grupo(c.id + "-aceitos", "Aceitos", aceitos, "Nenhum serviço confirmado pelo cliente.", c) +
              grupo(c.id + "-concluidos", "Concluídos", concluidos, "Nenhum serviço concluído ainda.", c);
        }).join("");
      }

      // Barra de filtros: cada filtro afeta somente os serviços aceitos daquele tipo.
      barra.innerHTML = `<strong>Filtrar por serviço</strong>
      <div class="pills">${Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${esc(k)}"><span>${esc(v)}</span></label>`).join("")}</div>
      <button class="btn btn-borda limpar" type="button" hidden>Limpar filtros</button>`;
      const limpar = barra.querySelector(".limpar");
      barra.addEventListener("change", (e) => {
        const campo = e.target.closest("input");
        if (!campo) return;
        if (campo.checked) filtros.add(campo.value); else filtros.delete(campo.value);
        limpar.hidden = !filtros.size;
        desenhar();
      });
      limpar.onclick = () => {
        filtros.clear();
        barra.querySelectorAll("input").forEach((i) => (i.checked = false));
        limpar.hidden = true;
        desenhar();
      };

      // Lembra quais grupos estão recolhidos, mesmo depois de redesenhar.
      area.addEventListener("toggle", (e) => {
        const d = e.target;
        if (!d.dataset || !d.dataset.chave) return;
        if (d.open) fechados.delete(d.dataset.chave); else fechados.add(d.dataset.chave);
      }, true);

      area.addEventListener("click", async (e) => {
        const b = e.target.closest(".acao");
        if (!b) return;
        const pedidos = ler("petnet_pedidos");
        const c = ler("petnet_petshops").find((x) => x.id === b.dataset.shop && x.dono === DONO);
        if (!c) return;

        if (b.dataset.a === "concluir-todos") {
          const pendentes = pedidos
              .filter((pedido) => !pedidoCancelado(pedido) && !pedidoDoMesmoDonoDoPetShop(pedido, c))
              .flatMap((pedido) => aceitesDoPetShop(pedido, c.id)
                  .filter((a) => !a.concluido && (!filtros.size || filtros.has(a.servico)))
                  .map((a) => ({ a, pedidoId:pedido.id })));
          if (!pendentes.length) {
            desenhar();
            return;
          }
          if (!(await perguntar(`Marcar ${pendentes.length} serviços ${filtros.size ? "do filtro atual" : "pendentes"} de ${c.nome} como concluídos?`, { confirmar: "Concluir" }))) return;

          const concluidoEm = new Date().toISOString();
          pendentes.forEach(({ a }) => {
            a.concluido = true;
            a.concluidoEm = concluidoEm;
          });
          salvar("petnet_pedidos", pedidos);
          avisar(`${pendentes.length} serviço(s) marcado(s) como concluído(s).`, "ok");
          desenhar();
          return;
        }

        const p = pedidos.find((x) => x.id === b.dataset.id);
        if (!p || pedidoCancelado(p)) return;
        if (pedidoDoMesmoDonoDoPetShop(p, c)) {
          avisar("Este pedido é da sua própria conta. Seu pet shop não pode atendê-lo.");
          desenhar();
          return;
        }
        if (b.dataset.a === "zap-pedido") {
          if (!pedidoJaConfirmado(p) && solicitacaoDoPetShop(p,c.id)?.status === "aguardando_cliente") window.open(linkZapSolicitacao(p, c), "_blank", "noopener");
          return;
        }
        const aceite = (p.aceites || []).find((a) => a.petshop === c.id && a.petId === b.dataset.pet && a.servico === b.dataset.servico && a.confirmado !== false);
        if (!aceite) return;

        if (b.dataset.a === "zap") {
          window.open(linkZap(p, c, [aceite]), "_blank", "noopener");
          return;
        }
        if (!(await perguntar(`Marcar ${aceite.petNome || "este pet"} · ${TIPOS[aceite.servico] || aceite.servico} como concluído?`, { confirmar: "Concluir" }))) return;

        aceite.concluido = true;
        aceite.concluidoEm = new Date().toISOString();
        salvar("petnet_pedidos", pedidos);
        desenhar();
      });
      desenhar();
    }
  }

// ---------- Perfil da conta ----------
  if (pagina === "perfil") {
    // Nota que os pet shops deram a este tutor: ele vê só a média e a quantidade.
    if (API) chamar("fluxoMinhaNota").then((n) => {
      const el = document.getElementById("perfil-nota"); if (!el || !n.avaliacoes) return;
      el.innerHTML = `${icone("estrela", "ic-preenchido")}<strong>${esc(Number(n.media).toFixed(1).replace(".", ","))}</strong><span>com os pet shops (${n.avaliacoes} ${n.avaliacoes === 1 ? "avaliação" : "avaliações"})</span>`;
      el.hidden = false;
    }).catch(() => {});
    const form = document.getElementById("form-perfil");
    const msg = document.getElementById("mensagem");
    const resumo = document.getElementById("resumo-perfil");
    const confirmacao = document.getElementById("confirmacao-perfil");
    const botaoSalvar = document.getElementById("btn-salvar-perfil");
    const conta = contaAtual();
    const nomeCampo = document.getElementById("perfil-nome");
    const cpfCampo = document.getElementById("perfil-cpf");
    const telefoneCampo = document.getElementById("perfil-tel");
    const emailCampo = document.getElementById("perfil-email");
    const senhaCampo = document.getElementById("perfil-senha");
    const enderecoCampos = {
      cep: document.getElementById("perfil-cep"),
      logradouro: document.getElementById("perfil-logradouro"),
      numero: document.getElementById("perfil-numero"),
      complemento: document.getElementById("perfil-complemento"),
      bairro: document.getElementById("perfil-bairro"),
      cidade: document.getElementById("perfil-cidade"),
      uf: document.getElementById("perfil-uf")
    };

    if(API) {ocultarCampo(cpfCampo); ajustarEndereco("perfil"); document.querySelector(".endereco-ajuda").textContent="Informe rua, número, bairro, cidade e estado. Seu endereço completo não aparece para outros usuários.";}
    const preencherCartao = (nome, email) => {
      document.getElementById("perfil-avatar").textContent = iniciais(nome);
      document.getElementById("perfil-nome-cartao").textContent = nome || "Sua conta";
      document.getElementById("perfil-email-cartao").textContent = email || "";
    };
    preencherCartao(conta.nome || usuario.nome, conta.email || usuario.email);
    // Foto do perfil: enviada na hora, independente do formulário de dados.
    const fotoInput = document.getElementById("perfil-foto");
    const fotoRotulo = document.getElementById("perfil-foto-rotulo");
    const fotoRemover = document.getElementById("perfil-foto-remover");
    const fotoMsg = document.getElementById("perfil-foto-msg");
    const avataresConta = () => [document.getElementById("perfil-avatar"), document.getElementById("btn-perfil"), document.querySelector(".menu-conta .avatar-botao")].filter(Boolean);
    async function mostrarFotoConta() {
      const versao = versaoFotoUsuario();
      if (versao) await Promise.all(avataresConta().map(el => aplicarFoto(el, "users/me/foto", versao)));
      else avataresConta().forEach(el => { el.classList.remove("com-foto"); el.textContent = iniciais(conta.nome || usuario.nome); });
      fotoRotulo.textContent = versao ? "Trocar foto" : "Adicionar foto";
      fotoRemover.hidden = !versao;
    }
    if (API) mostrarFotoConta(); else document.querySelector(".perfil-cartao .acoes-foto").hidden = true;
    fotoInput.addEventListener("change", async () => {
      const arquivo = fotoInput.files[0];
      fotoInput.value = "";
      if (!arquivo) return;
      fotoMsg.className = "msg"; fotoMsg.textContent = "Enviando foto…";
      fotoInput.disabled = true; fotoRotulo.setAttribute("aria-disabled", "true");
      try {
        const versao = await enviarFoto("users/me/foto", await reduzirImagem(arquivo));
        estadoApi.fotos = { ...(estadoApi.fotos || {}), usuario: versao };
        await mostrarFotoConta();
        feedbackApi(fotoMsg, "Foto atualizada.", true);
      } catch (e) { feedbackApi(fotoMsg, e.message || "Não foi possível enviar a foto."); }
      finally { fotoInput.disabled = false; fotoRotulo.removeAttribute("aria-disabled"); }
    });
    fotoRemover.addEventListener("click", async () => {
      if (!(await perguntar("Remover sua foto de perfil?", { confirmar: "Remover", perigo: true }))) return;
      fotoRemover.disabled = true;
      try {
        await removerFoto("users/me/foto");
        estadoApi.fotos = { ...(estadoApi.fotos || {}), usuario: null };
        await mostrarFotoConta();
        feedbackApi(fotoMsg, "Foto removida.", true);
      } catch (e) { feedbackApi(fotoMsg, e.message); }
      finally { fotoRemover.disabled = false; }
    });
    nomeCampo.value = conta.nome || "";
    cpfCampo.value = conta.cpf || "";
    telefoneCampo.value = conta.telefone || "";
    emailCampo.value = conta.email || "";
    aplicarUfMaiuscula(enderecoCampos.uf);
    Object.entries(enderecoCampos).forEach(([campo, elemento]) => { elemento.value = (conta.endereco && conta.endereco[campo]) || ""; });
    mascaraCpf(cpfCampo);
    mascaraTel(telefoneCampo);
    mascaraCep(enderecoCampos.cep);

    // Compara os dados normalizados, incluindo o endereço, para habilitar o salvamento.
    const normalizarDados = (dados) => {
      const endereco = dados.endereco || {};
      if(API) return {nome:String(dados.nome||"").trim().replace(/\s+/g," "),telefone:digitos(dados.telefone),email:String(dados.email||"").trim().toLowerCase(),logradouro:String(endereco.logradouro||"").trim()};
      return {
        nome: String(dados.nome || "").trim().replace(/\s+/g, " "),
        cpf: String(dados.cpf || "").replace(/\D/g, ""),
        telefone: String(dados.telefone || "").replace(/\D/g, ""),
        email: String(dados.email || "").trim().toLowerCase(),
        cep: String(endereco.cep || "").replace(/\D/g, ""),
        logradouro: normalizar(endereco.logradouro),
        numero: normalizar(endereco.numero),
        complemento: normalizar(endereco.complemento),
        bairro: normalizar(endereco.bairro),
        cidade: normalizar(endereco.cidade),
        uf: normalizar(endereco.uf)
      };
    };
    const dadosDoFormulario = () => ({
      nome: nomeCampo.value,
      cpf: cpfCampo.value,
      telefone: telefoneCampo.value,
      email: emailCampo.value,
      endereco: Object.fromEntries(Object.entries(enderecoCampos).map(([campo, elemento]) => [campo, elemento.value]))
    });
    let dadosOriginais = normalizarDados({
      nome: conta.nome,
      cpf: conta.cpf,
      telefone: conta.telefone,
      email: conta.email,
      endereco: conta.endereco || {}
    });
    let enderecoPendente = !(API ? enderecoApiValido(conta.endereco) : enderecoCompleto(conta.endereco));

    function existemAlteracoes() {
      const atuais = normalizarDados(dadosDoFormulario());
      return enderecoPendente || Object.keys(dadosOriginais).some((campo) => atuais[campo] !== dadosOriginais[campo]);
    }

    // A confirmação por senha só aparece quando pelo menos um dado mudou de verdade.
    function atualizarEstadoDoFormulario() {
      const alterado = existemAlteracoes();
      confirmacao.hidden = !alterado;
      botaoSalvar.hidden = !alterado;
      senhaCampo.required = alterado;

      if (!alterado) {
        senhaCampo.value = "";
        msg.className = "msg";
        msg.textContent = "";
        resumo.textContent = "Seus dados estão atualizados. Altere alguma informação para habilitar o salvamento.";
      } else {
        msg.className = "msg";
        msg.textContent = "";
        resumo.textContent = enderecoPendente && !(API ? enderecoApiValido(dadosDoFormulario().endereco) : enderecoCompleto(dadosDoFormulario().endereco))
            ? "Complete seu endereço para habilitar os pedidos da sua região. Informe sua senha para salvar."
            : "Há alterações ainda não salvas. Informe sua senha atual para confirmar.";
      }
      return alterado;
    }

    [nomeCampo, cpfCampo, telefoneCampo, emailCampo, ...Object.values(enderecoCampos)].forEach((campo) => {
      campo.addEventListener("input", atualizarEstadoDoFormulario);
      campo.addEventListener("change", atualizarEstadoDoFormulario);
    });

    // Estado inicial: nenhum campo foi alterado, então senha e botão ficam ocultos.
    atualizarEstadoDoFormulario();

    form.onsubmit = async (e) => {
      e.preventDefault();
      msg.className = "msg erro";

      // Também bloqueia o envio por Enter ou por acionamento programático sem mudanças.
      if (!atualizarEstadoDoFormulario()) {
        msg.className = "msg";
        resumo.textContent = "Nenhuma alteração foi detectada. Modifique algum dado para habilitar o salvamento.";
        return;
      }

      const nome = nomeCampo.value.trim().replace(/\s+/g, " ");
      const cpf = cpfCampo.value.trim();
      const telefone = telefoneCampo.value.trim();
      const email = emailCampo.value.trim().toLowerCase();
      const senha = senhaCampo.value;
      const endereco = Object.fromEntries(Object.entries(enderecoCampos).map(([campo, elemento]) => [campo, elemento.value.trim()]));
      endereco.uf = String(endereco.uf || "").toUpperCase();

      if (nome.split(" ").length < 2) { msg.textContent = "Digite seu nome completo (nome e sobrenome)."; return; }
      if (!API && !cpfValido(cpf)) { msg.textContent = "CPF inválido. Confira os números."; return; }
      if (!telefoneValido(telefone)) { msg.textContent = "Digite um telefone com DDD."; return; }
      if (!email) { msg.textContent = "Digite seu e-mail."; return; }
      if (!(API ? enderecoApiValido(endereco) : enderecoCompleto(endereco))) { msg.textContent = API ? "Informe o endereço completo (até 255 caracteres)." : "Preencha o endereço completo, incluindo CEP, rua, número, bairro, cidade e UF."; return; }
      if (API) {
        if (!senha) { msg.textContent = "Informe a senha atual."; return; }
        try {
          const dto=dtoUsuario({nome,telefone,email,endereco});
          const alterouEmail=email!==conta.email;
          return await executarApi("perfil", {id:DONO}, dto, {msg,senhaConfirmacao:senha,sucesso:alterouEmail?"Perfil atualizado. Entre novamente com o novo e-mail.":"Perfil atualizado.",destino:alterouEmail?"index.html":null,depois:()=>{if(alterouEmail)limparSessao();}});
        } catch(e) {feedbackApi(msg,e.message);return;}
      }
      if (!senha || senha !== conta.senha) { msg.textContent = "Senha atual incorreta. As alterações não foram salvas."; senhaCampo.value = ""; senhaCampo.focus(); return; }

      const contas = ler("petnet_contas");
      const cpfNumeros = cpf.replace(/\D/g, "");
      const duplicada = contasComLegado().some((c) => {
        const mesmoCadastro = (c.id || c.email) === DONO || c.email === conta.email;
        return !mesmoCadastro && (String(c.cpf || "").replace(/\D/g, "") === cpfNumeros || String(c.email || "").toLowerCase() === email);
      });
      if (duplicada) { msg.textContent = "Já existe outra conta usando esse CPF ou e-mail."; return; }

      const contaSalva = salvarContaAtual({
        ...conta,
        id: conta.id || DONO,
        nome,
        cpf,
        telefone,
        email,
        endereco
      });
      conta.nome = contaSalva.nome;
      conta.cpf = contaSalva.cpf;
      conta.telefone = contaSalva.telefone;
      conta.email = contaSalva.email;
      conta.endereco = contaSalva.endereco;
      senhaCampo.value = "";

      // Os dados recém-salvos passam a ser a nova referência. A confirmação desaparece
      // até que o usuário faça outra alteração real.
      enderecoPendente = false;
      dadosOriginais = normalizarDados({ nome, cpf, telefone, email, endereco });
      confirmacao.hidden = true;
      botaoSalvar.hidden = true;
      senhaCampo.required = false;

      const nomeMenu = document.querySelector(".menu-nome");
      if (nomeMenu) nomeMenu.textContent = nome;
      preencherCartao(nome, email);
      resumo.textContent = "Seus dados foram atualizados com sucesso. Altere algum campo para fazer uma nova atualização.";
      msg.className = "msg ok";
      msg.textContent = "Perfil atualizado! Seus próximos pedidos usarão seus dados e serão filtrados pela sua cidade e estado.";
    };
  }

// ---------- Cadastro de pet (somente formulário) ----------
  if (pagina === "pet") {
    const form = document.getElementById("form-pet");
    const msg = document.getElementById("mensagem");

    const especies = document.getElementById("pet-especie");
    const painelOutro = document.getElementById("pet-especie-extra");
    const campoOutro = document.getElementById("pet-especie-outro");
    const especieSelecionada = () => especies.querySelector('input[name="especie"]:checked')?.value || "Outro";

    function atualizarEspecie() {
      const outro = especieSelecionada() === "Outro";
      painelOutro.classList.toggle("aberto", outro);
      painelOutro.setAttribute("aria-hidden", String(!outro));
      campoOutro.disabled = !outro;
      campoOutro.required = outro;
      campoOutro.setCustomValidity("");
    }

    especies.querySelectorAll('input[name="especie"]').forEach(i => i.nextElementSibling.insertAdjacentHTML("afterbegin", iconeEspecie(i.value)));
    especies.addEventListener("change", atualizarEspecie);
    campoOutro.addEventListener("input", () => campoOutro.setCustomValidity(""));
    window.addEventListener("pageshow", atualizarEspecie);
    const editarId = new URLSearchParams(location.search).get("editar");
    const petEdicao = editarId && ler("petnet_pets").find(p => p.id === editarId && p.dono === DONO);
    let campoNascimento = null;
    if (API) {
      const nomeCampo = document.getElementById("pet-nome");
      const racaCampo = document.getElementById("pet-raca");
      const medicoCampo = document.getElementById("pet-medico");
      nomeCampo.maxLength = 255; racaCampo.maxLength = 255; medicoCampo.maxLength = 200;
      const rotulo = document.createElement("label");
      rotulo.htmlFor = "pet-nasc"; rotulo.textContent = "Data de nascimento (opcional)";
      campoNascimento = document.createElement("input");
      campoNascimento.type = "date"; campoNascimento.id = "pet-nasc";
      campoNascimento.max = dataLocalHoje();
      campoNascimento.value = dataNascimentoCampo(petEdicao?.nasc);
      const antes = form.querySelector('label[for="pet-medico"]') || medicoCampo;
      antes.before(rotulo, campoNascimento);
    }
    if (editarId && !petEdicao) { form.hidden = true; form.insertAdjacentHTML("beforebegin", '<p class="card">Pet não encontrado na sua conta. <a href="meus-pets.html">Voltar para Meus pets</a>.</p>'); }
    if (petEdicao) {
      document.querySelector("main h1").textContent = "Editar pet";
      document.querySelector("main .sub").textContent = API ? "Atualize os dados do seu pet. Os pedidos usam sempre o cadastro atual." : "Atualize os dados do seu pet. Pedidos existentes mantêm as informações originais.";
      for (const k of ["nome","peso","raca","medico"]) document.getElementById(`pet-${k}`).value = petEdicao[k] || "";
      const especie = ["Cachorro","Gato","Ave"].includes(petEdicao.especie) ? petEdicao.especie : "Outro";
      especies.querySelector(`input[value="${especie}"]`).checked = true;
      if (especie === "Outro") campoOutro.value = petEdicao.especie || "";
      form.querySelector('button[type="submit"]').textContent = "Salvar alterações";
    }
    atualizarEspecie();
    // Foto do pet: escolhida aqui, enviada depois que o pet é salvo (o pet novo ainda não tem ID).
    const fotoPetInput = document.getElementById("pet-foto");
    const fotoPetPrevia = document.getElementById("pet-foto-previa");
    const fotoPetRotulo = document.getElementById("pet-foto-rotulo");
    const fotoPetRemover = document.getElementById("pet-foto-remover");
    let fotoPetNova = null, fotoPetRemovida = false, fotoPetPreviaUrl = null;
    const temFotoSalva = () => Boolean(petEdicao && versaoFotoPet(petEdicao.id)) && !fotoPetRemovida;
    function previaPadrao() { fotoPetPrevia.classList.remove("com-foto"); fotoPetPrevia.innerHTML = iconeEspecie(especieSelecionada() === "Outro" ? campoOutro.value : especieSelecionada()); }
    function atualizarFotoPet() {
      const tem = Boolean(fotoPetNova) || temFotoSalva();
      fotoPetRotulo.textContent = tem ? "Trocar foto" : "Escolher foto";
      fotoPetRemover.hidden = !tem;
    }
    if (!API) document.querySelector(".foto-campo").hidden = true;
    else {
      previaPadrao();
      if (petEdicao) aplicarFoto(fotoPetPrevia, `pets/${petEdicao.id}/foto`, versaoFotoPet(petEdicao.id));
      especies.addEventListener("change", () => { if (!fotoPetPrevia.classList.contains("com-foto")) previaPadrao(); });
      atualizarFotoPet();
    }
    fotoPetInput.addEventListener("change", async () => {
      const arquivo = fotoPetInput.files[0];
      fotoPetInput.value = "";
      if (!arquivo) return;
      try {
        fotoPetNova = await reduzirImagem(arquivo);
        if (fotoPetPreviaUrl) URL.revokeObjectURL(fotoPetPreviaUrl);
        fotoPetPreviaUrl = URL.createObjectURL(fotoPetNova);
        const img = new Image(); img.alt = ""; img.src = fotoPetPreviaUrl;
        fotoPetPrevia.replaceChildren(img); fotoPetPrevia.classList.add("com-foto");
        msg.className = "msg"; msg.textContent = "Foto pronta. Ela será enviada quando você salvar o pet.";
      } catch (e) { feedbackApi(msg, e.message); }
      atualizarFotoPet();
    });
    fotoPetRemover.addEventListener("click", () => {
      if (fotoPetNova) fotoPetNova = null; else fotoPetRemovida = true;
      if (temFotoSalva()) aplicarFoto(fotoPetPrevia, `pets/${petEdicao.id}/foto`, versaoFotoPet(petEdicao.id)); else previaPadrao();
      msg.className = "msg"; msg.textContent = fotoPetRemovida ? "A foto será removida quando você salvar." : "";
      atualizarFotoPet();
    });
    // Roda depois de salvar os dados; falha na foto não desfaz o pet salvo.
    async function salvarFotoPet(resposta) {
      const id = editarId || resposta?.id;
      if (!id || (!fotoPetNova && !fotoPetRemovida)) return;
      try {
        if (fotoPetNova) await enviarFoto(`pets/${id}/foto`, fotoPetNova);
        else await removerFoto(`pets/${id}/foto`);
      } catch (e) { return `${editarId ? "Pet atualizado" : "Pet registrado"}, mas a foto não foi salva: ${e.message} Tente de novo em Editar.`; }
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      const selecionada = especieSelecionada();
      const especie = selecionada === "Outro" ? campoOutro.value.trim() : selecionada;
      if (!especie) {
        campoOutro.setCustomValidity("Informe a espécie do seu pet.");
        campoOutro.reportValidity();
        return;
      }
      const nome = document.getElementById("pet-nome").value.trim();
      const raca = document.getElementById("pet-raca").value.trim();
      const peso = Number(document.getElementById("pet-peso").value);
      if (!nome || !raca || !Number.isFinite(peso) || peso < 0.1) { msg.className = "msg erro"; msg.textContent = "Informe nome, raça e peso válido do pet."; return; }
      const pets = ler("petnet_pets");
      const indice = pets.findIndex(p => p.id === editarId && p.dono === DONO);
      if (editarId && indice < 0) return;
      const petSalvo = {
        id: editarId || (API ? undefined : novoId()), dono: DONO,
        nome: document.getElementById("pet-nome").value.trim(),
        peso: document.getElementById("pet-peso").value,
        especie,
        raca: document.getElementById("pet-raca").value.trim(),
        medico: document.getElementById("pet-medico").value.trim(),
      };
      if(API) {try {return await executarApi(editarId?"petEditar":"petCriar",editarId?{id:editarId}:{},dtoPet({nome,peso,especie,raca,medico:petSalvo.medico,nasc:campoNascimento.value},petEdicao),{msg,sucesso:editarId?"Pet atualizado.":"Pet cadastrado!",destino:"meus-pets.html",depois:salvarFotoPet});}catch(e){feedbackApi(msg,e.message);return;}}
      if (editarId) pets[indice] = { ...pets[indice], ...petSalvo }; else pets.push(petSalvo);
      salvar("petnet_pets", pets);
      if (editarId) { msg.className = "msg ok"; msg.innerHTML = 'Pet atualizado! <a href="meus-pets.html"><u>Voltar para Meus pets</u></a>.'; return; }
      form.reset();
      atualizarEspecie();
      msg.className = "msg ok";
      msg.innerHTML = 'Pet salvo! Você já pode conferir em <a href="meus-pets.html"><u>Meus pets</u></a>.';
    };
  }

// ---------- Meus pets (somente listagem e gerenciamento) ----------
  if (pagina === "meuspets") {
    const lista = document.getElementById("lista-pets");

    function desenhar() {
      lista.innerHTML = doDono("petnet_pets").map(({ x: p }) => {
        const idade = idadePet(p.nasc);
        const peso = String(p.peso ?? "").replace(".", ",");
        return `<article class="card pet-card">
        <div class="pet-cabecalho">
          <span class="pet-avatar" aria-hidden="true" data-foto-pet="${esc(p.id)}">${iconeEspecie(p.especie)}</span>
          <div><h3>${esc(p.nome)}</h3><p>${esc([p.raca, p.especie].filter(Boolean).join(" · "))}</p></div>
        </div>
        <dl class="pet-dados">
          <div><dt>Peso</dt><dd>${peso ? esc(peso) + " kg" : "—"}</dd></div>
          <div><dt>Idade</dt><dd>${idade ? esc(idade) : "Não informada"}</dd></div>
        </dl>
        <div class="pet-obs">${icone("remedio")}<p><span class="sr-only">Informações médicas: </span>${esc(p.medico || "Sem informações médicas")}</p></div>
        <div class="pet-acoes">
          <a class="btn btn-borda btn-pequeno" href="cadastrar-pet.html?editar=${encodeURIComponent(p.id)}">${icone("editar")}Editar</a>
          <button class="btn btn-perigo btn-pequeno rem" type="button" data-id="${esc(p.id)}" aria-label="Remover ${esc(p.nome)}">${icone("lixeira")}Remover</button>
        </div>
      </article>`;
      }).join("") || `<div class="card estado-vazio">
      <span class="estado-vazio-ic" aria-hidden="true">${icone("pets")}</span>
      <h2>Seus pets aparecerão aqui</h2>
      <p class="sub">Cadastre o primeiro para começar a montar pedidos.</p>
      <a class="btn btn-ouro" href="cadastrar-pet.html">${icone("mais")}Cadastrar meu primeiro pet</a>
    </div>`;
      aplicarFotosPets(lista);
    }

    lista.addEventListener("click", async e => {
      const b = e.target.closest(".rem");
      if (!b || !(await perguntar("Remover este pet?", { texto: API ? "Pets com histórico de pedidos não podem ser excluídos." : "Os pedidos já enviados continuam com os dados dele.", confirmar: "Remover", perigo: true }))) return;
      if (API) return executarApi("petRemover", {id:b.dataset.id}, undefined, {sucesso:"Pet removido."});
      salvar("petnet_pets", ler("petnet_pets").filter(p => !(p.id === b.dataset.id && p.dono === DONO)));
      desenhar();
    });
    desenhar();
  }

// ---------- Cadastrar pet shop (somente cadastro de novos estabelecimentos) ----------
  if (pagina === "petshop") {
    const msg = document.getElementById("mensagem");
    const cnpj = document.getElementById("ps-cnpj");
    const tel = document.getElementById("ps-tel");
    const cep = document.getElementById("ps-cep");
    const uf = document.getElementById("ps-uf");
    const tiposArea = document.getElementById("tipos");
    const form = document.getElementById("form-petshop");

    if(API) {
      ajustarEndereco("ps",true); tiposArea.previousElementSibling.textContent="Serviços oferecidos";
      document.querySelector("main .sub").textContent="Cadastre seu estabelecimento para receber pedidos dos tutores da região e enviar propostas.";
      document.querySelector(".endereco-ajuda").textContent="Informe o endereço para que o cliente saiba onde será atendido.";
    }
    tiposArea.innerHTML = Object.entries(TIPOS).map(([k, v]) => `<label class="pill"><input type="checkbox" value="${esc(k)}"><span>${esc(v)}</span></label>`).join("");
    if (API) form.querySelector('button[type="submit"]').insertAdjacentHTML("beforebegin", campoLevaTraz("ps") + campoPaginaLoja("ps"));

    cnpj.oninput = () => {
      cnpj.value = formatarCnpj(cnpj.value);
    };
    mascaraTel(tel);
    mascaraCep(cep);
    aplicarUfMaiuscula(uf);

    form.onsubmit = async (e) => {
      e.preventDefault();
      msg.className = "msg erro";
      const nome = document.getElementById("ps-nome").value.trim();
      const cnpjNumero = cnpjLimpo(cnpj.value);
      const telefone = tel.value.trim();
      const tipos = [...tiposArea.querySelectorAll("input:checked")].map((c) => c.value);
      const endereco = {
        cep: cep.value.trim(),
        logradouro: document.getElementById("ps-logradouro").value.trim(),
        numero: document.getElementById("ps-numero").value.trim(),
        complemento: document.getElementById("ps-complemento").value.trim(),
        bairro: document.getElementById("ps-bairro").value.trim(),
        cidade: document.getElementById("ps-cidade").value.trim(),
        uf: uf.value.trim().toUpperCase()
      };

      if (!nome) { msg.textContent = "Digite o nome do pet shop."; return; }
      if (!cnpjValido(cnpjNumero)) { msg.textContent = "CNPJ inválido. Confira os dígitos verificadores."; return; }
      if (!telefoneValido(telefone)) { msg.textContent = "Digite um telefone com DDD."; return; }
      if (!(API ? enderecoApiValido(endereco,true) : enderecoCompleto(endereco))) { msg.textContent = "Preencha o endereço completo do estabelecimento."; return; }
      if (!tipos.length) { msg.textContent = "Marque pelo menos um tipo de serviço."; return; }

      const lt = API ? { ...lerLevaTraz(form), ...lerPaginaLoja(form) } : {};
      if (lt.erro) { msg.textContent = lt.erro; return; }
      if (API) {try {return await executarApi("shopCriar",{},dtoShop({nome,cnpj:cnpj.value,telefone,endereco,tipos,...lt}),{msg,sucesso:"Pet shop cadastrado! Agora você pode usar o modo pet shop.",destino:"meus-petshops.html"});}catch(e){feedbackApi(msg,e.message);return;}}
      const casas = ler("petnet_petshops");
      const duplicado = casas.some((c) => cnpjLimpo(c.cnpj) === cnpjNumero);
      if (duplicado) { msg.textContent = "Já existe um pet shop cadastrado com este CNPJ."; return; }

      casas.push({ id: "u" + novoId(), dono: DONO, nome, cnpj: cnpj.value, telefone, tipos, endereco });
      salvar("petnet_petshops", casas);
      form.reset();
      msg.className = "msg ok";
      msg.innerHTML = 'Pet shop cadastrado! Agora você pode gerenciá-lo em <a href="meus-petshops.html"><u>Meus petshops</u></a>.';
    };
  }

// ---------- Meus petshops (abrir, editar e excluir com senha) ----------
  if (pagina === "meuspetshops") {
    const lista = document.getElementById("lista-petshops");
    const aviso = document.getElementById("mensagem-petshops");

    function temAtendimentoEmAberto(petshopId) {
      return ler("petnet_pedidos").some((p) => {
        // Uma proposta inválida da própria conta não deve bloquear a exclusão do pet shop.
        if (pedidoCancelado(p) || donoCanonico(p.dono) === donoCanonico(DONO)) return false;
        const solicitacoes = Array.isArray(p.solicitacoes) ? p.solicitacoes : [];
        const pendente = solicitacoes.some((s) => s.petshop === petshopId && s.status === "aguardando_cliente");
        if (pendente) return true;

        const confirmada = solicitacoes.filter((s) => s.petshop === petshopId && s.status === "confirmada");
        const servicosPendentes = confirmada.some((s) => {
          const registros = aceitesDaSolicitacao(p, s.id);
          return registros.some((a) => !a.concluido);
        });
        if (servicosPendentes) return true;

        // Protege atendimentos antigos, anteriores ao sistema de propostas,
        // inclusive se o mesmo pedido também tiver propostas mais recentes.
        return (Array.isArray(p.aceites) ? p.aceites : []).some((a) =>
            a.petshop === petshopId && !a.solicitacaoId && a.confirmado !== false && !a.concluido
        );
      });
    }

    function tiposMarcados(tipos) {
      const selecionados = new Set(Array.isArray(tipos) ? tipos : []);
      return Object.entries(TIPOS).map(([chave, nome]) =>
          `<label class="pill"><input type="checkbox" name="tipos" value="${esc(chave)}"${selecionados.has(chave) ? " checked" : ""}><span>${esc(nome)}</span></label>`
      ).join("");
    }

    function desenhar() {
      const casas = doDono("petnet_petshops");
      lista.innerHTML = casas.map(({ x: c }) => {
        const k = `ps${esc(c.id)}`;
        const e = c.endereco || {};
        const enderecoTexto = e.logradouro ? [`${e.logradouro}${e.numero ? ", " + e.numero : ""}`, e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade].filter(Boolean).join(" · ") : "Endereço pendente de cadastro";
        const campo = (nome, rotulo, valor, extra = "") => `<div><label for="${k}-${nome}">${rotulo}</label><input type="text" id="${k}-${nome}" name="${nome}" value="${esc(valor || "")}" ${extra}></div>`;
        return `
      <article class="card petshop-gerenciar" data-petshop="${esc(c.id)}">
        <div class="petshop-resumo">
          <span class="loja-avatar-p cor-${Math.abs([...String(c.id)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % 4}" aria-hidden="true">${esc(iniciais(c.nome).slice(0, 1))}</span>
          <div>
            <h2>${esc(c.nome)}</h2>
            <div class="loja-servicos" aria-label="Serviços oferecidos">${(c.tipos || []).map((t) => `<span class="tag-servico">${esc(TIPOS[t] || t)}</span>`).join("") || '<span class="dica">Nenhum serviço marcado</span>'}</div>
            <ul class="info-linhas">
              <li class="info-linha">${icone("documento")}<span>CNPJ ${esc(c.cnpj)}</span></li>
              ${API ? `<li class="info-linha">${icone("carro")}<span>${c.levaTraz ? `Leva e traz: ${Number(c.taxaLeva) ? esc(reais(c.taxaLeva)) : "grátis"}` : "Sem leva e traz"}</span></li>` : ""}
              <li class="info-linha">${icone("telefone")}<span>${esc(c.telefone)}</span></li>
              <li class="info-linha">${icone("local")}<span>${esc(enderecoTexto)}</span></li>
            </ul>
          </div>
        </div>

        <details class="petshop-detalhes">
          <summary>${icone("editar")}Editar informações</summary>
          <form class="form-editar-petshop" data-id="${esc(c.id)}">
            <div class="petshop-grade">
              ${campo("nome", "Nome do pet shop", c.nome, "required")}
              ${campo("cnpj", "CNPJ", c.cnpj, 'inputmode="text" autocapitalize="characters" maxlength="18" required')}
              ${campo("telefone", "Telefone / WhatsApp", c.telefone, 'inputmode="tel" required')}
            </div>
            <h3 class="titulo-secao-petshop">Endereço do estabelecimento</h3>
            <div class="petshop-grade endereco-form-grade">
              ${campo("cep", "CEP", e.cep, 'inputmode="numeric" maxlength="9" placeholder="00000-000" required')}
              ${campo("cidade", "Cidade", e.cidade, "required")}
              <div><label for="${k}-uf">Estado (UF)</label><select id="${k}-uf" name="uf" required>${opcoesUF(e.uf)}</select></div>
              ${campo("bairro", "Bairro", e.bairro, "required")}
              ${campo("logradouro", "Rua / Avenida", e.logradouro, "required")}
              ${campo("numero", "Número", e.numero, "required")}
              ${campo("complemento", "Complemento (opcional)", e.complemento)}
            </div>
            <fieldset><legend class="titulo-secao-petshop">Serviços oferecidos</legend>
            <div class="opcoes">${tiposMarcados(c.tipos)}</div></fieldset>
            ${API ? campoLevaTraz(k, c.levaTraz, c.taxaLeva) + campoPaginaLoja(k, c) : ""}
            <div class="senha-petshop">
              <label for="${k}-senha">Senha da sua conta, para confirmar</label>
              <input type="password" id="${k}-senha" name="senha" autocomplete="current-password" required>
            </div>
            <button class="btn btn-ouro" type="submit">Salvar alterações</button>
            <p class="msg" data-feedback role="status"></p>
          </form>
        </details>

        <details class="petshop-excluir">
          <summary>${icone("lixeira")}Excluir pet shop</summary>
          <p class="dica">A exclusão remove o estabelecimento da sua conta. O histórico de pedidos e avaliações antigos não será apagado.</p>
          <form class="form-excluir-petshop" data-id="${esc(c.id)}">
            <label for="${k}-senha-exc">Senha da sua conta, para confirmar</label>
            <input type="password" id="${k}-senha-exc" name="senha" autocomplete="current-password" required>
            <button class="btn btn-perigo" type="submit">${icone("lixeira")}Excluir definitivamente</button>
            <p class="msg" data-feedback role="status"></p>
          </form>
        </details>
      </article>`;
      }).join("") || `<div class="card estado-vazio"><span class="estado-vazio-ic" aria-hidden="true">${icone("loja")}</span><h2>Nenhum pet shop cadastrado</h2><p class="sub">Cadastre seu estabelecimento para receber pedidos e enviar propostas.</p><a class="btn btn-ouro" href="cadastrar-petshop.html">${icone("mais")}Cadastrar pet shop</a></div>`;
    }

    function ajustarEdicaoApi() {
      if(!API)return;
      lista.querySelectorAll(".form-editar-petshop").forEach(f=>{
        ["bairro","numero","complemento"].forEach(k=>ocultarCampo(f.elements[k]));
        f.elements.logradouro.maxLength=255; f.elements.logradouro.previousElementSibling.textContent="Endereço (até 255 caracteres)";

      });
      lista.querySelectorAll(".petshop-excluir .dica").forEach(p=>p.textContent="Se este pet shop já tiver propostas, talvez não seja possível excluí-lo.");
    }
    lista.addEventListener("input", (e) => {
      const campo = e.target.closest('input[name="cnpj"]');
      if (!campo) return;
      campo.value = formatarCnpj(campo.value);
    });
    lista.addEventListener("input", (e) => {
      const campo = e.target.closest('input[name="telefone"]');
      if (campo) campo.value = campo.value.replace(/\D/g, "").slice(0, 11)
          .replace(/^(\d{2})(\d)/, "($1) $2")
          .replace(/(\d{4,5})(\d{4})$/, "$1-$2");
      const cepCampo = e.target.closest('input[name="cep"]');
      if (cepCampo) cepCampo.value = cepCampo.value.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
      const ufCampo = e.target.closest('input[name="uf"]');
      if (ufCampo) ufCampo.value = ufCampo.value.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
    });

    lista.addEventListener("submit", async (e) => {
      const formEditar = e.target.closest(".form-editar-petshop");
      const formExcluir = e.target.closest(".form-excluir-petshop");
      if (!formEditar && !formExcluir) return;
      e.preventDefault();

      const id = (formEditar || formExcluir).dataset.id;
      const senha = (formEditar || formExcluir).elements.senha.value;
      const conta = contaAtual();
      const feedback = (formEditar || formExcluir).querySelector("[data-feedback]");
      feedback.className = "msg erro";

      if (!senha || (!API && (!conta.senha || senha !== conta.senha))) {
        feedback.textContent = "Senha incorreta. Nenhuma alteração foi feita.";
        (formEditar || formExcluir).elements.senha.value = "";
        return;
      }

      const casas = ler("petnet_petshops");
      const indice = casas.findIndex((c) => c.id === id && c.dono === DONO);
      if (indice < 0) {
        feedback.textContent = "Este pet shop não foi encontrado na sua conta. Atualize a página.";
        return;
      }

      if (formEditar) {
        const nome = formEditar.elements.nome.value.trim();
        const cnpj = formEditar.elements.cnpj.value.trim();
        const cnpjNumero = cnpjLimpo(cnpj);
        const telefone = formEditar.elements.telefone.value.trim();
        const tipos = [...formEditar.querySelectorAll('input[name="tipos"]:checked')].map((x) => x.value);
        const endereco = {
          cep: formEditar.elements.cep.value.trim(),
          logradouro: formEditar.elements.logradouro.value.trim(),
          numero: formEditar.elements.numero.value.trim(),
          complemento: formEditar.elements.complemento.value.trim(),
          bairro: formEditar.elements.bairro.value.trim(),
          cidade: formEditar.elements.cidade.value.trim(),
          uf: formEditar.elements.uf.value.trim().toUpperCase()
        };
        if (!nome) { feedback.textContent = "Digite o nome do pet shop."; return; }
        if (!cnpjValido(cnpjNumero)) { feedback.textContent = "CNPJ inválido. Confira os dígitos verificadores."; return; }
        if (!telefoneValido(telefone)) { feedback.textContent = "Digite um telefone com DDD."; return; }
        if (!(API ? enderecoApiValido(endereco,true) : enderecoCompleto(endereco))) { feedback.textContent = "Preencha o endereço completo do estabelecimento."; return; }
        if (!tipos.length) { feedback.textContent = "Marque pelo menos um tipo de serviço."; return; }
        const duplicado = casas.some((c, i) => i !== indice && cnpjLimpo(c.cnpj) === cnpjNumero);
        if (duplicado) { feedback.textContent = "Já existe outro pet shop cadastrado com este CNPJ."; return; }

        const anterior = casas[indice];
        const alterouEndereco = ["cep","logradouro","numero","complemento","bairro","cidade","uf"].some(k => normalizar(anterior.endereco?.[k]) !== normalizar(endereco[k]));
        const removeuServico = (anterior.tipos || []).some(t => !tipos.includes(t));
        if (temAtendimentoEmAberto(id) && (alterouEndereco || removeuServico || cnpjLimpo(anterior.cnpj) !== cnpjNumero)) {
          feedback.textContent = "Resolva as propostas e os serviços pendentes antes de alterar o endereço, CNPJ ou remover serviços oferecidos."; return;
        }
        const lt = API ? { ...lerLevaTraz(formEditar), ...lerPaginaLoja(formEditar) } : {};
        if (lt.erro) { feedbackApi(feedback, lt.erro); return; }
        if (API) {try {const dto=dtoShop({nome,cnpj,telefone,endereco,tipos,...lt},anterior);return await executarApi("shopEditar",{id},dto,{msg:feedback,senhaConfirmacao:senha,sucesso:"Pet shop atualizado."});}catch(e){feedbackApi(feedback,e.message);return;}}
        casas[indice] = { ...casas[indice], nome, cnpj, telefone, tipos, endereco };
        salvar("petnet_petshops", casas);
        aviso.className = "msg ok";
        aviso.textContent = `As informações de ${nome} foram atualizadas.`;
        desenhar();
        return;
      }

      if (temAtendimentoEmAberto(id)) {
        feedback.textContent = "Não é possível excluir ainda: existe proposta aguardando o cliente ou serviço confirmado que não foi concluído. Resolva os atendimentos primeiro.";
        (formExcluir || formEditar).elements.senha.value = "";
        return;
      }
      if (!(await perguntar("Excluir este pet shop?", { texto: API ? "Essa ação não pode ser desfeita." : "O histórico de pedidos e avaliações será preservado, mas o estabelecimento deixará de aparecer na sua conta.", confirmar: "Excluir", perigo: true }))) return;

      if(API) {try {return await executarApi("shopRemover",{id},undefined,{msg:feedback,senhaConfirmacao:senha,sucesso:"Pet shop excluído."});}catch(e){feedbackApi(feedback,e.message);return;}}
      casas.splice(indice, 1);
      salvar("petnet_petshops", casas);
      aviso.className = "msg ok";
      aviso.textContent = "Pet shop excluído da sua conta. O histórico foi preservado.";
      desenhar();
    });

    desenhar();
    ajustarEdicaoApi();
  }

// ---------- Mensagens (chat por pedido entre tutor e pet shop) ----------
  if (pagina === "mensagens") {
    const layout = document.getElementById("chat-layout");
    const listaEl = document.getElementById("chat-conversas");
    const painel = document.getElementById("chat-painel");
    const rotulosStatus = { ABERTO: "Aberto", EM_ANDAMENTO: "Em andamento", CONCLUIDO: "Concluído", CANCELADO: "Cancelado" };
    const coresStatus = { ABERTO: "laranja", EM_ANDAMENTO: "verde", CONCLUIDO: "violeta", CANCELADO: "vermelho" };
    const corAvatar = (txt) => "cor-" + (Math.abs([...String(txt)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 4);
    const hora = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const diaChave = (iso) => new Date(iso).toLocaleDateString("pt-BR");
    function diaTexto(iso) {
      const d = new Date(iso), hoje = new Date(), ontem = new Date(); ontem.setDate(hoje.getDate() - 1);
      if (d.toDateString() === hoje.toDateString()) return "Hoje";
      if (d.toDateString() === ontem.toDateString()) return "Ontem";
      return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: d.getFullYear() === hoje.getFullYear() ? undefined : "numeric" });
    }
    function quandoCurto(iso) {
      const d = new Date(iso);
      return d.toDateString() === new Date().toDateString() ? hora(iso) : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    }

    const params = new URLSearchParams(location.search);
    let atual = params.get("pedido") && params.get("loja") ? { pedido: params.get("pedido"), loja: params.get("loja") } : null;
    let conversa = null, ultimoId = 0, ultimoDia = "", enviando = false, timerConversa = null;

    // ----- Lista de conversas -----
    let conversas = [];
    async function carregarLista() {
      if (document.hidden) return;
      try { conversas = listaJava(await chamar("chatConversas")); } catch (_) { if (!conversas.length) listaEl.innerHTML = '<li class="chat-vazio">Não foi possível carregar as conversas.</li>'; return; }
      desenharLista();
      mostrarNaoLidas(conversas.reduce((s, c) => s + Number(c.naoLidas || 0), 0));
    }
    function desenharLista() {
      listaEl.removeAttribute("aria-busy");
      const ativa = (c) => atual && String(c.pedido) === String(atual.pedido) && String(c.shopId) === String(atual.loja);
      listaEl.innerHTML = conversas.map(c => `<li><a class="chat-item${ativa(c) ? " ativa" : ""}${c.naoLidas ? " nao-lida" : ""}" href="mensagens.html?pedido=${encodeURIComponent(c.pedido)}&loja=${encodeURIComponent(c.shopId)}" data-pedido="${esc(c.pedido)}" data-loja="${esc(c.shopId)}"${ativa(c) ? ' aria-current="true"' : ""}>
        <span class="loja-avatar-p ${corAvatar(c.outro)}" aria-hidden="true">${esc(iniciais(c.outro).slice(0, 1))}</span>
        <span class="chat-item-texto"><span class="chat-item-linha"><strong>${esc(c.outro)}</strong><time datetime="${esc(c.data)}">${esc(quandoCurto(c.data))}</time></span>
        <small>Pedido #PN-${esc(c.pedido)}${c.papel === "loja" ? " · " + esc(c.loja) : ""}</small>
        <span class="chat-item-linha"><span class="chat-previa">${c.minha ? "Você: " : ""}${esc(c.ultima)}</span>${c.naoLidas ? `<span class="contador-chat" aria-label="${c.naoLidas === 1 ? "1 não lida" : c.naoLidas + " não lidas"}">${c.naoLidas > 9 ? "9+" : c.naoLidas}</span>` : ""}</span></span>
      </a></li>`).join("") || `<li class="chat-vazio">${icone("conversa")}<p>Nenhuma conversa ainda.</p><small>Ela começa quando um pet shop envia proposta para seu pedido, ou quando você chama uma loja pelo catálogo.</small></li>`;
    }

    // ----- Conversa aberta -----
    function painelVazio() {
      layout.classList.remove("com-conversa");
      painel.innerHTML = `<div class="chat-sem-conversa"><span class="estado-vazio-ic" aria-hidden="true">${icone("conversa")}</span><h2>Escolha uma conversa</h2><p class="sub">As mensagens ficam guardadas junto do pedido. O WhatsApp de cada lado só aparece depois que a proposta é aceita.</p></div>`;
    }
    function linkPedido(c) {
      const q = "?pedido=" + encodeURIComponent(c.pedido);
      if (c.papel === "tutor") return "meus-pedidos.html" + q;
      return (c.status === "ABERTO" ? "pedidos-recebidos.html" : "meus-servicos.html") + q;
    }
    function avisoEncerrada(c) {
      if (c.status === "CANCELADO") return "O pedido foi cancelado. A conversa fica disponível só para leitura.";
      if (c.status === "CONCLUIDO") return "O atendimento foi concluído. A conversa fica disponível só para leitura.";
      return c.papel === "tutor" ? "Você aceitou a proposta de outro pet shop. A conversa fica disponível só para leitura." : "O cliente escolheu outro pet shop. A conversa fica disponível só para leitura.";
    }
    function desenharConversa(c) {
      layout.classList.add("com-conversa");
      const zap = c.telefone ? `<a class="btn btn-borda btn-pequeno" href="https://wa.me/55${encodeURIComponent(c.telefone)}" target="_blank" rel="noopener noreferrer">${icone("telefone")}WhatsApp</a>` : "";
      painel.innerHTML = `<header class="chat-topo">
          <a class="chat-voltar" href="mensagens.html" aria-label="Voltar para as conversas">${icone("voltar")}</a>
          <span class="loja-avatar-p ${corAvatar(c.outro)}" aria-hidden="true">${esc(iniciais(c.outro).slice(0, 1))}</span>
          <div class="chat-topo-texto"><h2>${esc(c.outro)}</h2><p><a href="${linkPedido(c)}">Pedido #PN-${esc(c.pedido)}</a>${c.servicos ? " · " + esc(c.servicos) : ""}${c.papel === "loja" ? " · como " + esc(c.loja) : ""}</p></div>
          <span class="chat-topo-lado"><span class="selo ${coresStatus[c.status] || "laranja"}">${esc(rotulosStatus[c.status] || c.status)}</span>${zap}</span>
        </header>
        <ol class="chat-mensagens" id="chat-mensagens" aria-label="Mensagens" aria-live="polite" tabindex="0"></ol>
        ${c.podeEscrever ? `<form class="chat-form" id="chat-form">
          <label class="sr-only" for="chat-texto">Mensagem para ${esc(c.outro)}</label>
          <button class="chat-anexo" type="button" id="chat-anexo" aria-label="Enviar foto" title="Enviar foto">${icone("imagem")}</button><input type="file" id="chat-arquivo" accept="image/jpeg,image/png,image/webp" hidden>
          <textarea id="chat-texto" rows="1" maxlength="1000" placeholder="Escreva uma mensagem" autocomplete="off" required></textarea>
          <button class="btn btn-ouro chat-enviar" type="submit" aria-label="Enviar mensagem">${icone("enviar")}</button>
        </form><p class="msg chat-erro" id="chat-erro" role="alert"></p>` : `<p class="chat-encerrada">${icone("cadeado")}${esc(avisoEncerrada(c))}</p>`}`;
      ultimoId = 0; ultimoDia = "";
      const form = document.getElementById("chat-form");
      if (form) {
        const campo = document.getElementById("chat-texto");
        const ajustar = () => { campo.style.height = "auto"; campo.style.height = Math.min(campo.scrollHeight, 160) + "px"; };
        campo.addEventListener("input", ajustar);
        // Enter envia; Shift+Enter quebra a linha.
        campo.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
        // Foto: reduz no navegador (lado maior 1280 px) e envia; o texto digitado vai junto como legenda.
        const anexo = document.getElementById("chat-anexo"), arquivo = document.getElementById("chat-arquivo");
        anexo.addEventListener("click", () => arquivo.click());
        arquivo.addEventListener("change", async () => {
          const f = arquivo.files[0]; arquivo.value = "";
          if (!f || enviando) return;
          const erro = document.getElementById("chat-erro"); erro.textContent = ""; erro.className = "msg chat-erro";
          enviando = true; anexo.disabled = true; anexo.classList.add("enviando"); form.querySelector('button[type="submit"]').disabled = true;
          try {
            const blob = await reduzirImagem(f, 1280, false);
            const m = await postarImagem(`chat/pedidos/${encodeURIComponent(c.pedido)}/lojas/${encodeURIComponent(c.shopId)}/imagens`, blob, { texto: campo.value.trim() });
            campo.value = ""; ajustar();
            acrescentar([m]);
            carregarLista();
          } catch (er) { feedbackApi(erro, er.detalhe || er.message || "Não foi possível enviar a foto. Tente de novo."); }
          finally { enviando = false; anexo.disabled = false; anexo.classList.remove("enviando"); form.querySelector('button[type="submit"]').disabled = false; }
        });
        form.addEventListener("submit", async e => {
          e.preventDefault();
          const texto = campo.value.trim();
          if (!texto || enviando) return;
          enviando = true; form.querySelector('button[type="submit"]').disabled = true;
          const erro = document.getElementById("chat-erro"); erro.textContent = ""; erro.className = "msg chat-erro";
          try {
            const m = await chamar("chatEnviar", { pedido: c.pedido, loja: c.shopId }, { texto });
            campo.value = ""; ajustar();
            acrescentar([m]);
            carregarLista();
          } catch (er) { feedbackApi(erro, er.detalhe || (er instanceof ErroApi && !er.status ? er.message : "Não foi possível enviar. Tente de novo.")); }
          finally { enviando = false; form.querySelector('button[type="submit"]').disabled = false; campo.focus(); }
        });
        if (matchMedia("(min-width: 900px)").matches) campo.focus();
      }
    }
    function acrescentar(mensagens) {
      const ol = document.getElementById("chat-mensagens");
      if (!ol) return;
      const noFim = ol.scrollHeight - ol.scrollTop - ol.clientHeight < 80;
      const novas = mensagens.filter(m => m.id > ultimoId);
      if (!novas.length && ol.children.length) return;
      let html = "";
      for (const m of novas) {
        const dia = diaChave(m.data);
        if (dia !== ultimoDia) { html += `<li class="chat-dia"><span>${esc(diaTexto(m.data))}</span></li>`; ultimoDia = dia; }
        html += `<li class="chat-bolha${m.minha ? " minha" : ""}${m.imagem ? " com-imagem" : ""}" data-id="${esc(m.id)}">${m.imagem ? `<button type="button" class="chat-img" data-img-rota="chat/imagens/${esc(m.id)}" data-img-alt="${esc(m.minha ? "Foto que você enviou" : "Foto enviada por " + conversa.outro)}" aria-label="Ver foto ampliada"></button>` : ""}${m.texto ? `<p>${esc(m.texto)}</p>` : ""}<span class="chat-meta"><time datetime="${esc(m.data)}">${esc(hora(m.data))}</time>${m.minha ? `<span class="chat-visto" hidden>${icone("check")}Visto</span>` : ""}</span></li>`;
        ultimoId = Math.max(ultimoId, m.id);
      }
      if (!ol.children.length && !novas.length) html = `<li class="chat-inicio">${conversa.podeEscrever ? `Comece a conversa com ${esc(conversa.outro)}. Combine horários, valores e detalhes do atendimento por aqui.` : "Nenhuma mensagem nesta conversa."}</li>`;
      else ol.querySelector(".chat-inicio")?.remove();
      ol.insertAdjacentHTML("beforeend", html);
      carregarImagens(ol);
      if (noFim || novas.some(m => m.minha)) ol.scrollTop = ol.scrollHeight;
    }
    // "Visto" só na última mensagem minha que o outro lado já leu.
    function marcarVisto(lidaAte) {
      const ol = document.getElementById("chat-mensagens"); if (!ol) return;
      ol.querySelectorAll(".chat-visto").forEach(v => v.hidden = true);
      const minhas = [...ol.querySelectorAll(".chat-bolha.minha")].filter(li => Number(li.dataset.id) <= lidaAte);
      const ultima = minhas[minhas.length - 1]; if (ultima) ultima.querySelector(".chat-visto").hidden = false;
    }
    async function abrirConversa(primeira) {
      if (!atual) return painelVazio();
      if (!primeira && document.hidden) return;
      try {
        const alvo = atual;
        const c = await chamar("chatAbrir", { pedido: alvo.pedido, loja: alvo.loja, query: { depois: primeira ? null : ultimoId } });
        if (alvo !== atual) return; // trocou de conversa enquanto esperava
        const mudou = conversa && (conversa.podeEscrever !== c.podeEscrever || conversa.status !== c.status || conversa.telefone !== c.telefone);
        if (!primeira && mudou) return abrirConversa(true);
        if (primeira) { conversa = c; desenharConversa(c); }
        conversa = c;
        acrescentar(c.mensagens || []);
        marcarVisto(c.lidaAte || 0);
        if ((c.mensagens || []).some(m => !m.minha)) carregarLista();
      } catch (e) {
        if (primeira) {
          layout.classList.add("com-conversa");
          painel.innerHTML = `<div class="chat-sem-conversa"><span class="estado-vazio-ic" aria-hidden="true">${icone("conversa")}</span><h2>Conversa indisponível</h2><p class="sub">${esc(e.detalhe || "Não foi possível abrir esta conversa. Tente novamente.")}</p><a class="btn btn-borda" href="mensagens.html">${icone("voltar")}Ver conversas</a></div>`;
        }
      }
    }
    function selecionar(pedido, loja, empilhar = true) {
      atual = pedido ? { pedido: String(pedido), loja: String(loja) } : null;
      conversa = null;
      if (empilhar) history.pushState(null, "", atual ? `mensagens.html?pedido=${encodeURIComponent(pedido)}&loja=${encodeURIComponent(loja)}` : "mensagens.html");
      desenharLista();
      abrirConversa(true);
    }
    // Navegação sem recarregar a página (a lista continua no lugar).
    listaEl.addEventListener("click", e => {
      const a = e.target.closest("a.chat-item"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); selecionar(a.dataset.pedido, a.dataset.loja);
    });
    painel.addEventListener("click", e => {
      const a = e.target.closest("a.chat-voltar, .chat-sem-conversa a[href='mensagens.html']"); if (!a) return;
      e.preventDefault(); selecionar(null, null);
    });
    window.addEventListener("popstate", () => { const p = new URLSearchParams(location.search); selecionar(p.get("pedido"), p.get("loja"), false); });

    await carregarLista();
    await abrirConversa(true);
    setInterval(() => abrirConversa(false), 4000);
    setInterval(carregarLista, 15000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { abrirConversa(false); carregarLista(); } });
  }

// ---------- Home: saudação e números da conta ----------
  if (pagina === "home") {
    const primeiroNome = String(contaAtual().nome || usuario.nome || "").trim().split(" ")[0];
    const saudacao = document.getElementById("saudacao");
    if (saudacao) saudacao.textContent = primeiroNome ? `Olá, ${primeiroNome}!` : "Olá!";
    // Modo pet shop: o início mostra a rotina da loja (pedidos, serviços, lojas). Sem loja ainda: convite para cadastrar.
    if (MODO === "loja") {
      const lojasConta = estadoApi?.petshops || [];
      const hero = document.querySelector(".home-hero-texto");
      const seta = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
      hero.querySelector(".sub").textContent = lojasConta.length ? "Veja os pedidos da sua região e envie propostas." : "Cadastre sua loja para receber pedidos da região.";
      hero.querySelector(".acao-principal").outerHTML = lojasConta.length
        ? `<a class="acao-principal" href="pedidos-recebidos.html"><span class="acao-ic">${icone("caixa")}</span><span><strong>Ver pedidos recebidos</strong><small>Pedidos abertos que suas lojas podem atender</small></span>${seta}</a>`
        : `<a class="acao-principal" href="cadastrar-petshop.html"><span class="acao-ic">${icone("loja")}</span><span><strong>Cadastrar meu pet shop</strong><small>Serviços, endereço, horários e leva e traz</small></span>${seta}</a>`;
      const atalho = (href, ic, titulo, texto, extra = "") => `<a class="atalho" href="${href}"><span class="atalho-ic">${icone(ic)}</span><strong>${titulo}</strong><small>${texto}</small>${extra}</a>`;
      const novosLoja = calcularNovos();
      document.querySelector(".atalhos").innerHTML = lojasConta.length ? [
        atalho("pedidos-recebidos.html", "caixa", `Pedidos recebidos${novosLoja ? ` <span class="num-badge">${novosLoja > 9 ? "9+" : novosLoja}</span>` : ""}`, "Envie propostas para os pedidos da região"),
        atalho("meus-servicos.html", "servicos", "Meus serviços", "Propostas enviadas e atendimentos a concluir"),
        atalho("meus-petshops.html", "loja", lojasConta.length === 1 ? "Meu pet shop" : "Meus pet shops", "Serviços, horários e página da loja"),
        atalho(`loja.html?id=${encodeURIComponent(lojasConta[0].id)}`, "catalogo", "Página da loja", "Como os clientes veem você no catálogo")
      ].join("") : "";
      document.querySelector(".como-funciona").innerHTML = `<h2 id="titulo-como">Como funciona para o pet shop</h2><p class="sub">Da proposta à avaliação, tudo em um só lugar.</p>
        <ol class="passos"><li><h3>Cadastre a loja</h3><p>Serviços, endereço, horários e leva e traz.</p></li><li><h3>Receba pedidos</h3><p>Tutores da região pedem e também chamam você pelo catálogo.</p></li><li><h3>Envie propostas</h3><p>Valor, data e hora. Combine os detalhes pelo chat.</p></li><li><h3>Atenda e seja avaliado</h3><p>Conclua o serviço, envie fotos e responda as avaliações.</p></li></ol>`;
    } else {
    const meusPedidos = ler("petnet_pedidos").filter((p) => p.dono === DONO && !pedidoCancelado(p));
    const paraConfirmar = API ? estadoApi.pedidos.filter(p=>p.status==="ABERTO" && p.ofertas.some(o=>o.pendente&&!o.aceita)).length : meusPedidos.filter((p) => !pedidoJaConfirmado(p) && (p.solicitacoes || []).some((s) => s.status === "aguardando_cliente" && !propostaDoProprioDono(p, s))).length;
    const mostrar = (id, n, texto) => {
      const el = document.getElementById(id);
      if (el && n > 0) { el.textContent = texto; el.hidden = false; }
    };
    mostrar("home-pets", doDono("petnet_pets").length, String(doDono("petnet_pets").length));
    mostrar("home-pedidos", paraConfirmar, paraConfirmar === 1 ? "1 proposta para confirmar" : paraConfirmar + " propostas para confirmar");
    if (paraConfirmar > 0) document.getElementById("home-pedidos-texto").hidden = true;
    const novos = calcularNovos();
    // Modo tutor: o atalho da loja vira Mensagens (a área do pet shop fica no outro modo).
    const atalhoLoja = document.querySelector('.atalho[href="pedidos-recebidos.html"]');
    if (atalhoLoja && API) atalhoLoja.outerHTML = `<a class="atalho" href="mensagens.html"><span class="atalho-ic">${icone("conversa")}</span><strong>Mensagens</strong><small>Converse com os pet shops sobre seus pedidos</small></a>`;
    }
  }

// ---------- Contato (página simples; nenhuma mensagem é enviada de verdade) ----------
  if (pagina === "contato") {
    const form = document.getElementById("form-contato");
    const msg = document.getElementById("mensagem");
    const area = document.getElementById("contato-sucesso");
    const nome = document.getElementById("ct-nome");
    const email = document.getElementById("ct-email");
    const conta = contaAtual();
    const preencher = () => { nome.value = conta.nome || usuario.nome || ""; email.value = conta.email || usuario.email || ""; };
    preencher();
    // textos da página já descrevem o registro da mensagem no servidor

    form.onsubmit = async (e) => {
      e.preventDefault();
      msg.className = "msg erro";
      const texto = document.getElementById("ct-mensagem").value.trim();
      if (!nome.value.trim()) { msg.textContent = "Informe seu nome."; return; }
      if (texto.length < 10) { msg.textContent = "Escreva uma mensagem com pelo menos 10 caracteres."; return; }
      const assunto = (form.querySelector('input[name="assunto"]:checked') || {}).value || "Outro";
      if (API) {return executarApi("contato",{},{assunto,mensagem:texto},{msg,sucesso:"Mensagem registrada. Obrigado por falar com a gente!",recarregar:false,depois:()=>{form.reset();preencher();}});}
      const mensagens = ler("petnet_mensagens");
      mensagens.push({ id: novoId(), dono: DONO, nome: nome.value.trim(), email: email.value.trim(), assunto, mensagem: texto, enviada: new Date().toISOString() });
      salvar("petnet_mensagens", mensagens);
      form.hidden = true;
      area.innerHTML = `<div class="card"><h2 style="margin-top:0">Mensagem registrada neste navegador</h2>
      <p class="sub">Obrigado, ${esc(nome.value.trim().split(" ")[0])}! Esta é uma demonstração: a mensagem ainda não foi enviada a uma equipe de atendimento.</p>
      <button class="btn btn-borda" type="button" id="ct-outra">Registrar outra mensagem</button></div>`;
      document.getElementById("ct-outra").onclick = () => { area.innerHTML = ""; form.reset(); preencher(); msg.textContent = ""; form.hidden = false; };
    };
  }

// ---------- Catálogo de pet shops ----------
// Filtros no servidor (nome parcial, cidade/UF, serviços com lógica E).
// Contato: o tutor escolhe um pedido aberto compatível, o contato é registrado e a conversa com a loja abre.
  if (pagina === "catalogo" || pagina === "loja") {
    const aviso = document.getElementById("aviso");
    const lista = document.getElementById("lista");
    const contador = document.getElementById("contador");
    const formFiltros = document.getElementById("form-filtros");
    const campoNome = document.getElementById("f-nome");
    const campoCidade = document.getElementById("f-cidade");
    const caixaServicos = document.getElementById("f-servicos");
    if (!API) { if (formFiltros) formFiltros.hidden = true; feedbackApi(aviso, "O catálogo de pet shops funciona apenas conectado ao servidor (modo API)."); return; }

    const dlg = document.getElementById("dlg-contato");
    const dlgTitulo = document.getElementById("dlg-titulo");
    const dlgCorpo = document.getElementById("dlg-corpo");
    const dlgMsg = document.getElementById("dlg-msg");
    const dlgAcoes = document.getElementById("dlg-acoes");
    let lojas = [];
    let consulta = 0;

    if (pagina === "catalogo") {
    caixaServicos.innerHTML = estadoApi.servicos.map(s => `<label class="pill"><input type="checkbox" value="${esc(s.id)}"><span>${esc(s.nome)}</span></label>`).join("") || '<p class="dica">Nenhum serviço cadastrado.</p>';
    try {
      const cidades = listaJava(await chamar("catalogoCidades"));
      campoCidade.insertAdjacentHTML("beforeend", cidades.map(c => `<option value="${esc(c.cidade)}|${esc(c.uf || "")}">${esc(c.cidade)}${c.uf ? "/" + esc(c.uf) : ""}</option>`).join(""));
    } catch (e) { feedbackApi(aviso, e.message); }
    }

    const corAvatar = (id) => "cor-" + (Math.abs([...String(id)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 4);
    const telefoneTexto = t => { const d = digitos(t); return d.length >= 10 ? `(${d.slice(0,2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d; };
    const cepTexto = c => { const d = digitos(c); return d.length === 8 ? `${d.slice(0,5)}-${d.slice(5)}` : d; };
    const pedidosAbertos = () => (estadoApi.pedidos || []).filter(p => p.status === "ABERTO");
    const faltandoNoPedido = (p, loja) => {
      const oferecidos = new Set(loja.servicos.map(s => String(s.id)));
      const faltam = [...new Set((p.itens || []).filter(i => !oferecidos.has(String(i.servicoid))).map(i => i.servico))];
      if (p.levatraz && !loja.levaTraz) faltam.push("leva e traz");
      return faltam;
    };
    const jaChamou = (p, loja) => (p.contatos || []).some(c => String(c.shopid) === String(loja.id));

    function cartao(l) {
      const nota = l.avaliacoes > 0
        ? `<button type="button" class="ver-avaliacoes" data-avaliacoes="${esc(l.id)}" data-loja="${esc(l.nome)}">${icone("estrela", "ic-preenchido")}<strong>${l.avaliacao.toFixed(1).replace(".", ",")}</strong><span>(${l.avaliacoes} ${l.avaliacoes === 1 ? "avaliação" : "avaliações"})</span></button>`
        : `${icone("estrela")}<span>Sem avaliações</span>`;
      const concluidos = `${l.concluidos} ${l.concluidos === 1 ? "pedido concluído" : "pedidos concluídos"}`;
      const endereco = [l.endereco, l.cidade && l.uf ? `${l.cidade}/${l.uf}` : l.cidade, l.cep ? "CEP " + cepTexto(l.cep) : ""].filter(Boolean).join(" · ");
      return `<article class="card loja">
        <span class="loja-avatar ${corAvatar(l.id)}" aria-hidden="true">${esc(iniciais(l.nome).slice(0, 1))}</span>
        <div class="loja-cabecalho"><h3><a class="loja-link" href="loja.html?id=${encodeURIComponent(l.id)}">${esc(l.nome)}</a></h3>${l.proprio ? '<span class="selo verde">Seu pet shop</span>' : ""}</div>
        <p class="loja-reputacao"><span class="sr-only">Avaliação: </span>${nota}<span class="ponto" aria-hidden="true"></span><span>${esc(concluidos)}</span></p>
        <div class="loja-corpo">
          <div class="loja-servicos" aria-label="Serviços oferecidos">${l.servicos.map(s => `<span class="tag-servico">${esc(s.nome)}</span>`).join("") || '<span class="dica">Nenhum serviço ativo</span>'}</div>
          <p class="loja-linha">${icone("local")}<span><span class="sr-only">Endereço: </span>${esc(endereco || "Endereço não informado")}</span></p>
          <p class="loja-linha">${icone("telefone")}<span><span class="sr-only">Telefone: </span>${esc(telefoneTexto(l.telefone) || "Telefone não informado")}</span></p>
          ${l.levaTraz ? `<p class="loja-linha loja-leva">${icone("carro")}<span>Leva e traz · ${Number(l.taxaLeva) ? esc(reais(l.taxaLeva)) : "grátis"}</span></p>` : ""}
        </div>
        ${l.proprio ? "" : `<button type="button" class="btn btn-ouro loja-acao" data-contatar="${esc(l.id)}">${icone("conversa")}Chamar no chat</button>`}
      </article>`;
    }

    function parametros() {
      const q = new URLSearchParams();
      const nome = campoNome.value.trim(); if (nome) q.set("nome", nome);
      if (campoCidade.value) { const [cidade, uf] = campoCidade.value.split("|"); q.set("cidade", cidade); if (uf) q.set("uf", uf); }
      const servicos = [...caixaServicos.querySelectorAll("input:checked")].map(c => c.value);
      if (servicos.length) q.set("servicos", servicos.join(","));
      return q;
    }

    async function buscar() {
      const minha = ++consulta;
      lista.setAttribute("aria-busy", "true");
      try {
        const q = parametros().toString();
        const resposta = listaJava(await requisitar("GET", "catalogo/pet_shops" + (q ? "?" + q : ""), {}, undefined, "catalogo"));
        if (minha !== consulta) return;
        lojas = resposta;
        contador.textContent = lojas.length === 1 ? "1 pet shop encontrado" : `${lojas.length} pet shops encontrados`;
        lista.innerHTML = lojas.length ? `<div class="lista-lojas">${lojas.map(cartao).join("")}</div>`
          : `<div class="card loja-vazia">${icone("busca")}<h3>Nenhum pet shop encontrado</h3><p class="dica">Nenhuma loja atende a todos esses filtros. Tente remover algum.</p><button type="reset" form="form-filtros" class="btn btn-borda btn-pequeno">Limpar filtros</button></div>`;
        aviso.textContent = ""; aviso.className = "msg";
      } catch (e) {
        if (minha === consulta) feedbackApi(aviso, e.message);
      } finally { if (minha === consulta) lista.removeAttribute("aria-busy"); }
    }

    if (pagina === "catalogo") {
    let espera = null;
    campoNome.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(buscar, 300); });
    campoCidade.addEventListener("change", buscar);
    caixaServicos.addEventListener("change", buscar);
    formFiltros.addEventListener("reset", () => setTimeout(buscar));
    formFiltros.addEventListener("submit", e => { e.preventDefault(); clearTimeout(espera); buscar(); });
    }

    function abrirContato(loja) {
      dlgTitulo.textContent = `Chamar ${loja.nome}`;
      dlgMsg.textContent = ""; dlgMsg.className = "msg";
      const abertos = pedidosAbertos();
      if (!abertos.length) {
        dlgCorpo.innerHTML = `<p>Você não tem pedidos abertos. Crie um pedido e ele chega para <strong>${esc(loja.nome)}</strong>, com uma conversa aberta entre vocês.</p><p class="dica">Esta loja atende: ${esc(loja.servicos.map(s => s.nome).join(", ") || "nenhum serviço ativo")}.</p>`;
        dlgAcoes.innerHTML = `<a class="btn btn-ouro" href="pedido.html?shop=${encodeURIComponent(loja.id)}">Criar pedido para esta loja</a><button type="button" class="btn btn-borda" data-fechar>Cancelar</button>`;
      } else {
        const opcoes = abertos.map(p => {
          const faltando = faltandoNoPedido(p, loja);
          const itens = (p.itens || []).map(i => `${esc(i.pet)}: ${esc(i.servico)}`).join(" · ") || "Sem itens";
          const quando = dataHoraTexto(p.agendamento);
          const extra = faltando.length ? `<small class="aviso-incompativel">Não atende: ${esc(faltando.join(", "))}</small>`
            : jaChamou(p, loja) ? '<small class="aviso-chamado">Você já chamou esta loja com este pedido. Pode chamar de novo.</small>' : "";
          return `<label class="opcao-pedido${faltando.length ? " desativada" : ""}"><input type="radio" name="pedido" value="${esc(p.id)}"${faltando.length ? " disabled" : ""}><span><span class="opcao-titulo"><strong>Pedido #PN-${esc(p.id)}</strong>${quando ? ` · ${esc(quando)}` : ""}</span><small>${itens}</small>${extra}</span></label>`;
        }).join("");
        const compativeis = abertos.filter(p => !faltandoNoPedido(p, loja).length);
        dlgCorpo.innerHTML = `<p>Escolha o pedido que será enviado para a loja. Ela verá o selo "O cliente chamou você" e poderá responder pelo chat ou enviar a proposta.</p><fieldset class="lista-opcoes-pedido"><legend class="sr-only">Pedidos abertos</legend>${opcoes}</fieldset>`
          + (compativeis.length ? "" : `<p class="dica">Nenhum pedido aberto é atendido por inteiro por esta loja. <a href="pedido.html?shop=${encodeURIComponent(loja.id)}"><u>Crie um pedido</u></a> com os serviços que ela oferece.</p>`);
        dlgAcoes.innerHTML = `<button type="button" class="btn btn-ouro" data-enviar="${esc(loja.id)}"${compativeis.length ? "" : " disabled"}>Chamar e abrir conversa</button><button type="button" class="btn btn-borda" data-fechar>Cancelar</button>`;
        const primeiro = dlgCorpo.querySelector('input[name="pedido"]:not([disabled])'); if (primeiro) primeiro.checked = true;
      }
      dlg.showModal();
    }

    // ---------- Página pública de uma loja (loja.html?id=X) ----------
    const hhmm = (s) => String(s || "").slice(0, 5);
    const minutos = (s) => { const [h, m] = hhmm(s).split(":").map(Number); return h * 60 + m; };
    // Aberto agora? Usa o relógio do aparelho do cliente.
    function situacao(horarios) {
      if (!horarios.length) return null;
      const agora = new Date(), hoje = agora.getDay(), m = agora.getHours() * 60 + agora.getMinutes();
      const h = horarios.find(x => x.dia === hoje);
      if (h && m >= minutos(h.abre) && m < minutos(h.fecha)) return { aberto: true, texto: `Aberto agora · fecha às ${hhmm(h.fecha)}` };
      for (let i = 0; i < 7; i++) {
        const d = (hoje + i) % 7, prox = horarios.find(x => x.dia === d);
        if (!prox || (i === 0 && m >= minutos(prox.abre))) continue;
        const quando = i === 0 ? "hoje" : i === 1 ? "amanhã" : DIAS_SEMANA[d].toLowerCase();
        return { aberto: false, texto: `Fechado agora · abre ${quando} às ${hhmm(prox.abre)}` };
      }
      return { aberto: false, texto: "Fechado agora" };
    }
    function paginaLoja(l) {
      const nota = l.avaliacoes > 0
        ? `<button type="button" class="ver-avaliacoes" data-avaliacoes="${esc(l.id)}" data-loja="${esc(l.nome)}">${icone("estrela", "ic-preenchido")}<strong>${l.avaliacao.toFixed(1).replace(".", ",")}</strong><span>(${l.avaliacoes} ${l.avaliacoes === 1 ? "avaliação" : "avaliações"})</span></button>`
        : `${icone("estrela")}<span>Sem avaliações</span>`;
      const endereco = [l.endereco, l.cidade && l.uf ? `${l.cidade}/${l.uf}` : l.cidade, l.cep ? "CEP " + cepTexto(l.cep) : ""].filter(Boolean).join(" · ");
      const horarios = (l.horarios || []).map(h => ({ ...h, dia: Number(h.dia) }));
      const sit = situacao(horarios);
      const hoje = new Date().getDay();
      const tabela = horarios.length ? `<ul class="horarios-lista">${[1, 2, 3, 4, 5, 6, 0].map(d => {
          const h = horarios.find(x => x.dia === d);
          return `<li${d === hoje ? ' class="hoje" aria-current="date"' : ""}><span>${DIAS_SEMANA[d]}${d === hoje ? " <small>(hoje)</small>" : ""}</span><span>${h ? `${hhmm(h.abre)} – ${hhmm(h.fecha)}` : "Fechado"}</span></li>`;
        }).join("")}</ul>` : '<p class="dica">A loja ainda não informou o horário de funcionamento.</p>';
      const insta = l.instagram ? `<p class="loja-linha">${icone("instagram")}<a href="https://www.instagram.com/${encodeURIComponent(l.instagram)}/" target="_blank" rel="noopener noreferrer">@${esc(l.instagram)}</a></p>` : "";
      return `<section class="card loja-hero" aria-labelledby="loja-nome">
          <span class="loja-avatar ${corAvatar(l.id)}" aria-hidden="true">${esc(iniciais(l.nome).slice(0, 1))}</span>
          <div class="loja-hero-texto">
            <h1 id="loja-nome">${esc(l.nome)}</h1>
            <p class="loja-reputacao"><span class="sr-only">Avaliação: </span>${nota}<span class="ponto" aria-hidden="true"></span><span>${l.concluidos} ${l.concluidos === 1 ? "pedido concluído" : "pedidos concluídos"}</span></p>
            ${sit ? `<p class="selo ${sit.aberto ? "verde" : "violeta"} loja-situacao">${esc(sit.texto)}</p>` : ""}
          </div>
          ${l.proprio ? '<span class="selo verde">Seu pet shop</span>' : `<button type="button" class="btn btn-ouro loja-acao" data-contatar="${esc(l.id)}">${icone("conversa")}Chamar no chat</button>`}
        </section>
        <div class="loja-grade">
          <div class="loja-coluna">
            ${l.descricao ? `<section class="card loja-bloco" aria-labelledby="t-sobre"><h2 id="t-sobre">Sobre</h2><p class="loja-descricao">${esc(l.descricao)}</p></section>` : ""}
            <section class="card loja-bloco" aria-labelledby="t-servicos"><h2 id="t-servicos">Serviços</h2>
              <div class="loja-servicos">${l.servicos.map(s => `<span class="tag-servico">${esc(s.nome)}</span>`).join("") || '<span class="dica">Nenhum serviço ativo</span>'}</div>
              ${l.levaTraz ? `<p class="loja-linha loja-leva">${icone("carro")}<span>Leva e traz · ${Number(l.taxaLeva) ? esc(reais(l.taxaLeva)) : "grátis"}</span></p>` : ""}
            </section>
            <section class="card loja-bloco" aria-labelledby="t-avaliacoes"><h2 id="t-avaliacoes">Avaliações</h2><div id="loja-avaliacoes"><p class="dica">Carregando avaliações…</p></div></section>
          </div>
          <aside class="loja-coluna">
            <section class="card loja-bloco" aria-labelledby="t-contato"><h2 id="t-contato">Endereço e contato</h2>
              <p class="loja-linha">${icone("local")}<span>${esc(endereco || "Endereço não informado")}</span></p>
              <p class="loja-linha">${icone("telefone")}<span>${esc(telefoneTexto(l.telefone) || "Telefone não informado")}</span></p>
              ${insta}
            </section>
            <section class="card loja-bloco" aria-labelledby="t-horarios"><h2 id="t-horarios">Horário de funcionamento</h2>${tabela}</section>
          </aside>
        </div>`;
    }
    async function carregarLoja() {
      const id = new URLSearchParams(location.search).get("id");
      if (!id || !/^\d+$/.test(id)) { lista.innerHTML = ""; lista.removeAttribute("aria-busy"); feedbackApi(aviso, "Pet shop não informado. Volte ao catálogo e escolha uma loja."); return; }
      try {
        const l = await chamar("catalogoLoja", { id });
        lojas = [l];
        document.title = `PetNet - ${l.nome}`;
        lista.innerHTML = paginaLoja(l);
        try { document.getElementById("loja-avaliacoes").innerHTML = avaliacoesHtml(await chamar("catalogoAvaliacoes", { id })); }
        catch (e) { document.getElementById("loja-avaliacoes").innerHTML = `<p class="dica">${esc(e.detalhe || "Não foi possível carregar as avaliações.")}</p>`; }
      } catch (e) {
        lista.innerHTML = `<div class="card loja-vazia">${icone("loja")}<h2>Pet shop não encontrado</h2><p class="dica">${e.status === 404 ? "Ele pode ter sido removido. Confira o link ou procure a loja no catálogo." : esc(e.detalhe || e.message)}</p><a class="btn btn-borda btn-pequeno" href="catalogo.html">Ver o catálogo</a></div>`;
      } finally { lista.removeAttribute("aria-busy"); }
    }

    async function abrirAvaliacoes(id, nome) {
      dlgTitulo.textContent = `Avaliações de ${nome}`;
      dlgMsg.textContent = ""; dlgMsg.className = "msg";
      dlgCorpo.innerHTML = '<p class="dica" aria-busy="true">Carregando avaliações…</p>';
      dlgAcoes.innerHTML = '<button type="button" class="btn btn-borda" data-fechar>Fechar</button>';
      dlg.showModal();
      try { dlgCorpo.innerHTML = avaliacoesHtml(await chamar("catalogoAvaliacoes", { id })); }
      catch (e) { dlgCorpo.innerHTML = ""; feedbackApi(dlgMsg, e.detalhe || e.message); }
    }

    lista.addEventListener("click", e => {
      const v = e.target.closest("button[data-avaliacoes]");
      if (v) { abrirAvaliacoes(v.dataset.avaliacoes, v.dataset.loja); return; }
      const b = e.target.closest("button[data-contatar]"); if (!b) return;
      const loja = lojas.find(l => String(l.id) === b.dataset.contatar); if (loja) abrirContato(loja);
    });
    dlg.addEventListener("click", async e => {
      if (e.target === dlg || e.target.closest("[data-fechar]")) { dlg.close(); return; }
      const b = e.target.closest("button[data-enviar]"); if (!b) return;
      const loja = lojas.find(l => String(l.id) === b.dataset.enviar);
      const escolhido = dlgCorpo.querySelector('input[name="pedido"]:checked');
      if (!loja || !escolhido) { feedbackApi(dlgMsg, "Escolha um pedido aberto."); return; }
      b.disabled = true; dlgMsg.className = "msg"; dlgMsg.textContent = "Registrando o contato…";
      try {
        await chamar("fluxoContatar", { id: escolhido.value }, { shopId: idJava(loja.id) });
        location.assign(`mensagens.html?pedido=${encodeURIComponent(escolhido.value)}&loja=${encodeURIComponent(loja.id)}`);
      } catch (erro) {
        b.disabled = false;
        feedbackApi(dlgMsg, erro instanceof ErroApi ? erro.message : "Não foi possível registrar o contato.");
      }
    });

    if (pagina === "catalogo") await buscar(); else await carregarLoja();
  }

})().catch(e=>{ console.error("PetNet: falha na inicialização", e); const p=document.createElement("p"); p.className="card"; p.setAttribute("role","alert"); p.textContent="Não foi possível inicializar o PetNet. Confira a configuração e o console do navegador."; (document.querySelector("main")||document.body).replaceChildren(p); });
