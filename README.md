# Reforma Fácil

**Abrir o app:** https://sergiodamota.github.io/reforma-facil/

App simples para o celular, para a transição da Reforma Tributária (CBS a partir de 01/01/2027).

Três ferramentas:

1. **Preço novo** — converte um preço com PIS/Cofins embutido no preço com CBS + IBS "por fora", mantendo o mesmo valor líquido.
2. **Crédito do estoque** — calcula o crédito presumido de CBS sobre o estoque de abertura (inventário de 31/12/2026) e gera a memória de cálculo em PDF.
3. **Achar o código** — busca cClassTrib / CST / redução de alíquota por palavra ou código.

**Nenhum dado sai do aparelho.** Não há login, banco de dados nem estatísticas de uso. A lista do estoque fica guardada só no próprio celular (no navegador) e some com o botão **Limpar tudo**. O botão **WhatsApp** só abre o WhatsApp com o texto pronto; você escolhe se e para quem enviar.

> ⚠️ **Ferramenta de apoio.** Os resultados devem ser conferidos pela contadora antes de usar com clientes. As alíquotas valem para as regras de dezembro/2026.

---

## 1. Abrir no computador

O app precisa ser aberto por um "servidor local" (abrir o `index.html` com dois cliques não funciona por completo, porque o navegador bloqueia alguns arquivos fora de um servidor).

Na pasta do projeto, rode **um** destes comandos e abra o endereço que aparecer:

