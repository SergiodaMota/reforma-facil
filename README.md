# Reforma Contábil

**Abrir o app:** https://sergiodamota.github.io/reforma-facil/

App simples para o celular, para a transição da Reforma Tributária (CBS a partir de 01/01/2027).

Quatro ferramentas:

1. **Preço novo** — converte um preço com PIS/Cofins embutido no preço com CBS + IBS "por fora", mantendo o mesmo valor líquido.
2. **Lista de preços** — converte a tabela de preços inteira de uma vez (colada do Excel) e devolve pronta para colar de volta no Excel.
3. **Crédito do estoque** — calcula o crédito presumido de CBS sobre o estoque de abertura (inventário de 31/12/2026), mostra as 12 parcelas e o prazo, e gera a memória de cálculo em PDF e em Excel.
4. **Achar o código** — busca cClassTrib / CST / redução de alíquota por palavra ou código, na tabela oficial vigente em 01/01/2027.

**Redução de alíquota:** Preço novo e Lista de preços têm os botões Nenhuma / 30% / 60% / Zero. Em "Achar o código", cada código tem "Usar no Preço novo" e "Usar na Lista", que aplicam a redução oficial daquele cClassTrib (inclusive 40%, 50%, 70%, 80% e reduções diferentes para CBS e IBS).

**Agenda:** o botão "Adicionar prazos à agenda do celular" baixa um arquivo de calendário (.ics) com os próximos prazos e lembretes 7 dias e 1 dia antes.

**Busca com palavras do dia a dia:** no "Achar o código", "remédio" acha medicamentos, "escola" acha educação, "aluguel" acha locação. Para ensinar uma palavra nova, acrescente uma linha em `SINONIMOS_BUSCA` (calculos.js).

**Novidades:** notícias publicadas depois da última visita aparecem com o selo "Novo" e um contador.

**Glossário:** "O que significa cada termo" explica CBS, IBS, IS, cClassTrib, CST, split payment etc., com botões Copiar e WhatsApp para mandar ao cliente. Os textos ficam em `GLOSSARIO` (app.js).

**Instalar o app:** no Android aparece o botão "Instalar o app na tela inicial"; no iPhone, o passo a passo (Compartilhar → Adicionar à Tela de Início).

**Checklist da virada para 2027:** na tela inicial, 8 passos para cada cliente (inventário de 31/12/2026, ERP, cClassTrib, preços, contratos, Simples...), com Copiar, WhatsApp e Recomeçar. Os itens ficam em `CHECKLIST` (app.js).

**Favoritos:** no "Achar o código", o botão ☆ Salvar guarda os códigos mais usados; eles aparecem quando a busca está vazia.

**Aviso de renovação:** 10 dias antes de o código de acesso vencer, a tela inicial avisa e o Plano mostra o Pix para renovar.

**Letra maior:** o botão "A+ Letra" aumenta o texto em todo o app e fica lembrado no aparelho.

**Histórico do Preço novo:** os últimos 10 cálculos ficam guardados no aparelho, com o nome do produto ou serviço (campo opcional). Tocar reabre o cálculo.

**Checklist por cliente:** cada nome de cliente tem a sua lista e o seu progresso.

**Notícia no WhatsApp:** cada novidade oficial tem o link "Enviar no WhatsApp".

**Sem internet:** uma faixa avisa quando o aparelho está sem conexão; o app segue funcionando com os dados guardados.

