#!/usr/bin/env bash
# Baixa a lista de notas técnicas do Portal da NF-e e grava data/notas-tecnicas.json.
# O portal usa a raiz nova do Let's Encrypt ("ISRG Root YR"), que ainda não vem
# nos certificados do sistema: baixa essa raiz do site do Let's Encrypt (HTTPS),
# confere a impressão digital e junta aos certificados do sistema só para esta chamada.
set -u
URL="https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY="
RAIZ_URL="https://letsencrypt.org/certs/gen-y/root-yr.pem"
RAIZ_SHA256="E5:7B:7E:6F:15:0C:41:91:02:E8:D5:C0:55:72:9F:F9:67:B9:D1:A8:29:BF:00:CE:C8:9C:A6:04:EB:F4:A8:6F"
TMP="${RUNNER_TEMP:-/tmp}"
CA="$TMP/ca-notas.pem"
cp /etc/ssl/certs/ca-certificates.crt "$CA" 2>/dev/null || : > "$CA"
if curl -fsSL --max-time 30 "$RAIZ_URL" -o "$TMP/raiz.pem" \
   && [[ "$(openssl x509 -in "$TMP/raiz.pem" -noout -fingerprint -sha256 2>/dev/null | cut -d= -f2)" == "$RAIZ_SHA256" ]]; then
  cat "$TMP/raiz.pem" >> "$CA"
else
  echo "Não consegui conferir a raiz do Let's Encrypt; tento só com os certificados do sistema."
fi
# O portal (ASP.NET) redireciona até receber o cookie de sessão: guarda os cookies.
rm -f "$TMP/cookies.txt"
if curl -fsSL --max-time 90 --max-redirs 10 --cacert "$CA" -c "$TMP/cookies.txt" -b "$TMP/cookies.txt" \
     -A "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36" \
     "$URL" -o "$TMP/notas.html"; then
  node scripts/vigiar-notas-tecnicas.js --arquivo "$TMP/notas.html" || echo "Página das notas técnicas com formato inesperado; arquivo mantido."
else
  echo "Portal da NF-e indisponível agora; tenta de novo amanhã."
fi
exit 0
