import { test } from "node:test";
import assert from "node:assert/strict";
import { crc16, montarPixCopiaECola, normalizarChavePix } from "../calculos.js";
import { gerarParDeChaves, gerarLicenca, verificarLicenca } from "../licenca.js";

test("pix: CRC16-CCITT do valor de referência", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("pix: copia e cola com chave, valor, nome e cidade", () => {
  const pix = montarPixCopiaECola({ chave: "fulano@email.com", nome: "José da Silva Ção", cidade: "São Paulo", valor: 19.9 });
  assert.ok(pix.startsWith("000201"));
  assert.ok(pix.includes("0014br.gov.bcb.pix0116fulano@email.com"));
  assert.ok(pix.includes("540519.90"));
  assert.ok(pix.includes("5303986"));
  assert.ok(pix.includes("5917JOSE DA SILVA CAO"));
  assert.ok(pix.includes("6009SAO PAULO"));
  assert.ok(pix.includes("62070503***"));
  assert.equal(pix.slice(-4), crc16(pix.slice(0, -4)));
  assert.throws(() => montarPixCopiaECola({ chave: "", valor: 1 }));
});

test("licença: gera e confere; detecta vencida, adulterada e de outra chave", async () => {
  const { publica, privada } = await gerarParDeChaves();
  const codigo = await gerarLicenca({ nome: "Contabilidade Teste", validade: "2027-12-31" }, privada);
  assert.match(codigo, /^RF1\.[\w-]+\.[\w-]+$/);

  const ok = await verificarLicenca(codigo, publica, "2027-01-15");
  assert.deepEqual(ok, { ok: true, nome: "Contabilidade Teste", validade: "2027-12-31" });

  assert.equal((await verificarLicenca(codigo, publica, "2027-12-31")).ok, true);   // vale no último dia
  const vencida = await verificarLicenca(codigo, publica, "2028-01-01");
  assert.equal(vencida.ok, false);
  assert.match(vencida.motivo, /vencido/);

  const [p, dados, sig] = codigo.split(".");
  const falsoDados = Buffer.from(JSON.stringify({ n: "Pirata", v: "2099-12-31" })).toString("base64url");
  assert.equal((await verificarLicenca(`${p}.${falsoDados}.${sig}`, publica, "2027-01-01")).ok, false);

  const outra = await gerarParDeChaves();
  assert.equal((await verificarLicenca(codigo, outra.publica, "2027-01-01")).ok, false);
  assert.equal((await verificarLicenca("qualquer coisa", publica, "2027-01-01")).ok, false);
  assert.equal((await verificarLicenca(` ${codigo}\n`, publica, "2027-01-01")).ok, true);   // espaços colados juntos
});

test("pix: confere com o exemplo oficial do manual do Banco Central", () => {
  const corpo = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
  assert.equal(crc16(corpo), "1D3D");
});

test("chave Pix vai no formato que o banco procura", () => {
  assert.equal(normalizarChavePix("55984012993"), "+5555984012993");      // celular com DDD (não é CPF válido)
  assert.equal(normalizarChavePix("(55) 98401-2993"), "+5555984012993");
  assert.equal(normalizarChavePix("+55 55 98401-2993"), "+5555984012993");
  assert.equal(normalizarChavePix("5555984012993"), "+5555984012993");
  assert.equal(normalizarChavePix("529.982.247-25"), "52998224725");      // CPF válido
  assert.equal(normalizarChavePix("52998224725"), "52998224725");
  assert.equal(normalizarChavePix("11.222.333/0001-81"), "11222333000181"); // CNPJ
  assert.equal(normalizarChavePix(" Fulano@Email.com "), "fulano@email.com");
  assert.equal(normalizarChavePix("123E4567-E12B-12D1-A456-426655440000"), "123e4567-e12b-12d1-a456-426655440000");
  const pix = montarPixCopiaECola({ chave: "55984012993", valor: 19.9 });
  assert.ok(pix.includes("0014br.gov.bcb.pix0114+5555984012993"));
  assert.ok(pix.includes("5916REFORMA CONTABIL"));
  assert.equal(pix.slice(-4), crc16(pix.slice(0, -4)));
});
