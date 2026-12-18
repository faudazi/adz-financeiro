import { descKey } from "./categories.js";
import { parseMoney, uid } from "./format.js";
import { stmtKey } from "./engine.js";
import { monthOf } from "./months.js";

export const addTx = (s, tx) => ({ ...s, tx: [...s.tx, { id: uid(), account: "conta", ...tx }] });
export const updateTx = (s, id, patch) => ({ ...s, tx: s.tx.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
export const deleteTx = (s, id) => ({ ...s, tx: s.tx.filter((t) => t.id !== id) });

/** Corrigir a categoria uma vez ensina o sistema (regra por descrição) e reclassifica os iguais. */
export function setCategory(s, ref, cat) {
  let desc = "";
  let next;
  if (ref.stmt) {
    const st = s.statements[ref.stmt];
    desc = st.transactions.find((t) => t.id === ref.id)?.desc || "";
    next = { ...s, statements: { ...s.statements, [ref.stmt]: { ...st, transactions: st.transactions.map((t) => (t.id === ref.id ? { ...t, cat } : t)) } } };
  } else {
    desc = s.tx.find((t) => t.id === ref.tx)?.desc || "";
    next = updateTx(s, ref.tx, { cat });
  }
  const k = descKey(desc);
  if (!k) return next;
  const statements = Object.fromEntries(Object.entries(next.statements).map(([key, st]) => [key, { ...st, transactions: st.transactions.map((t) => (descKey(t.desc) === k ? { ...t, cat } : t)) }]));
  return { ...next, statements, rules: { ...next.rules, [k]: cat } };
}

export const deleteStatementTx = (s, ref) => {
  const st = s.statements[ref.stmt];
  const transactions = st.transactions.filter((t) => t.id !== ref.id);
  const total = Math.round(transactions.reduce((a, t) => a + t.amount, 0) * 100) / 100;
  return { ...s, statements: { ...s.statements, [ref.stmt]: { ...st, transactions, total } } };
};

export function importStatement(s, card, month, parsed, fileName) {
  const transactions = parsed.transactions.map((t) => ({ id: uid(), date: t.date, desc: t.desc, amount: t.amount, cat: s.rules[descKey(t.desc)] || t.cat }));
  const total = parsed.total || Math.round(transactions.reduce((a, t) => a + t.amount, 0) * 100) / 100;
  const st = { card, month, fileName, total, transactions, parcelas: parsed.parcelas || [], importedAt: Date.now() };
  return { ...s, statements: { ...s.statements, [stmtKey(card, month)]: st } };
}

export function removeStatement(s, key) {
  const { [key]: _drop, ...rest } = s.statements;
  return { ...s, statements: rest };
}

export const setAssigned = (s, month, cat, value) => ({ ...s, budget: { ...s.budget, [month]: { ...(s.budget[month] || {}), [cat]: value } } });
export const setTarget = (s, cat, value) => ({ ...s, targets: { ...s.targets, [cat]: value } });
export const setBudgetMonth = (s, month, map) => ({ ...s, budget: { ...s.budget, [month]: map } });

export const addPlanned = (s, p) => ({ ...s, planned: [...s.planned, { id: uid(), ...p }] });
export const deletePlanned = (s, id) => ({ ...s, planned: s.planned.filter((p) => p.id !== id) });

export const addRecurring = (s, r) => ({ ...s, recurring: [...s.recurring, { id: uid(), end: null, ...r }] });
export const deleteRecurring = (s, id) => ({ ...s, recurring: s.recurring.filter((r) => r.id !== id) });

/** Confirma uma previsão: vira lançamento real e sai da lista de pendências. */
export function settleEvent(s, ev, { date, amount } = {}) {
  const tx = { id: uid(), account: "conta", date: date || ev.date, desc: ev.desc, amount: amount ?? ev.amount, cat: ev.cat === "Fatura" ? "Outro" : ev.cat };
  if (ev.kind === "recorrente") {
    return { ...s, tx: [...s.tx, tx], recurringDone: { ...s.recurringDone, [`${ev.recId}|${ev.month}`]: tx.id } };
  }
  if (ev.kind === "previsto") return { ...s, tx: [...s.tx, tx], planned: s.planned.filter((p) => p.id !== ev.id) };
  return s;
}

export const addGoal = (s, g) => ({ ...s, goals: [...s.goals, { id: uid(), saved: 0, items: [], ...g }] });
export const updateGoal = (s, id, patch) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) });
export const deleteGoal = (s, id) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) });

/** Registra um lançamento vindo do agente (linguagem natural). Data futura vira previsão. */
export function applyAgentEntry(s, e, today) {
  const value = parseMoney(e.valor);
  if (!(value > 0)) return { state: s, ok: false };
  const amount = e.tipo === "entrada" ? value : -value;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(e.data || "") ? e.data : today;
  const cat = e.tipo === "entrada" ? (["Consultoria", "Vendas", "Renda"].includes(e.cat) ? e.cat : "Renda") : e.cat || "Outro";
  const entry = { date, desc: e.desc || "Lançamento", amount, cat };
  return date > today && monthOf(date) >= monthOf(today)
    ? { state: addPlanned(s, entry), ok: true, planned: true }
    : { state: addTx(s, entry), ok: true, planned: false };
}

export const setCut = (s, name, pct) => ({ ...s, cuts: { ...s.cuts, [name]: pct } });

/** Importa faturas geradas por scripts/importar-faturas.mjs sem apagar o resto dos dados. */
export function mergeStatements(s, data) {
  const cards = s.cards.map((c) => ({ ...c, dueDay: data.cards?.find((x) => x.id === c.id)?.dueDay || c.dueDay }));
  return { ...s, cards, statements: { ...s.statements, ...data.statements } };
}