**Proposta de honorários:** tela nova (#proposta) para o contador montar a proposta da consultoria da reforma: serviços sugeridos (lista em `SERVICOS_PROPOSTA`, calculos.js), valor único ou mensal, condições e validade. Sai em texto, WhatsApp e PDF com linha de assinatura. Nome e contato ficam guardados.

**Comparar reduções:** no Preço novo, a tabela "Comparar com e sem redução" mostra o mesmo preço com nenhuma, 30%, 60% e 100% de redução; tocar numa linha aplica a redução.

**Cópia de segurança:** na tela inicial, baixa um arquivo .json com os dados do aparelho (código de acesso, histórico, checklists, favoritos, proposta) e restaura em outro aparelho. A chave privada de quem gera códigos nunca entra na cópia.

**Mensagens prontas para clientes:** 5 textos (aviso geral, inventário de 31/12/2026, lista de produtos, sistema de notas, revisão de preços) com o nome do cliente e a assinatura do escritório, para Copiar ou WhatsApp. Os textos ficam em `MENSAGENS_CLIENTES` (calculos.js).

**Resumo da semana:** no bloco de novidades, um resumo das notícias oficiais dos últimos 7 dias (até 8, com link) para Copiar ou mandar no WhatsApp.

**Histórico em Excel:** o histórico do Preço novo pode ser baixado como planilha (.xlsx) com valores em R$ e diferença em %.

**Consultar a lei:** a LC 214/2025 inteira no app (#lei), por palavra ou número de artigo, funcionando sem internet. O texto vem do site do Planalto (`scripts/converter-lei.js`), sem o texto revogado; o robô diário confere e só regrava `data/lc214.json` se a lei mudar. Os Anexos (listas de NCM) abrem no site oficial.

**Simples: IBS/CBS por fora?** (#simples): com faturamento, % vendido a empresas, compras com crédito, DAS e a parte de IBS/CBS do DAS, compara ficar com tudo no DAS ou recolher IBS/CBS pelo regime regular (LC 214, art. 41 § 3º e 47 § 9º; LC 123, art. 13 §§ 9º e 10, art. 23 §§ 1º-A e 2º), com o prazo da opção (setembro ou março).

**Carteira de clientes** (#clientes): todos os clientes do escritório numa lista, juntando o Diagnóstico (salvo automaticamente quando tem o nome do cliente) e o Checklist da virada, com as pendências de cada um, observação, atalhos para Diagnóstico/Checklist/Proposta e Excel. Fica no aparelho (`reformaFacil.carteira.v1`, entra na cópia de segurança).

**Conferir nota fiscal (XML)** (#xml): escolha um ou mais XML de NF-e/NFC-e e o app confere, item por item, o grupo IBS/CBS (layout da NT 2025.002): cClassTrib existe na tabela oficial, CST combina, alíquota do ano (arts. 343, 344, 346 e 347), redução do cClassTrib, conta do valor e se o NCM está num anexo de redução. Resultado em tela, Excel, PDF ou WhatsApp. O XML não sai do aparelho (`nfe.js`).

**Assistente** (#assistente, e caixa rápida na tela inicial): a pessoa escreve o pedido em texto livre e o app entende por regras fixas, sem IA (`interpretarPedido` em calculos.js): NCM/NBS → anexos com redução; “art. 381” → texto do artigo; “preço 100 presumido 60%” → Preço novo; “cClassTrib de remédio”/“cst 200” → tabela oficial; prazos; mensagens prontas; novidades; “o que é split payment” → glossário + lei; nomes de ferramentas (xml, estoque, simples, proposta...) → explica e abre. O resto vira busca na lei, nos anexos e no cClassTrib. Cada resposta tem Copiar, WhatsApp e “Abrir na ferramenta” (com o campo já preenchido). Funciona sem internet e nunca inventa resposta. Para ensinar uma frase nova, acrescente a palavra em `ROTAS_ASSISTENTE` ou numa das regras de `interpretarPedido` e um teste em tests/assistente.test.js.

**Diagnóstico do cliente** (#diagnostico, grátis): 4 perguntas (regime, atividade, para quem vende, estoque) e um relatório do que muda para o cliente, cada ponto com o artigo da LC 214/2025 (regras fixas em `diagnosticarCliente`, sem IA; os testes conferem que todo artigo citado existe na lei). Copiar, WhatsApp e PDF.

**Notas técnicas da NF-e:** o robô diário lê a lista do Portal da NF-e (`scripts/vigiar-notas-tecnicas.js` → `data/notas-tecnicas.json`). Nota nova aparece por 30 dias nas Novidades e na tela Conferir nota fiscal.

**O que mudou na lei:** quando o robô diário acha mudança no texto oficial (artigos ou anexos), ele grava em `data/lei-mudancas.json` o que saiu e o que entrou. A tela inicial avisa por 30 dias e Consultar a lei mostra o histórico, com as palavras que mudaram em destaque.

**NCM com redução?** (#ncm): digite o NCM, o NBS ou o nome do produto e veja se ele está nos Anexos I a XV da LC 214/2025 (redução de 30%, 60% ou alíquota zero), com o artigo, o cClassTrib e botões para levar a redução ao Preço novo ou abrir o artigo. Em **Vários produtos de uma vez**, o contador envia a planilha do cliente (XLSX ou CSV, lidos sem bibliotecas em `planilha.js`) ou cola as colunas do Excel, e baixa a planilha classificada. Os anexos saem do mesmo texto do Planalto (`data/anexos-lc214.json`), respeitando os “exceto”.

**Como o app ajuda:** página #sobre com para que serve, o que resolve, diferença das ferramentas do governo e tempo poupado.

**Visual:** barra superior preta com o nome e o subtítulo em branco.

E mais: **Planilha completa da reforma** — um botão na tela inicial busca os dados oficiais mais recentes (coletados de hora em hora pelo robô na Receita, na Fazenda e no Senado) e baixa um Excel (.xlsx) com abas: Resumo, Alíquotas, Prazos, Novidades (com link), Códigos cClassTrib (com filtro) e Links oficiais. Montado no próprio aparelho, sem biblioteca e sem servidor (`planilha.js`).

**Grátis:** a tela inicial (próximos prazos, novidades oficiais da reforma atualizadas sozinhas e links oficiais). **Plano Profissional (Pix):** as 4 ferramentas e a planilha completa — R$ 19,90/mês ou R$ 202,98/ano (15% de desconto). A cobrança só liga quando a chave Pix é preenchida no `config.js`; até lá, tudo é grátis.

**Para ganhar dinheiro com o app** (serviços, preços sugeridos, mensagens prontas, versões para outros escritórios): veja [COMO-LUCRAR.md](COMO-LUCRAR.md).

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

### Marca do escritório

Ainda no `config.js`, preencha `escritorio` (nome, WhatsApp e site opcional). O nome aparece na tela inicial, num botão de WhatsApp, em todo texto copiado/enviado e em todo PDF. Deixe vazio para não mostrar nada. Detalhes em [COMO-LUCRAR.md](COMO-LUCRAR.md).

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

## Atualização automática (robô diário)

Todo dia às 06:17 um robô gratuito do GitHub (`.github/workflows/atualizar.yml`):

1. **Baixa a tabela cClassTrib** da Calculadora de Tributos da Receita. Se algum código mudou, publica sozinho — os celulares recebem na próxima vez que abrirem o app com internet.
2. **Vigia as alíquotas** (CBS, IBS) publicadas pela Receita. Se algum número mudar, abre um aviso no repositório (aba **Issues**) e **o GitHub manda e-mail** explicando o que mudou e o que fazer.

As alíquotas do `config.js` **não mudam sozinhas, de propósito**: a Calculadora da Receita às vezes fica atrás da lei (em dez/2026 ela ainda mostrava CBS de 11,3%, quando o Senado já tinha fixado 10,5%). Trocar automaticamente faria o app calcular errado. Com o aviso, a correção é uma linha no `config.js` — ou peça ao Claude.

Para rodar na hora: aba **Actions** → "Atualizar tabela e vigiar alíquotas" → **Run workflow**. Se o robô falhar (site da Receita fora do ar), o GitHub também avisa por e-mail; o app continua funcionando com os dados anteriores.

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

**Lista de preços:** mesma conta, linha a linha. A última coluna colada é o preço; as anteriores viram a descrição. "Copiar para Excel" copia Produto, Preço atual, Valor sem tributo, CBS, IBS, Preço novo e Diferença %, separados por TAB — é só colar numa planilha.

**Crédito do estoque**
```
crédito do item = valor do item × 9,25%   (só itens marcados)
crédito total   = soma dos valores marcados × 9,25%
parcela         = crédito total ÷ 12   (apropriar até 30/06/2027)
```
Base legal: LC 214/2025, art. 381. Itens importados têm outra base (PIS/Cofins-Importação efetivamente pago): deixe-os desmarcados e calcule à parte.
**Quem decide quais itens têm direito é a contadora** — o app não marca nada sozinho.

Colar a lista: 3 colunas, nesta ordem — **Descrição | NCM | Valor total**. Pode copiar direto do Excel ou usar CSV com `;`. Se a primeira linha for um cabeçalho, ela é ignorada. Linhas com valor inválido ficam em vermelho e fora da soma.

Os valores são calculados com precisão total e arredondados (2 casas, meio para cima) só na hora de mostrar.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | As telas (início, `#preco`, `#lista`, `#estoque`, `#codigo`) |
| `style.css` | Visual preto e branco (inclui impressão/PDF) |
| `fonts/inter.woff2` | Fonte Inter embutida (licença OFL em `fonts/OFL.txt`) |
| `app.js` | Navegação, telas, Copiar/WhatsApp/PDF |
| `calculos.js` | Só as contas (testadas) |
| `config.js` | **Todas as alíquotas**, prazos, links, Pix/preços e a marca do escritório |
| `planilha.js` | Monta a planilha Excel (.xlsx) da reforma no próprio aparelho |
| `licenca.js` | Confere os códigos de acesso (assinatura digital, sem servidor) |
| `scripts/buscar-novidades.js`, `data/novidades.json` | Notícias oficiais da reforma (robô a cada hora) |
| `COMO-LUCRAR.md` | Guia de serviços, preços e mensagens prontas |
| `data/cclasstrib.json` | Tabela de códigos |
| `scripts/vigiar-aliquotas.js`, `data/vigia.json` | Vigia de alíquotas da Receita (usado pelo robô diário) |
| `.github/workflows/atualizar.yml` | Robô diário: tabela automática + aviso de alíquotas |
| `scripts/converter-tabela.js` | Baixa a tabela oficial da Receita (ou converte a planilha .csv) em `cclasstrib.json` |
| `tests/` | Testes |
| `manifest.json`, `service-worker.js`, `icon-*.png` | Instalar no celular e funcionar offline |

Ao publicar uma mudança grande no app, aumente `VERSAO` no início do `service-worker.js` (ex.: `reforma-facil-v2`) para os celulares descartarem a cópia antiga.

## Ideias em aberto (implementar quando o dono decidir)

**Assessor Contábil inteligente (IA).** Um assistente que responde dúvidas da reforma citando a lei e as notícias oficiais que o app já guarda. Ficou em espera por ter custo mensal de uso de IA. Caminho previsto, quando for a hora:
- um servidor pequeno (ex.: Cloudflare Worker) guarda a chave da IA — a chave nunca vai para o app;
- só quem tem código de acesso válido pode perguntar (o servidor confere a assinatura do código RF1);
- limite de perguntas por dia por código, para o custo ficar previsível;
- respostas sempre com a fonte (artigo da LC 214/2025 ou link oficial) e o aviso "confira antes de usar".
