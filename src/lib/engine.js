import { CATS, INCOME_CATS, descKey, isIncomeCat } from "./categories.js";
import { addMonths, dayOn, monthDiff, monthOf, monthRange, stmtIso } from "./months.js";
import { merchantOf } from "./merchants.js";

export const stmtKey = (card, month) => `${card}|${month}`;
const round = (n) => Math.round(n * 100) / 100;
const sum = (arr, f = (x) => x) => round(arr.reduce((a, x) => a + f(x), 0));

export const cardOf = (state, id) => state.cards.find((c) => c.id === id);

function dueDate(state, card, month) {
  return dayOn(month, cardOf(state, card)?.dueDay || 10);
}

// ── lançamentos unificados ──────────────────────────────────────────────────

/** Todas as saídas (fatura + conta) como linhas positivas, na competência do mês. */
export function spendingRows(state) {
  const rows = [];
  for (const st of Object.values(state.statements)) {
    for (const t of st.transactions) {
      rows.push({
        key: `s:${st.card}|${st.month}|${t.id}`, kind: "card", card: st.card, month: st.month,
        iso: stmtIso(t.date, st.month), desc: t.desc, amount: t.amount, cat: t.cat,
        ref: { stmt: stmtKey(st.card, st.month), id: t.id },
      });
    }
  }
  for (const t of state.tx) {
    if (t.amount >= 0) continue;
    rows.push({
      key: `t:${t.id}`, kind: "cash", month: monthOf(t.date), iso: t.date, desc: t.desc,
      amount: -t.amount, cat: isIncomeCat(t.cat) ? "Outro" : t.cat, ref: { tx: t.id },
    });
  }
  return rows;
}

export function incomeRows(state) {
  return state.tx.filter((t) => t.amount > 0).map((t) => ({ key: `t:${t.id}`, kind: "cash", month: monthOf(t.date), iso: t.date, desc: t.desc, amount: t.amount, cat: t.cat, ref: { tx: t.id } }));
}

export function activityMap(state) {
  const map = {};
  for (const r of spendingRows(state)) {
    const m = (map[r.month] ||= {});
    m[r.cat] = round((m[r.cat] || 0) + r.amount);
  }
  return map;
}

// ── orçamento base zero (YNAB) ──────────────────────────────────────────────

/**
 * Cada real ganha um trabalho. RTA (Pronto para designar) = caixa inicial + receitas recebidas
 * − tudo que foi designado − estouros de meses anteriores. Sobra de envelope rola para o mês seguinte;
 * estouro não rola, ele consome o RTA do mês seguinte.
 */
export function budgetView(state, month) {
  const act = activityMap(state);
  const start = state.budgetStart;
  const open = state.opening.date;
  const rows = CATS.map((cat) => ({ cat, carryIn: 0, assigned: 0, activity: act[month]?.[cat] || 0, available: 0, target: state.targets[cat] || 0, needed: 0 }));
  const empty = { rta: 0, rows, before: true, totals: { assigned: 0, activity: sum(rows, (r) => r.activity), available: 0 }, income: 0 };
  if (month < start) return empty;

  const carry = Object.fromEntries(CATS.map((c) => [c, 0]));
  let rta = state.opening.value;
  let incomeMonth = 0;
  for (const k of monthRange(start, month)) {
    const income = sum(state.tx.filter((t) => t.amount > 0 && t.date > open && monthOf(t.date) === k), (t) => t.amount);
    if (k === month) incomeMonth = income;
    rta += income;
    for (const row of rows) {
      const assigned = state.budget[k]?.[row.cat] || 0;
      const activity = act[k]?.[row.cat] || 0;
      const available = round(carry[row.cat] + assigned - activity);
      rta -= assigned;
      if (k === month) {
        Object.assign(row, { carryIn: carry[row.cat], assigned, activity, available });
        row.needed = row.target ? Math.max(0, round(row.target - row.carryIn - assigned)) : 0;
      } else if (available < 0) {
        rta += available; // estouro consome o RTA seguinte
        carry[row.cat] = 0;
      } else {
        carry[row.cat] = available;
      }
    }
  }
  return {
    rta: round(rta), rows, before: false, income: incomeMonth,
    totals: { assigned: sum(rows, (r) => r.assigned), activity: sum(rows, (r) => r.activity), available: sum(rows, (r) => r.available) },
  };
}

// ── fluxo de caixa ──────────────────────────────────────────────────────────

/** Parcelas futuras: só a fatura mais recente de cada cartão projeta, para não duplicar. */
export function projectInstallments(state) {
  const out = [];
  for (const card of state.cards) {
    const sts = Object.values(state.statements).filter((s) => s.card === card.id).sort((a, b) => a.month.localeCompare(b.month));
    const last = sts[sts.length - 1];
    if (!last) continue;
    for (const p of last.parcelas || []) {
      for (let i = 1; i <= p.total_parcelas - p.parcela_atual; i++) {
        out.push({ card: card.id, month: addMonths(last.month, i), desc: p.desc, amount: p.amount, n: p.parcela_atual + i, total: p.total_parcelas });
      }
    }
  }
  return out;
}

