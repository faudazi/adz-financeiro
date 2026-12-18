import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, migrate, seedSet2026 } from "../src/lib/state.js";
import { budgetView, cashflow, cashNow, reconcile, projectInstallments, detectRecurring, goalProjection } from "../src/lib/engine.js";
import { importStatement, addTx, setAssigned, setCategory, settleEvent } from "../src/lib/actions.js";
import { parseCSVText } from "../src/lib/parse.js";
import { autoCateg } from "../src/lib/categories.js";

const TODAY = "2026-09-29";

function base() {
  let s = seedSet2026();
  s.planned = [];
  return s;
}

test("CSV Itaú: parcela é separada e cartão de crédito ignora pagamentos", () => {
  const csv = "data,lançamento,valor\n2026-09-06,AIRBNB 02/06,300.00\n2026-09-07,PADARIA X,25.50\n2026-09-08,PAGAMENTO EFETUADO,-500\n";
  const r = parseCSVText(csv);
  assert.equal(r.transactions.length, 2);
  assert.deepEqual(r.parcelas[0], { desc: "AIRBNB", amount: 300, parcela_atual: 2, total_parcelas: 6 });
  assert.equal(r.total, 325.5);
  assert.equal(r.transactions[1].cat, "Alimentação");
});

test("CSV Nubank: cabeçalho date,category,title,amount", () => {
  const r = parseCSVText("date,category,title,amount\n2026-09-10,transporte,Uber *Trip,23.90\n2026-09-11,x,Pagamento recebido,-100\n");
  assert.equal(r.transactions.length, 1);
  assert.equal(r.transactions[0].date, "10/09");
});

test("parcelas futuras projetam só a partir da fatura mais recente", () => {
  let s = base();
  const parsed = { transactions: [{ date: "06/10", desc: "AIRBNB", amount: 300, cat: "Viagem" }], parcelas: [{ desc: "AIRBNB", amount: 300, parcela_atual: 2, total_parcelas: 5 }] };
  s = importStatement(s, "itau", "2026-10", parsed, "a.csv");
  const p = projectInstallments(s);
  assert.deepEqual(p.map((x) => x.month), ["2026-11", "2026-12", "2027-01"]);
  s = importStatement(s, "itau", "2026-11", { transactions: [{ date: "06/11", desc: "AIRBNB", amount: 300, cat: "Viagem" }], parcelas: [{ desc: "AIRBNB", amount: 300, parcela_atual: 3, total_parcelas: 5 }] }, "b.csv");
  assert.deepEqual(projectInstallments(s).map((x) => x.month), ["2026-12", "2027-01"]);
});

test("conciliação: esperado, confirmado e novos", () => {
  let s = base();
  s = importStatement(s, "itau", "2026-10", { transactions: [{ date: "06/10", desc: "AIRBNB", amount: 300, cat: "Viagem" }, { date: "07/10", desc: "CURSO X", amount: 100, cat: "Outro" }], parcelas: [{ desc: "AIRBNB", amount: 300, parcela_atual: 1, total_parcelas: 4 }, { desc: "CURSO X", amount: 100, parcela_atual: 1, total_parcelas: 3 }] }, "a");
  s = importStatement(s, "itau", "2026-11", { transactions: [{ date: "06/11", desc: "AIRBNB", amount: 300, cat: "Viagem" }, { date: "09/11", desc: "RESTAURANTE NOVO", amount: 180, cat: "Alimentação" }], parcelas: [] }, "b");
  const r = reconcile(s, "itau", "2026-11");
  assert.equal(r.matched.length, 1);
  assert.equal(r.missing[0].desc, "CURSO X");
  assert.equal(r.novas.length, 1);
  assert.equal(r.novas[0].desc, "RESTAURANTE NOVO");
});

test("fluxo: saldo corre a partir do caixa inicial e fatura real substitui estimativa", () => {
  let s = seedSet2026();
  let cf = cashflow(s, "2026-10", "2026-12", TODAY);
  // 5.000 + 24.000 - 8.601,30 = 20.398,70
  assert.equal(cf[0].end, 20398.7);
  assert.equal(cf[1].end, 19498.7);
  s = importStatement(s, "nubank", "2026-10", { transactions: [{ date: "01/10", desc: "X", amount: 1000, cat: "Outro" }], parcelas: [] }, "n");
  cf = cashflow(s, "2026-10", "2026-10", TODAY);
  assert.equal(cf[0].end, 5000 + 24000 - 5400.8 - 1000);
});

test("confirmar previsão vira lançamento real e não duplica no fluxo", () => {
  let s = seedSet2026();
  const ev = cashflow(s, "2026-10", "2026-10", TODAY)[0].items.find((i) => i.desc.startsWith("Consultoria, 1ª"));
  const before = cashflow(s, "2026-10", "2026-10", TODAY)[0].end;
  s = settleEvent(s, ev);
  assert.equal(cashflow(s, "2026-10", "2026-10", TODAY)[0].end, before);
  assert.equal(s.planned.length, 5);
  assert.equal(cashNow(s, "2026-10-06"), 5000 + 12000);
});

