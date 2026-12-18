import { addMonths, lastDayOf, monthOf, todayISO } from "./months.js";
import { uid } from "./format.js";

export const STORAGE_KEY = "adz-fin-v6";
export const LEGACY_KEYS = ["adz-fin-v5", "adz-fin-v4"];
export const BACKUP_KEY = "adz-fin-backup";

export const DEFAULT_CARDS = [
  { id: "itau", label: "Itaú Uniclass", color: "#ef4444", dueDay: 8 },
  { id: "nubank", label: "Nubank", color: "#a855f7", dueDay: 5 },
];

/**
 * Modelo v6
 * - opening: saldo em conta numa data; tudo depois dela entra no caixa
 * - budgetStart: primeiro mês do orçamento base zero (YNAB)
 * - statements["card|YYYY-MM"]: fatura importada (mês = mês de vencimento)
 * - tx: lançamentos reais de conta (valor com sinal)
 * - planned: previsões avulsas; recurring: contas/receitas que se repetem
 */
export function emptyState(today = todayISO()) {
  const month = monthOf(today);
  return {
    version: 6,
    currentMonth: month,
    opening: { date: lastDayOf(addMonths(month, -1)), value: 0 },
    budgetStart: month,
    cards: DEFAULT_CARDS,
    statements: {},
    tx: [],
    planned: [],
    recurring: [],
    recurringDone: {},
    budget: {},
    targets: {},
    goals: [],
    rules: {},
    cuts: {},
  };
}

/** Números de 29/09/2026 informados no contexto do projeto. Datas de recebimento são hipóteses. */
/** Dados fictícios de demonstração (nenhum valor real). Carregados em Configurações, "Carregar dados de exemplo". */
export function seedSet2026() {
  const s = emptyState("2026-09-29");
  s.currentMonth = "2026-10";
  s.opening = { date: "2026-09-29", value: 5000 };
  s.budgetStart = "2026-10";
  const p = (date, desc, amount, extra = {}) => ({ id: uid(), date, desc, amount, cat: amount > 0 ? "Consultoria" : "Fatura", ...extra });
  s.planned = [
    p("2026-10-05", "Consultoria, 1ª parcela (líquido)", 12000, { note: "Exemplo. Data é hipótese." }),
    p("2026-10-25", "Consultoria, 2ª parcela (líquido)", 12000, { note: "Exemplo. Data é hipótese." }),
    p("2026-10-05", "Fatura Nubank", -3200.5, { forCard: "nubank", forMonth: "2026-10" }),
    p("2026-10-08", "Fatura Itaú", -5400.8, { forCard: "itau", forMonth: "2026-10" }),
    p("2026-11-08", "Fatura Itaú (só parcelas)", -900, { forCard: "itau", forMonth: "2026-11" }),
    p("2026-12-08", "Fatura Itaú (só parcelas)", -700, { forCard: "itau", forMonth: "2026-12" }),
  ];
  s.goals = [
    {
      id: uid(), name: "Intercâmbio, jan/2027", target: 40000, saved: 0, deadline: "2027-01",
      items: [
        { name: "Curso (valor de exemplo)", value: 20000 },
        { name: "Passagem", value: 5000 },
        { name: "Vida no exterior, 2 meses", value: 15000 },
      ],
    },
  ];
  return s;
}

// ── migração ────────────────────────────────────────────────────────────────

function reconstructParcelas(fluxo, cardId, month) {
  const next = addMonths(month, 1);
  return (fluxo?.[next] || [])
    .filter((f) => f.source === "parcela" && f.cardId === cardId)
    .map((f) => {
      const m = f.desc.match(/^(.*) - Parcela (\d+)\/(\d+)$/);
      return m ? { desc: m[1], amount: f.amount, parcela_atual: Number(m[2]) - 1, total_parcelas: Number(m[3]) } : null;
    })
    .filter(Boolean);
}

function migrateMonths(months, fluxo, currentMonth) {
  const s = emptyState();
  const keys = Object.keys(months).sort();
  s.currentMonth = currentMonth || keys[keys.length - 1] || s.currentMonth;
  for (const m of keys) {
    const md = months[m] || {};
    for (const [cardId, cd] of Object.entries(md.cardsData || {})) {
      if (!cd) continue;
      s.statements[`${cardId}|${m}`] = {
        card: cardId, month: m, fileName: cd.fileName || "importado",
        total: cd.total || 0, importedAt: Date.now(),
        transactions: (cd.transactions || []).map((t) => ({ id: uid(), date: t.date, desc: t.desc, amount: t.amount, cat: t.cat || "Outro" })),
        parcelas: cd.parcelas || reconstructParcelas(fluxo, cardId, m),
      };
    }
    for (const e of md.manual || []) {
      s.tx.push({
        id: uid(), date: `${m}-01`, desc: e.desc,
        amount: e.type === "entrada" ? e.amount : -e.amount,
        cat: e.type === "entrada" ? "Renda" : e.cat || "Outro",
        account: "conta",
      });
      if (e.fixo) s.recurring.push({ id: uid(), desc: e.desc, amount: e.type === "entrada" ? e.amount : -e.amount, cat: e.type === "entrada" ? "Renda" : e.cat || "Outro", day: 1, start: m, end: null });
    }
  }
  const first = keys.find((m) => Object.keys(months[m]?.cardsData || {}).length || (months[m]?.manual || []).length) || keys[0];
  if (first) {
    s.opening = { date: lastDayOf(addMonths(first, -1)), value: months[first]?.caixa || 0 };
    s.budgetStart = first;
  }
  return s;
}

export function migrate(raw) {
  if (!raw) return null;
  if (raw.version === 6) return { ...emptyState(), ...raw };
  if (raw.months) return migrateMonths(raw.months, raw.fluxo, raw.currentMonth); // v5
  if (raw.cardsData || raw.manual) { // v4: um único mês
    const m = monthOf(todayISO());
    return migrateMonths({ [m]: raw }, {}, m);
  }
  return null;
}

// ── persistência ────────────────────────────────────────────────────────────

function read(key) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch { return null; }
}

// Nomes antigos de categoria, trocados por nomes genéricos. Aplicado ao ler dados já salvos.
const RENAMED = [["Audazi/PJ", "PJ"], ["Vendas Audazi", "Vendas"]];
const renameCats = (obj) => JSON.parse(RENAMED.reduce((txt, [a, b]) => txt.split(`"${a}"`).join(`"${b}"`), JSON.stringify(obj)));

export function loadState() {
  const raw = read(STORAGE_KEY);
  const current = raw && renameCats(raw);
  if (current) return migrate(current);
  for (const key of LEGACY_KEYS) {
    const legacy = read(key);
    if (legacy) {
      try { localStorage.setItem(BACKUP_KEY, JSON.stringify({ key, at: Date.now(), data: legacy })); } catch { /* sem espaço */ }
      const migrated = migrate(legacy);
      if (migrated) return migrated;
    }
  }
  return null;
}

export function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* quota */ }
}

export function exportJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (parsed.kind === "faturas") return parsed;
  const s = migrate(parsed);
  if (!s) throw new Error("Arquivo não reconhecido como backup do ADZ Financeiro.");
  return s;
}
