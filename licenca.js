// Código de acesso do Plano Profissional, assinado digitalmente (ECDSA P-256).
// O app só tem a chave PÚBLICA (no config.js) e confere a assinatura sem
// internet e sem servidor. Só quem tem a chave PRIVADA (o dono) gera códigos.
// Funciona no navegador e no Node (Web Crypto).

const PREFIXO = "RF1";
const ALGORITMO = { name: "ECDSA", namedCurve: "P-256" };
const ASSINATURA = { name: "ECDSA", hash: "SHA-256" };
const subtle = () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) throw new Error("Criptografia indisponível neste navegador");
  return globalThis.crypto.subtle;
};

function paraB64(bytes) {
  let bin = "";
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin);
}
function deB64(texto) {
  const bin = atob(texto);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const paraB64url = (bytes) => paraB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64url = (t) => deB64(t.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((t.length + 3) % 4));

/** Cria um par de chaves novo. Guarde a privada em segredo. */
export async function gerarParDeChaves() {
  const par = await subtle().generateKey(ALGORITMO, true, ["sign", "verify"]);
  return {
    publica: paraB64(await subtle().exportKey("spki", par.publicKey)),
    privada: paraB64(await subtle().exportKey("pkcs8", par.privateKey))
  };
}

/** Gera o código de acesso para um cliente. validade: "AAAA-MM-DD". */
export async function gerarLicenca({ nome, validade }, chavePrivada) {
  const nomeLimpo = String(nome || "").trim().slice(0, 60);
  if (!nomeLimpo) throw new Error("Informe o nome do cliente");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validade)) throw new Error("Validade inválida");
  const chave = await subtle().importKey("pkcs8", deB64(String(chavePrivada).replace(/\s+/g, "")), ALGORITMO, false, ["sign"]);
  const dados = new TextEncoder().encode(JSON.stringify({ n: nomeLimpo, v: validade }));
  const assinatura = await subtle().sign(ASSINATURA, chave, dados);
  return `${PREFIXO}.${paraB64url(dados)}.${paraB64url(assinatura)}`;
}

/**
 * Confere o código. Retorna { ok, nome, validade, motivo }.
 * hoje: "AAAA-MM-DD" (data local); o código vale até o fim do dia da validade.
 */
export async function verificarLicenca(codigo, chavePublica, hoje) {
  try {
    const partes = String(codigo || "").trim().replace(/\s+/g, "").split(".");
    if (partes.length !== 3 || partes[0] !== PREFIXO) return { ok: false, motivo: "Código incompleto ou digitado errado." };
    const chave = await subtle().importKey("spki", deB64(chavePublica), ALGORITMO, false, ["verify"]);
    const dados = deB64url(partes[1]);
    const valida = await subtle().verify(ASSINATURA, chave, deB64url(partes[2]), dados);
    if (!valida) return { ok: false, motivo: "Código inválido." };
    const { n, v } = JSON.parse(new TextDecoder().decode(dados));
    if (hoje && v < hoje) return { ok: false, nome: n, validade: v, motivo: "Código vencido. Renove o plano." };
    return { ok: true, nome: n, validade: v };
  } catch {
    return { ok: false, motivo: "Código inválido." };
  }
}
