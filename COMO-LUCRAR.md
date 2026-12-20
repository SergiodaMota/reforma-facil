# Como ganhar dinheiro com o Reforma Fácil

O app é grátis e aberto. O dinheiro vem do **serviço** que ele acelera e das **versões com a marca** de cada escritório. Os valores abaixo são sugestões de partida — ajuste à sua região e clientela.

---

## 1. Para o contador: 3 serviços para vender em jan–jun/2027

### A) Levantamento do crédito do estoque (o mais valioso)
- **O que é:** apurar o crédito presumido de CBS sobre o estoque de 31/12/2026 (9,25% sobre os itens com direito) e entregar a memória de cálculo.
- **Por que o cliente paga:** é dinheiro que ele perde se ninguém calcular. Um estoque de R$ 500 mil com direito gera **R$ 46.250** de crédito, usado em 12 parcelas.
- **Prazo:** apropriar até **30/06/2027** — use o prazo para criar urgência.
- **Como fazer no app:** cliente manda a planilha do inventário → cole em "Crédito do estoque" → marque os itens com direito → **PDF** (memória de cálculo) e **Copiar para Excel** (papel de trabalho).
- **Preço sugerido:** R$ 500 a R$ 2.000 por cliente, ou 3% a 5% do crédito apurado (com piso de R$ 500).

### B) Tabela de preços nova com CBS/IBS
- **O que é:** converter a tabela de preços inteira do cliente mantendo o mesmo valor líquido.
- **Como fazer no app:** cliente manda a lista (produto e preço) → "Lista de preços" → **Copiar para Excel** e devolva a planilha pronta, ou mande o **PDF**.
- **Preço sugerido:** R$ 300 a R$ 1.000 por tabela, conforme o tamanho.

### C) Pacote "Transição 2027"
- A + B + 1 reunião de 30 minutos explicando a mudança.
- **Preço sugerido:** R$ 1.000 a R$ 3.000 por cliente, ou acréscimo de R$ 150 a R$ 400 na mensalidade de jan a jun/2027.

**Conta rápida:** 20 clientes no pacote A + B, a R$ 800 cada = **R$ 16.000** em um semestre.

---

## 2. Coloque a marca do escritório (1 minuto, de graça)

No GitHub, abra o arquivo `config.js`, clique no lápis ✏️ e preencha:

```js
escritorio: {
  nome: "Contabilidade Exemplo",
  whatsapp: "11999998888",
  site: ""
}
```

Clique em **Commit changes**. Em 1–2 minutos, o app passa a mostrar:
- "por Contabilidade Exemplo" e um botão **Falar com Contabilidade Exemplo** na tela inicial;
- "Calculado por Contabilidade Exemplo · WhatsApp (11) 99999-8888" em **todo texto copiado ou enviado pelo WhatsApp**;
- "Elaborado por…" em **todo PDF**.

Cada vez que um cliente repassa um cálculo, o escritório é divulgado.

---

## 3. Mensagens prontas para enviar aos clientes

**Crédito do estoque**
> Olá, [nome]! A partir de 2027 entra a CBS, e as empresas podem ter direito a um crédito sobre o estoque de 31/12/2026 — pode ser um valor alto, abatido da CBS em 12 meses. O prazo para apropriar é 30/06/2027. Posso fazer o levantamento para vocês? Preciso só da planilha do inventário de 31/12 (descrição, NCM e valor).

**Tabela de preços**
> Olá, [nome]! Com a CBS em 2027, os preços passam a ter o tributo "por fora". Consigo converter sua tabela de preços inteira mantendo a mesma margem líquida e devolver em Excel. Me mande a lista com produto e preço atual.

**Divulgação do app (status do WhatsApp / Instagram)**
> Reforma Tributária: calcule o preço novo com CBS/IBS em segundos, grátis, direto no celular: https://sergiodamota.github.io/reforma-facil/

---

## 4. Vender versões para outros escritórios

Cada escritório quer o app com **o próprio nome e WhatsApp**. Para você, cada versão custa praticamente zero (GitHub Pages é grátis).

**Como criar uma versão nova:**
- **Mais fácil:** peça ao Claude: *"crie uma versão do Reforma Fácil para o escritório X, WhatsApp Y"*.
- **Manual:** no GitHub do repositório, **Settings → marque "Template repository"**. Depois, na página do repositório, **Use this template → Create a new repository** (público), com um nome como `reforma-facil-escritorio-x`. Edite o `config.js` com o nome e o WhatsApp, e ative o Pages (Settings → Pages → ramo "principal", pasta "/ (raiz)").

**Preço sugerido:**
- Implantação: R$ 300 a R$ 1.500 (inclui marca e publicação).
- Manutenção: R$ 50 a R$ 150 por mês — atualizar alíquotas (`config.js`) e a tabela cClassTrib quando mudarem.

**Conta rápida:** 10 escritórios × R$ 500 de implantação + R$ 80/mês = **R$ 5.000 + R$ 9.600 por ano**.

---

## 5. Cuidados

- **Confira antes de cobrar:** a ferramenta é de apoio; quem assina é o contador. Ao mudar alíquotas, edite só o `config.js`.
- **Quem tem direito ao crédito do estoque** é decisão do contador (o app não marca nada sozinho). Itens importados têm outra base de cálculo.
- **Nada de dados de clientes no GitHub:** o app guarda tudo só no celular de quem usa.
- A demanda é maior de **janeiro a junho de 2027**. Comece a oferecer agora.
