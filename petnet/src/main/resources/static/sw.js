/* PetNet: service worker.
 * - Nunca toca na API (/api/...): pedidos, mensagens e fotos privadas sempre vêm do servidor e não ficam salvos no aparelho.
 * - Páginas, script.js e style.css: rede primeiro (versão nova aparece na hora); a cópia guardada só é usada sem internet.
 * - Fontes e imagens públicas: cópia guardada primeiro.
 * - Sem internet e sem cópia da página: mostra offline.html.
 * Ao mudar a lista abaixo, troque VERSAO para descartar o cache antigo. */
const VERSAO = "petnet-v1";
const ESSENCIAIS = [
  "/offline.html", "/style.css", "/script.js", "/home.html", "/index.html",
  "/img/mascote-cabeca.png", "/img/icone-192.png",
  "/fonts/poppins-400-latin.woff2", "/fonts/poppins-500-latin.woff2",
  "/fonts/poppins-600-latin.woff2", "/fonts/poppins-700-latin.woff2"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

const ehPagina = (url, req) => req.mode === "navigate" || /^\/[\w-]+\.html$/.test(url.pathname) || url.pathname === "/";
const ehCodigo = (url) => url.pathname === "/script.js" || url.pathname === "/style.css";
const ehEstatico = (url) => url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/img/");

async function guardar(req, resp) {
  if (resp && resp.ok && resp.type === "basic") {
    const c = await caches.open(VERSAO);
    await c.put(req, resp.clone());
  }
  return resp;
}

async function redePrimeiro(req, pagina) {
  try {
    return await guardar(req, await fetch(req));
  } catch (_) {
    const copia = await caches.match(req, { ignoreSearch: pagina });
    if (copia) return copia;
    if (pagina) return caches.match("/offline.html");
    throw _;
  }
}

async function cachePrimeiro(req) {
  const copia = await caches.match(req);
  return copia || guardar(req, await fetch(req));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // dados privados: só da rede
  if (ehPagina(url, req)) e.respondWith(redePrimeiro(req, true));
  else if (ehCodigo(url)) e.respondWith(redePrimeiro(req, false));
  else if (ehEstatico(url)) e.respondWith(cachePrimeiro(req));
});
