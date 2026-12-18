import { CATS, autoCateg } from "./categories.js";

const MODEL = "claude-sonnet-4-20250514";
const round = (n) => Math.round(n * 100) / 100;

const TOKEN_KEY = "adz-fin-app-token";

function appToken() {
  let t = "";
  try { t = localStorage.getItem(TOKEN_KEY) || ""; } catch { /* sem storage */ }
  if (!t) {
    t = (prompt("Digite o token do app (APP_TOKEN configurado na Vercel). Ele fica salvo neste navegador.") || "").trim();
    if (t) { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* sem espaço */ } }
  }
  return t;
}

export async function callClaude(body) {
  const token = appToken();
  if (!token) throw new Error("Token do app não informado.");
  const resp = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-app-token": token },
    body: JSON.stringify({ model: MODEL, ...body }),
  });
  if (resp.status === 401) {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* sem storage */ }
    throw new Error("Token do app inválido. Tente de novo e digite o token correto.");
  }
  if (!resp.ok) throw new Error(`A API respondeu ${resp.status}. Confira ANTHROPIC_API_KEY e APP_TOKEN no Vercel (ou rode com "vercel dev" localmente).`);
  const data = await resp.json();
  const text = data.content?.[0]?.text;
  if (!text) throw new Error("Claude não devolveu texto.");
  return text;
}

export async function parsePDF(base64, cardLabel, month) {
  const text = await callClaude({
    max_tokens: 16000,
    system: `Você é um parser de faturas de cartão de crédito brasileiro.
Categorias disponíveis: ${CATS.join(", ")}.

REGRAS ABSOLUTAS:
1. Retorne SOMENTE JSON válido, sem texto antes ou depois, sem markdown
2. Estrutura: {"transactions":[{"date":"DD/MM","desc":"nome","amount":0.00,"cat":"Categoria"}],"total":0.00,"parcelas":[{"desc":"Nome","amount":0.00,"parcela_atual":1,"total_parcelas":2}]}
3. amount SEMPRE positivo (número, não string). Ignore pagamentos e créditos
4. Sem parcelas: "parcelas":[]
5. Em mini fatura ou extrato resumido, extraia o que houver
6. Em parcelas: inclua TODAS as compras parceladas com parcela atual e total`,
    messages: [{ role: "user", content: [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } },
      { type: "text", text: `Extraia TODAS as transações desta fatura do cartão ${cardLabel} (${month}). Apenas o JSON.` },
    ] }],
  });
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error(`Resposta sem JSON válido: "${text.slice(0, 200)}"`);
  const parsed = JSON.parse(m[0]);
  const transactions = (parsed.transactions || []).filter((t) => t.amount > 0);
  return { transactions, parcelas: parsed.parcelas || [], total: parsed.total || round(transactions.reduce((a, t) => a + t.amount, 0)) };
}

// CSV local: sem API, sem timeout ─────────────────────────────────────────────

function splitParcela(raw) {
  const m = raw.match(/^(.+?)\s*(?:parcela\s*)?(\d{1,2})\/(\d{1,2})\s*(.*)$/i);
  if (m) {
    const pa = +m[2], pt = +m[3];
    if (pt > 1 && pa >= 1 && pa <= pt) return { desc: `${m[1]} ${m[4] || ""}`.replace(/[-–]\s*$/, "").trim(), pa, pt };
  }
  return { desc: raw, pa: null, pt: null };
}

function clean(desc) {
  return desc.replace(/\s{2,}[A-Z\s]{4,}\s+(BRA|IRL|USA|ARG|ESP|PRT)\s*$/i, "").replace(/\s{2,}/g, " ").trim();
}

function toDM(dateStr) {
  const p = dateStr.split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}` : dateStr;
}

const SKIP = ["controle de saldo", "pagamento efetuado", "iof compra", "pagamento recebido", "pagamento em"];

/** Itaú: data,lançamento,valor · Nubank: date,category,title,amount */
export function parseCSVText(text, rules = {}) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const header = (lines[0] || "").toLowerCase();
  const nubank = header.includes("title");
  const transactions = [];
  const parcelas = [];

  for (const line of lines.slice(1)) {
    const lower = line.toLowerCase();
    if (SKIP.some((s) => lower.includes(s))) continue;
    let dateStr, raw, amount;
    if (nubank) {
      const cols = line.split(",");
      dateStr = cols[0]; amount = parseFloat(cols[cols.length - 1]);
      raw = cols.slice(2, -1).join(",").replace(/^"|"$/g, "").trim();
    } else {
      const a = line.indexOf(","), b = line.lastIndexOf(",");
      if (a === -1 || a === b) continue;
      dateStr = line.slice(0, a).trim(); raw = line.slice(a + 1, b).trim(); amount = parseFloat(line.slice(b + 1));
    }
    if (isNaN(amount) || amount <= 0) continue;
    const { desc: d0, pa, pt } = splitParcela(raw);
    const desc = clean(d0);
    transactions.push({ date: toDM(dateStr), desc, amount, cat: autoCateg(desc, rules) });
    if (pa) parcelas.push({ desc, amount, parcela_atual: pa, total_parcelas: pt });
  }
  return { transactions, parcelas, total: round(transactions.reduce((a, t) => a + t.amount, 0)) };
}
