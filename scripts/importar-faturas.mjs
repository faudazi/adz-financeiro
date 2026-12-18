// Lê faturas em PDF (Itaú e Nubank) com pdftotext e gera um JSON de importação para o app.
// Uso: node scripts/importar-faturas.mjs saida.json fatura1.pdf fatura2.pdf ...
// Requer `pdftotext` (brew install poppler). Os dados NÃO ficam neste repositório.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { autoCateg } from "../src/lib/categories.js";

const MONTHS = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
const num = (s) => parseFloat(s.replace(/\./g, "").replace(",", "."));
const round = (n) => Math.round(n * 100) / 100;
const text = (file, mode) => execFileSync("pdftotext", [mode, file, "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 50 << 20 });

const ITAU_CAT = { restaurante: "Alimentação", supermercado: "Alimentação", lazer: "Lazer", viagem: "Viagem", "vestuário": "Vestuário", vestuario: "Vestuário", "saúde": "Saúde", saude: "Saúde", transporte: "Transporte" };

const CITY_TAIL = /(SAO ?PAULO|SAOPAU\w*|SAOPA|SAOP|SAO|RIO DE ?JANEIRO)(BRA|BR)?$/i;

function pretty(raw) {
  return raw.replace(CITY_TAIL, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s{2,}/g, " ").trim();
}

function cat(desc, hint) {
  const c = autoCateg(desc);
  if (c !== "Outro") return c;
  return ITAU_CAT[hint] || "Outro";
}

/** PDFs de duas colunas: lê palavra por palavra (bbox) e monta cada lançamento a partir da data. */
function itauWords(file) {
  const xml = execFileSync("pdftotext", ["-bbox", file, "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 100 << 20 });
  const MONEY = /^-?[\d.]+,\d{2}$/;
  const txs = [];
  let phase = "before"; // before -> nac -> intl -> done
  for (const page of xml.split("<page ").slice(1)) {
    const words = [...page.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">([^<]*)<\/word>/g)]
      .map((m) => ({ x0: +m[1], y: +m[2], x1: +m[3], t: m[4].replace(/&amp;/g, "&") }));
    const rows = [];
    for (const w of words.sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
      const row = rows.find((r) => Math.abs(r.y - w.y) < 2.5);
      if (row) row.w.push(w); else rows.push({ y: w.y, w: [w] });
    }
    // funde fragmentos colados (o PDF quebra "113,00" em "11" + "3,00")
    for (const r of rows) {
      r.w.sort((a, b) => a.x0 - b.x0);
      r.w = r.w.reduce((acc, w) => {
        const last = acc.at(-1);
        if (last && w.x0 - last.x1 <= 1.2) { last.t += w.t; last.x1 = w.x1; } else acc.push({ ...w });
        return acc;
      }, []);
    }
    rows.sort((a, b) => a.y - b.y);
    const join = (ws) => ws.map((w) => w.t).join(" ");
    if (phase === "before" && rows.some((r) => /^Lançamentos:comprasesaques/.test(join(r.w).replace(/\s/g, "")))) phase = "nac";
    for (let ri = 0; ri < rows.length; ri++) {
      const flat = join(rows[ri].w).replace(/\s/g, "");
      if (phase === "nac" && /Lançamentosnocartão/.test(flat)) { phase = "wait-intl"; continue; }
      if (phase === "wait-intl" && /Lançamentosinternacionais/.test(flat)) { phase = "intl"; continue; }
      if (phase === "intl" && /Totallançamentosinter/.test(flat)) { phase = "done"; continue; }
      const iof = flat.match(/RepassedeIOFemR\$([\d.]+,\d{2})/);
      if (iof && phase === "intl") { txs.push({ date: txs.at(-1)?.date || "01/01", desc: "IOF internacional", amount: num(iof[1]), fee: true }); continue; }
      if (phase !== "nac" && phase !== "intl") continue;
      const ws = rows[ri].w;
      const starts = ws.map((w, i) => (/^\d{2}\/\d{2}$/.test(w.t) && ws[i + 1] && !MONEY.test(ws[i + 1].t) ? i : -1)).filter((i) => i >= 0);
      // uma data só conta como início de lançamento se houver valor monetário depois dela
      starts.forEach((si, k) => {
        const seg = ws.slice(si + 1, k + 1 < starts.length ? starts[k + 1] : ws.length);
        const mi = seg.findIndex((w) => MONEY.test(w.t));
        if (mi < 0) return;
        const body = seg.slice(0, mi);
        if (!body.length) return;
        let par = null;
        const last = body.at(-1);
        const pm = last.t.match(/^(.*?)(\d{2}\/\d{2})$/);
        let descTokens = body.map((w) => w.t);
        if (pm) { par = pm[2]; descTokens[descTokens.length - 1] = pm[1]; }
        const desc = descTokens.filter(Boolean).join(" ");
        let hint = "";
        if (phase === "nac") {
          const below = rows.slice(ri + 1, ri + 3).flatMap((r2) => r2.w).find((w) => Math.abs(w.x0 - body[0].x0) < 4);
          hint = (below?.t || "").toLowerCase();
        }
        txs.push({ date: ws[si].t, desc, amount: num(seg[mi].t), par, hint });
      });
    }
  }
  return txs;
}

function parseItau(file, columns = false) {
  const raw = text(file, "-raw");
  const due = raw.match(/Vencimento:\s*(\d{2})\/(\d{2})\/(\d{4})/);
  const month = `${due[3]}-${due[2]}`;
  const lines = raw.split("\n").map((l) => l.trim());
  const totalMatch = (text(file, "-raw").match(/Total\s*desta\s*fatura\s+([\d. ]+,\s?\d{2})/) || [])[1]?.replace(/\s/g, "");
  let transactions = [];
  const parcelas = [];
  let section = null;
  const TX = /^(\d{2}\/\d{2}) (.+?) ?(\d{2}\/\d{2})? (-?[\d.]+,\d{2})$/;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const flat = l.replace(/\s/g, "");
    if (/^Lançamentos:comprasesaques/.test(flat)) section = "nac";
    else if (/^Lançamentosnocartão/.test(flat)) section = null;
    else if (/^Lançamentosinternacionais/.test(flat)) section = "int";
    else if (/^Totaltransaçõesinter/.test(flat)) section = null;
    else if (/^Comprasparceladas-próximasfaturas/.test(flat)) section = null;
    else if (/^Pagamentosefetuados/.test(flat)) section = null;
    if (!section) {
      const iof = flat.match(/^RepassedeIOFemR\$([\d.]+,\d{2})/);
      if (iof) transactions.push({ date: transactions.at(-1)?.date || "01/01", desc: "IOF internacional", amount: num(iof[1]), cat: "Juros e taxas", fee: true });
      continue;
    }
    const m = l.match(TX);
    if (!m) continue;
    let [, date, desc, par, val] = m;
    const amount = num(val);
    const hintLine = lines[i + 1] || "";
    const hint = section === "nac" ? hintLine.split(" ")[0].toLowerCase() : "";
    desc = pretty(desc);
    if (!desc) continue;
    const t = { date, desc, amount, cat: cat(desc, hint) };
    if (amount < 0) t.credit = true;
    transactions.push(t);
    if (par) {
      const [pa, pt] = par.split("/").map(Number);
      if (pt > 1 && pa <= pt && amount > 0) parcelas.push({ desc, amount, parcela_atual: pa, total_parcelas: pt });
    }
  }
  if (columns) {
    transactions = [];
    parcelas.length = 0;
    for (const w of itauWords(file)) {
      if (/^(PAGAMENTO)/i.test(w.desc)) continue;
      const desc = w.fee ? w.desc : pretty(w.desc);
      const t = { date: w.date, desc, amount: w.amount, cat: w.fee ? "Juros e taxas" : cat(desc, w.hint) };
      if (w.fee) t.fee = true;
      if (w.amount < 0) t.credit = true;
      transactions.push(t);
      if (w.par) {
        const [pa, pt] = w.par.split("/").map(Number);
        if (pt > 1 && pa <= pt && w.amount > 0) parcelas.push({ desc, amount: w.amount, parcela_atual: pa, total_parcelas: pt });
      }
    }
  }
  const total = totalMatch ? num(totalMatch) : round(transactions.reduce((a, t) => a + t.amount, 0));
  const sum = round(transactions.reduce((a, t) => a + t.amount, 0));
  if (!columns && Math.abs(sum - total) > 0.05) return parseItau(file, true); // layout de duas colunas
  return { card: "itau", month, total, transactions, parcelas, sum, dueDay: Number(due[1]) };
}

function parseNubank(file) {
  const t = text(file, "-layout");
  const due = t.match(/Data de vencimento:\s*(\d{2}) ([A-Z]{3}) (\d{4})/);
  const month = `${due[3]}-${String(MONTHS[due[2]]).padStart(2, "0")}`;
  const total = num(t.match(/Total a pagar\s+R\$ ([\d.]+,\d{2})\s*\n\s*Pagamento mínimo/)?.[1] || t.match(/^\s+Total a pagar\s+R\$ ([\d.]+,\d{2})\s*$/m)[1]);
  const transactions = [];
  const parcelas = [];
  const re = /^\s+(\d{2}) ([A-Z]{3})\s+(?:•••• \d{4}\s+)?(.+?)\s{2,}(−?)R\$ ([\d.]+,\d{2})\s*$/;
  for (const l of t.split("\n")) {
    const m = l.match(re);
    if (!m) continue;
    const [, d, mon, name, neg, val] = m;
    if (/^Pagamento em|^Saldo em atraso|^Crédito de atraso|^Encerramento de dívida|^Juros de dívida encerrada/.test(name)) continue;
    let amount = num(val) * (neg ? -1 : 1);
    const date = `${d}/${String(MONTHS[mon]).padStart(2, "0")}`;
    const parc = name.match(/^(.*?) - Parcela (\d+)\/(\d+)$/);
    const desc = parc ? parc[1].trim() : name.replace(/^Dl\*/, "").trim();
    const fee = /^(IOF|Multa|Juros)/i.test(name);
    const tx = { date, desc, amount, cat: fee ? "Juros e taxas" : cat(desc, "") };
    if (fee) tx.fee = true;
    if (amount < 0) tx.credit = true;
    transactions.push(tx);
    if (parc && amount > 0) parcelas.push({ desc, amount, parcela_atual: Number(parc[2]), total_parcelas: Number(parc[3]) });
  }
  return { card: "nubank", month, total, transactions, parcelas, sum: round(transactions.reduce((a, x) => a + x.amount, 0)), dueDay: Number(due[1]) };
}

const [out, ...files] = process.argv.slice(2);
if (process.env.DEBUG_W) { for (const t of itauWords(files[0])) console.log(t.date, t.desc, t.amount, t.par || "", t.hint || ""); process.exit(0); }
if (!out || !files.length) { console.error("Uso: node scripts/importar-faturas.mjs saida.json fatura.pdf ..."); process.exit(1); }

const statements = {};
const cards = {};
for (const f of files) {
  const head = text(f, "-raw").slice(0, 3000);
  const st = /nubank|Nu Pagamentos/i.test(head) || /Nu Pagamentos/.test(text(f, "-raw")) ? parseNubank(f) : parseItau(f);
  const key = `${st.card}|${st.month}`;
  cards[st.card] = st.dueDay;
  statements[key] = {
    card: st.card, month: st.month, fileName: f.split("/").pop(), total: st.total, importedAt: Date.now(),
    transactions: st.transactions.map((x) => ({ id: randomUUID(), ...x })),
    parcelas: st.parcelas,
  };
  const diff = round(st.total - st.sum);
  console.log(`${key}  fatura ${st.total.toFixed(2)}  lançamentos ${st.sum.toFixed(2)}  (${st.transactions.length} itens, ${st.parcelas.length} parcelas)  diferença ${diff.toFixed(2)}`);
}
writeFileSync(out, JSON.stringify({ kind: "faturas", cards: Object.entries(cards).map(([id, dueDay]) => ({ id, dueDay })), statements }, null, 2));
console.log(`\nGerado: ${out}`);