test("orçamento base zero: RTA, designação, sobra rola e estouro consome RTA", () => {
  let s = emptyState("2026-10-01");
  s.opening = { date: "2026-09-30", value: 1000 };
  s.budgetStart = "2026-10";
  s = addTx(s, { date: "2026-10-05", desc: "Salário", amount: 500, cat: "Consultoria" });
  s = setAssigned(s, "2026-10", "Alimentação", 600);
  s = setAssigned(s, "2026-10", "Lazer", 200);
  s = addTx(s, { date: "2026-10-10", desc: "Mercado", amount: -450, cat: "Alimentação" });
  s = addTx(s, { date: "2026-10-11", desc: "Cinema", amount: -260, cat: "Lazer" });
  let b = budgetView(s, "2026-10");
  assert.equal(b.rta, 1000 + 500 - 800);
  assert.equal(b.rows.find((r) => r.cat === "Alimentação").available, 150);
  assert.equal(b.rows.find((r) => r.cat === "Lazer").available, -60);
  b = budgetView(s, "2026-11");
  assert.equal(b.rows.find((r) => r.cat === "Alimentação").carryIn, 150);
  assert.equal(b.rows.find((r) => r.cat === "Lazer").carryIn, 0);
  assert.equal(b.rta, 700 - 60);
});

test("aprendizado de categoria e detecção de recorrentes", () => {
  let s = base();
  for (const m of ["2026-08", "2026-09", "2026-10"]) {
    s = importStatement(s, "nubank", m, { transactions: [{ date: "01/" + m.slice(5), desc: "WELLHUB 123", amount: 469.9, cat: "Outro" }], parcelas: [] }, "n");
  }
  const rec = detectRecurring(s);
  assert.equal(rec[0].monthly, 469.9);
  const st = s.statements["nubank|2026-10"];
  s = setCategory(s, { stmt: "nubank|2026-10", id: st.transactions[0].id }, "Saúde");
  assert.ok(Object.values(s.statements).every((x) => x.transactions[0].cat === "Saúde"));
  assert.equal(autoCateg("WELLHUB 999", s.rules), "Saúde");
});

test("meta de intercâmbio usa caixa projetado", () => {
  const s = seedSet2026();
  const g = goalProjection(s, s.goals[0], TODAY);
  assert.ok(g.gap > 0 && g.gap < 40000);
});

test("migração v5 → v6 preserva faturas, lançamentos e caixa", () => {
  const v5 = { currentMonth: "2026-03", months: { "2026-03": { caixa: 25000, manual: [{ id: 1, desc: "Contas", amount: 17500, type: "saida", cat: "Fixo" }, { id: 2, desc: "Recebi", amount: 3000, type: "entrada", cat: "Fixo" }], cardsData: { itau: { fileName: "f.pdf", total: 114.33, transactions: [{ date: "06/09", desc: "X", amount: 114.33, cat: "Lazer" }] } } } }, fluxo: {} };
  const s = migrate(v5);
  assert.equal(s.version, 6);
  assert.equal(s.opening.value, 25000);
  assert.equal(s.tx.length, 2);
  assert.equal(s.tx.find((t) => t.desc === "Recebi").cat, "Renda");
  assert.equal(s.statements["itau|2026-03"].total, 114.33);
  assert.equal(cashNow(s, "2026-03-31"), 25000 - 17500 + 3000);
});

test("gastos críticos: agrupa por estabelecimento, separa parcelado e taxa", async () => {
  const { criticalSpending } = await import("../src/lib/engine.js");
  let s = base();
  const mk = (m, d) => ({ transactions: d, parcelas: d.filter((x) => x.par).map((x) => ({ desc: x.desc, amount: x.amount, parcela_atual: 2, total_parcelas: 6 })), total: 0 });
  for (const m of ["2026-08", "2026-09"]) {
    const tx = [
      { date: "01/" + m.slice(5), desc: "99app *99app", amount: 20, cat: "Transporte" },
      { date: "02/" + m.slice(5), desc: "99app *99app", amount: 30, cat: "Transporte" },
      { date: "03/" + m.slice(5), desc: "99app *99app", amount: 25, cat: "Transporte" },
      { date: "04/" + m.slice(5), desc: "99app *99app", amount: 22, cat: "Transporte" },
      { date: "05/" + m.slice(5), desc: "99app *99app", amount: 18, cat: "Transporte" },
      { date: "06/" + m.slice(5), desc: "99app *99app", amount: 35, cat: "Transporte" },
      { date: "07/" + m.slice(5), desc: "Figma", amount: 100, cat: "Assinaturas" },
      { date: "08/" + m.slice(5), desc: "LOJA EXEMPLO", amount: 200, cat: "Outro", par: true },
    ];
    s = importStatement(s, "itau", m, mk(m, tx), "x");
  }
  s = importStatement(s, "nubank", "2026-09", { transactions: [{ date: "09/09", desc: "Multa de atraso", amount: 58, cat: "Juros e taxas" }], parcelas: [], total: 58 }, "y");
  const r = criticalSpending(s);
  const by = Object.fromEntries(r.rows.map((x) => [x.name, x]));
  assert.equal(by["99 (corridas)"].kind, "frequente");
  assert.equal(by["99 (corridas)"].monthly, 150);
  assert.equal(by["Figma"].kind, "recorrente");
  assert.equal(by["Loja Exemplo"].kind, "comprometido");
  assert.equal(by["Juros e multas de atraso"].kind, "taxa");
  assert.equal(by["Juros e multas de atraso"].monthly, 58);
  assert.ok(r.commitmentsTotal > 0);
});

