// Service worker: guarda o app no aparelho para funcionar offline.
// Estratégia: tenta a rede primeiro (para pegar alíquotas/tabela novas) e,
// sem internet, usa a cópia guardada. Ao publicar mudanças grandes, aumente VERSAO.
const VERSAO = "reforma-facil-v22";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./style.css",
  "./fonts/inter.woff2",
  "./app.js",
  "./calculos.js",
  "./nfe.js",
  "./licenca.js",
  "./planilha.js",
  "./config.js",
  "./data/cclasstrib.json",
  "./data/novidades.json",
  "./data/status.json",
  "./data/vigia.json",
  "./data/lc214.json",
  "./data/anexos-lc214.json",
  "./data/lei-mudancas.json",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];
const TEMPO_LIMITE_REDE = 4000; // ms; depois disso usa a cópia guardada

self.addEventListener("install", (ev) => {
  ev.waitUntil(
    caches.open(VERSAO)
      .then((cache) => cache.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== VERSAO).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  const url = new URL(req.url);
  // Só cuida de arquivos do próprio app (o link do WhatsApp, por exemplo, passa direto).
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  ev.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    const daRede = fetch(req).then((resp) => {
      if (resp && resp.ok) cache.put(req, resp.clone());
      return resp;
    });
    const limite = new Promise((resolve) => setTimeout(resolve, TEMPO_LIMITE_REDE));
    try {
      const resp = await Promise.race([daRede, limite]);
      if (resp) return resp;
    } catch { /* sem internet */ }
    const guardado = await cache.match(req, { ignoreSearch: true })
      || (req.mode === "navigate" ? await cache.match("./index.html") : undefined);
    if (guardado) return guardado;
    return daRede; // nada guardado: espera a rede (ou falha)
  })());
});