```
npx serve
```
ou
```
python3 -m http.server 8000
```
(depois abra http://localhost:8000)

## 2. Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie todos os arquivos desta pasta (a raiz do repositório deve conter o `index.html`).
2. No GitHub, vá em **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, branch **main**, pasta **/ (root)**, e clique em **Save**.
4. Em 1–2 minutos o endereço aparece no topo da página (algo como `https://seu-usuario.github.io/reforma-facil/`).

**Instalar no celular:** abra o endereço no celular.
- Android (Chrome): menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
- iPhone (Safari): botão Compartilhar → **Adicionar à Tela de Início**.

Depois da primeira abertura com internet, o app funciona **offline**.

## 3. Atualizar uma alíquota

Todas as alíquotas ficam **só** no arquivo `config.js`:

```js
export const CONFIG = {
  versaoRegras: "Dezembro/2026",   // ← mude aqui também (aparece no rodapé e nos textos)
  cbs: 0.104,                      // 10,4%  (escreva como fração: 10,4% = 0.104)
  ibs: 0.001,                      // 0,1%
  pisCofins: { real: 0.0925, presumido: 0.0365 },
  creditoEstoque: 0.0925,          // 9,25%
  dataBaseEstoque: "31/12/2026"
};
```

1. Edite o número (use **ponto** como decimal e escreva como fração: 9,25% → `0.0925`).
2. Mude `versaoRegras` (ex.: `"Março/2027"`), para todo mundo saber qual regra está valendo.
3. Rode os testes (item 5). Se você mudou alíquotas, alguns testes vão falhar de propósito, porque conferem os valores de dezembro/2026: atualize os números esperados em `tests/calculos.test.js`.
4. Envie para o GitHub. Nos celulares, a mudança aparece na próxima vez que o app for aberto com internet.

No GitHub dá para editar direto pelo site: abra o `config.js`, clique no lápis ✏️, altere e clique em **Commit changes**.

## 4. Atualizar a tabela cClassTrib

O arquivo `data/cclasstrib.json` já vem com a **tabela oficial de 170 códigos vigente em 01/01/2027**, baixada da **Calculadora de Tributos da Receita Federal** (dados abertos, base V0074 de 26/11/2026). A versão aparece no rodapé da tela "Achar o código".

### Jeito fácil: baixar direto da Receita

Precisa ter o [Node.js](https://nodejs.org) instalado. Na pasta do projeto:

```
node scripts/converter-tabela.js --baixar
```
Isso baixa os códigos vigentes **hoje**. Para outra data de vigência:
```
node scripts/converter-tabela.js --baixar --data 2027-01-01
```
Fonte: `https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/dados-abertos` (API pública de dados abertos da Calculadora de Tributos). O script junta as classificações (descrição, percentuais de redução, tipo de alíquota) com as fundamentações legais (CST e artigo da LC 214/2025).

### Alternativa: a partir da planilha (.csv)

Se o site da Calculadora estiver fora do ar, use a planilha oficial:

1. Baixe a **"Tabela de Classificação Tributária (cClassTrib)"** no **Portal Nacional da NF-e** (www.nfe.fazenda.gov.br → Documentos → Notas Técnicas / tabelas da Reforma Tributária do Consumo).
2. Abra no Excel, vá na aba com a lista de cClassTrib e use **Arquivo → Salvar como → CSV (separado por ponto e vírgula)**.
3. Rode:
   ```
   node scripts/converter-tabela.js caminho/da/tabela.csv
   ```
   Para escolher o texto da versão que aparece no rodapé do app:
   ```
   node scripts/converter-tabela.js caminho/da/tabela.csv --versao "Tabela cClassTrib de 10/12/2026"
   ```

Com a planilha, o script:
- encontra as colunas pelo nome (`CST-IBS/CBS`, `Descrição CST-IBS/CBS`, `cClassTrib`, `Nome cClassTrib`, `Descrição cClassTrib`, `LC 214/25`, `Tipo de Alíquota`, `pRedIBS`, `pRedCBS`, `Fim Vigência`);
- recoloca os zeros à esquerda que o Excel apaga (ex.: `1` → `000001`);
- deixa de fora códigos com vigência já encerrada;
- aceita CSV com `;`, `,` ou TAB, em UTF-8 ou no formato padrão do Excel no Windows.

### Depois de atualizar

Confira a mensagem (quantos códigos foram gravados) e envie o novo `data/cclasstrib.json` para o GitHub.

Formato de cada item:
```json
{ "cst": "200", "cclasstrib": "200034", "descricao": "Fornecimento dos alimentos destinados ao consumo humano (Anexo VII)",
  "reducao": "Redução de 60%", "pRedIBS": 60, "pRedCBS": 60, "fundamento": "LC 214/2025, Art. 135" }
```
A coluna "Redução" mostra o tratamento quando o código não tem alíquota (ex.: "Isenção", "Suspensão", "Imunidade e não incidência"), para não parecer "sem redução". Os itens ficam dentro de `{ "versao": "...", "exemplo": false, "itens": [ ... ] }` para o app mostrar a versão da tabela no rodapé (uma lista simples `[ ... ]` também é aceita).

## 5. Testes

```
node --test
```
Não precisa instalar nada. Todos os testes precisam passar antes de publicar.

## Como os cálculos funcionam

**Preço novo**
```
valor sem tributo = preço atual × (1 − PIS/Cofins do regime)
CBS               = valor sem tributo × 10,4%
IBS               = valor sem tributo × 0,1%
preço novo        = valor sem tributo + CBS + IBS
```
Acima de 3% de aumento, o app mostra um alerta. Não considera créditos das compras.

**Crédito do estoque**
```
crédito do item = valor do item × 9,25%   (só itens marcados)
crédito total   = soma dos valores marcados × 9,25%
```
**Quem decide quais itens têm direito é a contadora** — o app não marca nada sozinho.

Colar a lista: 3 colunas, nesta ordem — **Descrição | NCM | Valor total**. Pode copiar direto do Excel ou usar CSV com `;`. Se a primeira linha for um cabeçalho, ela é ignorada. Linhas com valor inválido ficam em vermelho e fora da soma.

Os valores são calculados com precisão total e arredondados (2 casas, meio para cima) só na hora de mostrar.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | As 4 telas (início, `#preco`, `#estoque`, `#codigo`) |
| `style.css` | Visual (inclui modo escuro e impressão/PDF) |
| `app.js` | Navegação, telas, Copiar/WhatsApp/PDF |
| `calculos.js` | Só as contas (testadas) |
| `config.js` | **Todas as alíquotas** |
| `data/cclasstrib.json` | Tabela de códigos |
| `scripts/converter-tabela.js` | Baixa a tabela oficial da Receita (ou converte a planilha .csv) em `cclasstrib.json` |
| `tests/` | Testes |
| `manifest.json`, `service-worker.js`, `icon-*.png` | Instalar no celular e funcionar offline |

Ao publicar uma mudança grande no app, aumente `VERSAO` no início do `service-worker.js` (ex.: `reforma-facil-v2`) para os celulares descartarem a cópia antiga.
