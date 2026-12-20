# Como ganhar dinheiro com o Reforma Contábil

Duas rendas, ambas **sem custo fixo**:

1. **Assinatura do app por Pix** — R$ 19,90/mês ou R$ 202,98/ano (15% de desconto) por contador.
2. **Serviços do contador** que o app acelera (crédito do estoque, tabela de preços).

---

## 1. Assinatura por Pix (sem banco, sem API, sem taxa)

### Como funciona para o cliente
1. Abre o app. A tela inicial (prazos, novidades oficiais e links) é grátis — é a vitrine.
2. Toca numa ferramenta → aparece o **Plano Profissional**.
3. Toca em **Copiar Pix** → cola no app do banco → paga. O dinheiro cai **direto na sua conta**, na hora.
4. Toca em **Enviar comprovante por e-mail** (ou no WhatsApp, se houver número no `config.js`) → a mensagem chega pronta para você.
5. Recebe seu **código de acesso**, cola e toca em **Ativar**. Pronto.

### O que você faz (10 segundos por cliente)
1. Viu o Pix cair na sua conta e o comprovante no seu e-mail (ou WhatsApp).
2. Abra **https://sergiodamota.github.io/reforma-facil/#licencas** (página escondida, só sua).
3. Na primeira vez, cole a **chave privada** e marque "Lembrar neste aparelho".
4. Digite o nome do cliente, escolha **1 mês** ou **1 ano** e toque em **Gerar código**.
5. Abra o e-mail do cliente e toque em **Responder**; cole o código (botão **Copiar**). Ou toque em **E-mail** / **WhatsApp** → a mensagem com o código e as instruções vai pronta.

Não existe "sacar": o Pix já cai na sua conta.

### Ligar a cobrança (uma vez)
No GitHub, abra o `config.js`, clique no lápis ✏️ e preencha em `venda`:

```js
pixChave: "sua chave Pix",
pixNome: "Seu Nome",
pixCidade: "Sua Cidade",
whatsapp: "",          // opcional: número com código do país, ex.: 595981000000
email: "seu@email.com", // recebe os comprovantes
```

Clique em **Commit changes**. Em 1–2 minutos a cobrança está ligada. **Enquanto a chave Pix estiver vazia, tudo fica grátis.** Preços em `precoMensal` e `precoAnual` (o desconto do anual aparece sozinho no botão).

### Segurança do código
- Cada código é **assinado digitalmente** com a sua chave privada. Sem ela, ninguém consegue criar um código válido — nem mudando o nome ou a validade de um código existente.
- O app confere o código sozinho, sem internet e sem servidor.
- **Guarde a chave privada** (no gerenciador de senhas ou num lugar seguro). Se perder, peça ao Claude para gerar um par novo — os códigos antigos param de valer.
- Limite honesto: um código pode ser repassado para outra pessoa (o nome do assinante aparece nos PDFs, o que desestimula). E quem entende de programação poderia copiar o código-fonte, que é público. Para um app de R$ 19,90, é um risco aceitável.

### Quanto sobra (margem)
| | Valor |
|---|---|
| Custo do site (GitHub Pages) | R$ 0 |
| Custo do robô de atualização (GitHub Actions) | R$ 0 |
| Taxa do Pix recebido em conta de pessoa física | R$ 0 na maioria dos bancos |
| **Margem bruta** | **≈ 100%** |

O único "custo" é imposto sobre a renda. Como pessoa física, a renda entra no Imposto de Renda (carnê-leão, se receber de pessoas físicas). Se crescer, um MEI simplifica (DAS fixo de cerca de R$ 80/mês). **Sua mãe é contadora — ela sabe orientar a melhor opção.**

**Contas rápidas:**
- 20 assinantes anuais × R$ 202,98 = **R$ 4.059,60/ano**
- 50 assinantes mensais × R$ 19,90 = **R$ 995/mês (R$ 11.940/ano)**
- 200 assinantes anuais = **R$ 40.596/ano**

---

## 2. Serviços que o contador vende com o app

### A) Levantamento do crédito do estoque (o mais valioso)
- Crédito presumido de CBS sobre o estoque de 31/12/2026 (9,25% dos itens com direito), usado em 12 parcelas.
- Um estoque de R$ 500 mil com direito gera **R$ 46.250** de crédito. Prazo para apropriar: **30/06/2027**.
- **Preço sugerido:** R$ 500 a R$ 2.000 por cliente.

### B) Tabela de preços nova com CBS/IBS
- Cliente manda produto + preço → "Lista de preços" → **Copiar para Excel** → devolve pronta.
- **Preço sugerido:** R$ 300 a R$ 1.000 por tabela.

### C) Pacote "Transição 2027"
- A + B + uma reunião de 30 minutos. **Preço sugerido:** R$ 1.000 a R$ 3.000 por cliente.

---

## 3. Marca do escritório (grátis)

No `config.js`, preencha `escritorio` (nome, WhatsApp, site). O nome aparece na tela inicial, num botão de WhatsApp, em todo texto enviado e em todo PDF. Para vender versões com a marca de outros escritórios, peça ao Claude: *"crie uma versão do Reforma Contábil para o escritório X"*.

---

## 4. Mensagens prontas

**Para vender a assinatura (grupos de contadores, status, Instagram)**
> Reforma Tributária sem dor de cabeça: o Reforma Contábil calcula o preço novo com CBS/IBS, converte a tabela de preços inteira, apura o crédito do estoque com memória em PDF, acha o cClassTrib oficial e baixa uma planilha completa da reforma com um toque. Prazos e notícias oficiais atualizados sozinhos. R$ 19,90/mês, no celular: https://sergiodamota.github.io/reforma-facil/

**Para o contador oferecer o crédito do estoque ao cliente**
> Olá, [nome]! A partir de 2027 entra a CBS, e as empresas podem ter crédito sobre o estoque de 31/12/2026 — pode ser um valor alto, abatido em 12 meses. O prazo é 30/06/2027. Posso fazer o levantamento? Preciso da planilha do inventário (descrição, NCM e valor).

---

## 5. Cuidados
- A ferramenta é de apoio; quem assina é o contador. Alíquotas ficam só no `config.js`, e o robô avisa por e-mail quando a Receita muda números.
- Quem tem direito ao crédito do estoque é decisão do contador. Itens importados têm outra base.
- Nenhum dado de cliente vai para o GitHub: tudo fica no celular de quem usa.