export function cashEvents(state, horizonEnd, today) {
  const open = state.opening.date;
  const ev = [];
  const push = (e) => { if (e.date > open) ev.push({ ...e, overdue: !!e.pending && e.date < today }); };

  for (const t of state.tx) push({ id: t.id, date: t.date, desc: t.desc, amount: t.amount, cat: t.cat, kind: "real" });

  for (const st of Object.values(state.statements)) {
    push({ id: `f:${st.card}|${st.month}`, date: dueDate(state, st.card, st.month), desc: `Fatura ${cardOf(state, st.card)?.label || st.card}`, amount: -st.total, cat: "Fatura", kind: "fatura", card: st.card });
  }
  for (const p of projectInstallments(state)) {
    push({ id: `p:${p.card}|${p.month}|${p.desc}`, date: dueDate(state, p.card, p.month), desc: `${p.desc} (parcela ${p.n}/${p.total})`, amount: -p.amount, cat: "Parcela", kind: "parcela", card: p.card });
  }
  for (const r of state.recurring) {
    const from = monthOf(open) > r.start ? monthOf(open) : r.start;
    for (const m of monthRange(from, horizonEnd)) {
      if (r.end && m > r.end) break;
      if (state.recurringDone[`${r.id}|${m}`]) continue;
      push({ id: `r:${r.id}|${m}`, date: dayOn(m, r.day), desc: r.desc, amount: r.amount, cat: r.cat, kind: "recorrente", recId: r.id, month: m, pending: true });
    }
  }
  for (const p of state.planned) {
    if (p.forCard && state.statements[stmtKey(p.forCard, p.forMonth)]) continue; // fatura real substitui a estimativa
    push({ id: p.id, date: p.date, desc: p.desc, amount: p.amount, cat: p.cat, kind: "previsto", note: p.note, pending: true });
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

export function cashNow(state, today) {
  return round(state.opening.value + sum(state.tx.filter((t) => t.date > state.opening.date && t.date <= today), (t) => t.amount));
}

export function cashflow(state, fromMonth, toMonth, today) {
  const events = cashEvents(state, toMonth, today);
  const months = monthRange(fromMonth, toMonth).map((m) => ({ month: m, income: 0, outflow: 0, net: 0, start: 0, end: 0, items: [] }));
  let bal = state.opening.value;
  for (const e of events) if (monthOf(e.date) < fromMonth) bal += e.amount;
  let running = bal;
  for (const row of months) {
    row.start = round(running);
    for (const e of events) {
      if (monthOf(e.date) !== row.month) continue;
      running += e.amount;
      if (e.amount >= 0) row.income += e.amount; else row.outflow += -e.amount;
      row.items.push({ ...e, balance: round(running) });
    }
    row.income = round(row.income); row.outflow = round(row.outflow);
    row.net = round(row.income - row.outflow);
    row.end = round(running);
  }
  return months;
}

/** Simplifi "Spending Plan": receita − contas − metas = disponível para gastar. */
export function spendingPlan(state, month, today) {
  const cf = cashflow(state, month, month, today)[0];
  const items = cf.items;
  const income = sum(items.filter((i) => i.amount > 0), (i) => i.amount);
  const bills = sum(items.filter((i) => i.amount < 0 && i.kind !== "real"), (i) => -i.amount);
  const spent = sum(items.filter((i) => i.amount < 0 && i.kind === "real"), (i) => -i.amount);
  const goals = month < state.budgetStart ? 0 : sum(state.goals, (g) => goalMonthly(g, month)); // antes do início do orçamento não há reserva
  const available = round(income - bills - goals);
  return { income, bills, goals, spent, available, left: round(available - spent), cf };
}

// ── metas ───────────────────────────────────────────────────────────────────

export function goalMonthly(g, month) {
  const remaining = Math.max(0, g.target - (g.saved || 0));
  if (!remaining || !g.deadline) return 0;
  const left = Math.max(1, monthDiff(month, g.deadline) + 1);
  if (month > g.deadline) return 0;
  return round(remaining / left);
}

export function goalProjection(state, g, today) {
  const start = monthOf(state.opening.date);
  const end = g.deadline > start ? g.deadline : start;
  const cf = cashflow(state, start, end, today);
  const projected = cf[cf.length - 1]?.end ?? state.opening.value;
  const covered = (g.saved || 0) + Math.max(0, projected);
  return { projected, gap: Math.max(0, round(g.target - covered)), covered };
}

// ── relatórios ──────────────────────────────────────────────────────────────

export function categoryMatrix(state, months) {
  const act = activityMap(state);
  return CATS.map((cat) => {
    const values = months.map((m) => act[m]?.[cat] || 0);
    return { cat, values, total: round(values.reduce((a, b) => a + b, 0)) };
  }).filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
}

export function topMerchants(state, months, limit = 8) {
  const set = new Set(months);
  const by = {};
  for (const r of spendingRows(state)) {
    if (!set.has(r.month)) continue;
    const k = descKey(r.desc) || r.desc;
    const e = (by[k] ||= { desc: r.desc, total: 0, count: 0, cat: r.cat });
    e.total = round(e.total + r.amount); e.count++;
  }
  return Object.values(by).sort((a, b) => b.total - a.total).slice(0, limit);
}

/** Cobranças que se repetem em 2+ faturas com valor parecido (assinaturas, mensalidades). */
export function detectRecurring(state) {
  const groups = {};
  for (const r of spendingRows(state)) {
    const k = descKey(r.desc);
    if (!k) continue;
    (groups[k] ||= []).push(r);
  }
  const known = new Set(state.recurring.map((r) => descKey(r.desc)));
  const out = [];
  for (const [k, rows] of Object.entries(groups)) {
    const months = [...new Set(rows.map((r) => r.month))];
    if (months.length < 2 || known.has(k)) continue;
    const amounts = rows.map((r) => r.amount).sort((a, b) => a - b);
    const med = amounts[Math.floor(amounts.length / 2)];
    if (amounts.every((a) => Math.abs(a - med) <= med * 0.25)) {
      out.push({ desc: rows[0].desc, cat: rows[0].cat, monthly: round(med), months: months.length, annual: round(med * 12) });
    }
  }
  return out.sort((a, b) => b.monthly - a.monthly);
}

// ── conciliação (previsto × realizado) ──────────────────────────────────────

export function reconcile(state, card, month) {
  const st = state.statements[stmtKey(card, month)];
  if (!st) return null;
  const prev = Object.values(state.statements).filter((s) => s.card === card && s.month < month).sort((a, b) => b.month.localeCompare(a.month))[0];
  const expected = [];
  if (prev) {
    const diff = monthDiff(prev.month, month);
    for (const p of prev.parcelas || []) {
      if (p.total_parcelas - p.parcela_atual >= diff) expected.push({ desc: p.desc, amount: p.amount, n: p.parcela_atual + diff, total: p.total_parcelas });
    }
  }
  const used = new Set();
  const matched = []; const missing = [];
  for (const e of expected) {
    const k = descKey(e.desc);
    const hit = st.transactions.find((t) => !used.has(t.id) && descKey(t.desc) === k && Math.abs(t.amount - e.amount) <= Math.max(0.5, e.amount * 0.02));
    if (hit) { used.add(hit.id); matched.push({ ...e, actual: hit.amount }); } else missing.push(e);
  }
  const novas = st.transactions.filter((t) => !used.has(t.id)).sort((a, b) => b.amount - a.amount);
  const expectedTotal = sum(expected, (e) => e.amount);
  const novasTotal = sum(novas, (t) => t.amount);
  const change = prev && prev.total ? (st.total - prev.total) / prev.total : null;
  return { st, prev, expected, matched, missing, novas, expectedTotal, novasTotal, change };
}

// ── gastos críticos ─────────────────────────────────────────────────────────

/** Quanto do gasto cada tipo costuma permitir cortar (ponto de partida; o usuário ajusta). */
export const SUGGESTED_CUT = { taxa: 1, recorrente: 0.5, frequente: 0.3, pontual: 0.25, comprometido: 0, encerrado: 0, essencial: 0 };
export const KIND_LABEL = { taxa: "Juros e taxas", recorrente: "Recorrente", frequente: "Frequente", pontual: "Pontual", comprometido: "Parcelado", encerrado: "Parcela encerrada", essencial: "Essencial" };

/**
 * Agrupa as faturas por estabelecimento, mede a média mensal (por cartão, pelos meses que existem)
 * e classifica cada um: taxa, parcelado (já contratado), recorrente, frequente, pontual ou essencial.
 */
export function criticalSpending(state) {
  const stmts = Object.values(state.statements);
  const nMonths = {};
  for (const st of stmts) nMonths[st.card] = (nMonths[st.card] || 0) + 1;
  const months = [...new Set(stmts.map((s) => s.month))].sort();
  const groups = {};
  for (const st of stmts) {
    const parcelaKeys = new Set((st.parcelas || []).map((p) => `${descKey(p.desc)}|${p.amount.toFixed(2)}`));
    for (const t of st.transactions) {
      const mer = merchantOf(t.desc);
      const g = (groups[mer.name] ||= { name: mer.name, cats: {}, total: 0, monthly: 0, count: 0, committed: 0, byMonth: {}, amounts: [] });
      g.total += t.amount;
      g.monthly += t.amount / nMonths[st.card];
      if (t.amount > 0) g.count++;
      g.cats[t.cat] = (g.cats[t.cat] || 0) + t.amount;
      g.byMonth[st.month] = (g.byMonth[st.month] || 0) + t.amount;
      if (t.amount > 0) g.amounts.push(t.amount);
      if (parcelaKeys.has(`${descKey(t.desc)}|${t.amount.toFixed(2)}`)) g.committed += t.amount;
    }
  }
  const future = projectInstallments(state);
  const stillPaying = new Set(future.map((p) => merchantOf(p.desc).name));
  const rows = Object.values(groups).filter((g) => g.total > 0).map((g) => {
    const cat = Object.entries(g.cats).sort((a, b) => b[1] - a[1])[0][0];
    const monthsSeen = Object.keys(g.byMonth).length;
    const perMonth = g.count / Math.max(1, months.length);
    const sorted = [...g.amounts].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] || 0;
    const steady = monthsSeen >= 2 && sorted.filter((a) => Math.abs(a - med) <= med * 0.3).length >= monthsSeen;
    let kind = "pontual";
    if (cat === "Juros e taxas") kind = "taxa";
    else if (cat === "Casa" || cat === "Fixo") kind = "essencial";
    else if (g.committed / g.total >= 0.7) kind = stillPaying.has(g.name) ? "comprometido" : "encerrado";
    else if (steady && perMonth <= 3) kind = "recorrente";
    else if (perMonth >= 5) kind = "frequente";
    const monthly = round(g.monthly);
    return { name: g.name, cat, kind, total: round(g.total), monthly, count: g.count, perMonth: round(perMonth), byMonth: g.byMonth, suggested: SUGGESTED_CUT[kind], potential: round(monthly * SUGGESTED_CUT[kind]) };
  }).sort((a, b) => b.monthly - a.monthly);

  const monthlyTotal = round(rows.reduce((a, r) => a + r.monthly, 0));
  const byKind = {};
  for (const r of rows) byKind[r.kind] = round((byKind[r.kind] || 0) + r.monthly);
  const remaining = {};
  for (const p of future) {
    const name = merchantOf(p.desc).name;
    const e = (remaining[name] ||= { name, total: 0, left: 0, lastMonth: p.month, byMonth: {} });
    e.total = round(e.total + p.amount);
    e.byMonth[p.month] = round((e.byMonth[p.month] || 0) + p.amount);
    if (p.month > e.lastMonth) e.lastMonth = p.month;
  }
  for (const e of Object.values(remaining)) { e.left = Object.keys(e.byMonth).length; e.monthly = Math.max(...Object.values(e.byMonth)); }
  const commitments = Object.values(remaining).sort((a, b) => b.total - a.total);
  const commitmentsByMonth = {};
  for (const p of future) commitmentsByMonth[p.month] = round((commitmentsByMonth[p.month] || 0) + p.amount);
  return { months, rows, monthlyTotal, byKind, commitments, commitmentsByMonth, commitmentsTotal: round(future.reduce((a, p) => a + p.amount, 0)) };
}

// ── alertas do dashboard ────────────────────────────────────────────────────

export function alerts(state, today) {
  const out = [];
  const cur = monthOf(today);
  const cf = cashflow(state, monthOf(state.opening.date), addMonths(cur, 6), today);
  const neg = cf.find((m) => m.end < 0 && m.month >= cur);
  if (neg) out.push({ level: "bad", text: `O caixa projetado fica negativo em ${neg.month} (${neg.end.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`, go: "fluxo" });
  const soon = cashEvents(state, addMonths(cur, 1), today).filter((e) => e.amount < 0 && e.kind === "fatura" && e.date >= today && e.date <= addDays(today, 7));
  for (const f of soon) out.push({ level: "warn", text: `${f.desc} vence em ${f.date.slice(8)}/${f.date.slice(5, 7)}.`, go: "fluxo" });
  const overdue = cashEvents(state, cur, today).filter((e) => e.overdue);
  if (overdue.length) out.push({ level: "warn", text: `${overdue.length} previsão(ões) passaram da data sem confirmação.`, go: "fluxo" });
  const bv = budgetView(state, cur);
  const over = bv.rows.filter((r) => r.available < 0);
  if (over.length) out.push({ level: "bad", text: `Estouro em ${over.map((r) => r.cat).join(", ")} neste mês.`, go: "orcamento" });
  if (!bv.before && bv.rta < 0) out.push({ level: "bad", text: "Você designou mais do que tem. RTA negativo.", go: "orcamento" });
  return out;
}

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export { INCOME_CATS };
