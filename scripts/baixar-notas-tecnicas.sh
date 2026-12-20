#!/usr/bin/env bash
# Baixa a lista de notas técnicas do Portal da NF-e e grava data/notas-tecnicas.json.
# O portal usa a raiz nova do Let's Encrypt ("Root YR"), que ainda não vem nos
# certificados do sistema: busca essa raiz no site do Let's Encrypt (por HTTPS)
# e junta aos certificados do sistema só para esta chamada.
set -u
URL="https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY="
TMP="${RUNNER_TEMP:-/tmp}"
CA="$TMP/ca-notas.pem"
cp /etc/ssl/certs/ca-certificates.crt "$CA" 2>/dev/null || : > "$CA"
for u in https://letsencrypt.org/certs/gen-y/root-yr.pem https://letsencrypt.org/certs/root-yr.pem https://letsencrypt.org/certs/gen-y/root-yr-by-x1.pem; do
  if curl -fsSL --max-time 30 "$u" -o "$TMP/raiz.pem" && grep -q "BEGIN CERTIFICATE" "$TMP/raiz.pem"; then
    echo "Raiz extra: $u"
    openssl x509 -in "$TMP/raiz.pem" -noout -subject -issuer -fingerprint -sha256 || true
    cat "$TMP/raiz.pem" >> "$CA"
  fi
done
if curl -fsSL --max-time 60 --cacert "$CA" -A "Mozilla/5.0 (compatible; ReformaContabil/1.0)" "$URL" -o "$TMP/notas.html"; then
  node scripts/vigiar-notas-tecnicas.js --arquivo "$TMP/notas.html" || echo "Página das notas técnicas com formato inesperado; arquivo mantido."
else
  echo "Cadeia do portal:"; timeout 20 openssl s_client -connect www.nfe.fazenda.gov.br:443 -servername www.nfe.fazenda.gov.br -showcerts </dev/null 2>/dev/null | openssl x509 -noout -text 2>/dev/null | grep -A2 "Authority Information" || true
  echo "Portal da NF-e indisponível agora; tenta de novo amanhã."
fi
exit 0
