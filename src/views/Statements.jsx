import { useRef, useState } from "react";
import { Bar, CatDot, Empty, Modal, Money, MonthNav, Page, Stat } from "../components/ui.jsx";
import { importStatement, removeStatement } from "../lib/actions.js";
import { CAT_COLORS } from "../lib/categories.js";
import { reconcile, stmtKey } from "../lib/engine.js";
import { fmt } from "../lib/format.js";
import { monthLabel } from "../lib/months.js";
import { parseCSVText, parsePDF } from "../lib/parse.js";

function Section({ title, tone, items, render }) {
  if (!items.length) return null;
  return (
    <div className="mt">
      <div className={`label ${tone}`}>{title} ({items.length})</div>
      {items.map((it, i) => <div key={i} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>{render(it)}</div>)}
    </div>
  );
}

function Reconciliation({ s, card, month, onClose }) {
  const r = reconcile(s, card, month);
  if (!r) return null;
  const c = s.cards.find((x) => x.id === card);
  return (
    <Modal onClose={onClose}>
      <h2>Conciliação · {c?.label} · {monthLabel(month, true)}</h2>
      <p className="hint" style={{ marginBottom: 12 }}>
        {r.prev ? `Compara o que a fatura de ${monthLabel(r.prev.month, true)} já previa (parcelas) com o que veio de fato.` : "Sem fatura anterior deste cartão, então não há previsão para comparar."}
      </p>
      <div className="grid g3">
        <div className="card pad"><div className="label">Previsto</div><div className="big"><Money v={r.expectedTotal} /></div></div>
        <div className="card pad"><div className="label">Fatura</div><div className="big"><Money v={r.st.total} /></div></div>
        <div className="card pad"><div className="label">Novo (não previsto)</div><div className="big"><Money v={r.novasTotal} /></div></div>
      </div>
      {r.change !== null && Math.abs(r.change) >= 0.2 && (
        <div className={`alert ${r.change > 0 ? "bad" : "warn"} mt`}>
          Divergência: a fatura {r.change > 0 ? "subiu" : "caiu"} {Math.abs(Math.round(r.change * 100))}% contra {monthLabel(r.prev.month, true)}.
        </div>
      )}
      <Section title="Confirmadas" tone="pos" items={r.matched} render={(e) => (<><span>{e.desc} <span className="muted">{e.n}/{e.total}</span></span><Money v={e.actual} /></>)} />
      <Section title="Previstas que não vieram" tone="warn" items={r.missing} render={(e) => (<><span>{e.desc} <span className="muted">{e.n}/{e.total}</span></span><Money v={e.amount} /></>)} />
      <Section title="Gastos novos" tone="neg" items={r.novas.slice(0, 15)} render={(t) => (<><span>{t.desc}</span><Money v={t.amount} /></>)} />
      {r.novas.length > 15 && <div className="hint">e mais {r.novas.length - 15} itens menores</div>}
      <button className="btn primary mt2" style={{ width: "100%" }} onClick={onClose}>Fechar</button>
    </Modal>
  );
}

export default function Statements({ s, up, month, setMonth }) {
  const [card, setCard] = useState(s.cards[0]?.id);
  const [busy, setBusy] = useState(false);
  const [recon, setRecon] = useState(null);
  const pdfRef = useRef(null);
  const csvRef = useRef(null);
  const key = stmtKey(card, month);
  const st = s.statements[key];
  const cardInfo = s.cards.find((c) => c.id === card);

  function finish(parsed, fileName) {
    if (!parsed.transactions.length) { alert("Nenhuma transação encontrada. Se for PDF, tente o CSV exportado pelo app."); setBusy(false); return; }
    if (st && !confirm(`Já existe uma fatura de ${cardInfo.label} em ${monthLabel(month, true)}. Substituir?`)) { setBusy(false); return; }
    up((x) => importStatement(x, card, month, parsed, fileName));
    setBusy(false);
    setRecon({ card, month });
  }

  function handleFile(file) {
    if (!file) return;
    setBusy(true);
    const reader = new FileReader();
    if (file.name.toLowerCase().endsWith(".csv")) {
      reader.onload = () => { try { finish(parseCSVText(reader.result, s.rules), file.name); } catch (e) { alert(`Erro ao ler CSV: ${e.message}`); setBusy(false); } };
      reader.readAsText(file, "UTF-8");
    } else {
      reader.onload = async () => {
        try { finish(await parsePDF(reader.result.split(",")[1], cardInfo.label, monthLabel(month, true)), file.name); }
        catch (e) { alert(`Erro ao ler a fatura:\n\n${e.message}`); setBusy(false); }
      };
      reader.readAsDataURL(file);
    }
  }

  const byCat = {};
  (st?.transactions || []).forEach((t) => { byCat[t.cat] = (byCat[t.cat] || 0) + t.amount; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  return (
    <Page title="Faturas" sub="A fatura pertence ao mês de vencimento. Suba em CSV (sem limite) ou PDF (lido pelo Claude)."
      actions={<MonthNav month={month} onChange={setMonth} />}>
      {recon && <Reconciliation s={s} {...recon} onClose={() => setRecon(null)} />}

      <div className="grid g2">
        {s.cards.map((c) => {
          const has = s.statements[stmtKey(c.id, month)];
          return (
            <button key={c.id} className="card pad" style={{ textAlign: "left", borderColor: card === c.id ? c.color : undefined, borderWidth: card === c.id ? 2 : 1 }} onClick={() => setCard(c.id)}>
              <div className="label">Cartão · vence dia {c.dueDay}</div>
              <div style={{ fontWeight: 700, fontSize: 16, color: c.color, marginTop: 4 }}>{c.label}</div>
              <div className="hint">{has ? `${fmt(has.total)} · ${has.transactions.length} itens` : "sem fatura neste mês"}</div>
            </button>
          );
        })}
      </div>

      {busy && <div className="card mt empty"><div className="spin" /><b>Lendo fatura</b>Identificando transações e parcelas futuras.</div>}

      {!st && !busy && (
        <div className="card mt pad">
          <div className="grid g2">
            <div className="drop" onClick={() => csvRef.current?.click()}><b>CSV</b><div className="hint">Exportado do app ou site (Itaú ou Nubank). Leitura local, instantânea.</div></div>
            <div className="drop" onClick={() => pdfRef.current?.click()}><b>PDF</b><div className="hint">Mini fatura ou fatura simples. Lida pelo Claude (pode demorar).</div></div>
          </div>
          <input ref={csvRef} type="file" accept=".csv" hidden onChange={(e) => { handleFile(e.target.files[0]); e.target.value = ""; }} />
          <input ref={pdfRef} type="file" accept=".pdf" hidden onChange={(e) => { handleFile(e.target.files[0]); e.target.value = ""; }} />
        </div>
      )}

      {st && !busy && (
        <>
          <div className="grid g4 mt">
            <Stat label="Total da fatura"><Money v={st.total} /></Stat>
            <Stat label="Transações">{st.transactions.length}</Stat>
            <Stat label="Parcelas ativas" hint="projetadas nos meses seguintes">{st.parcelas?.length || 0}</Stat>
            <Stat label="Empresa / PJ"><Money v={byCat["PJ"] || 0} /></Stat>
          </div>
          <div className="row wrap mt">
            <button className="btn" onClick={() => setRecon({ card, month })}>Conciliar</button>
            <button className="btn danger" onClick={() => { if (confirm("Remover esta fatura?")) up((x) => removeStatement(x, key)); }}>Trocar / remover</button>
            <span className="muted" style={{ fontSize: 12 }}>{st.fileName}</span>
          </div>
          <div className="card mt pad grid" style={{ gap: 10 }}>
            <div className="label">Por categoria (edite a categoria na aba Transações)</div>
            {cats.map(([c, v]) => (
              <div key={c} className="row"><span className="row" style={{ width: 130 }}><CatDot cat={c} />{c}</span><div className="grow"><Bar pct={(v / cats[0][1]) * 100} color={CAT_COLORS[c]} /></div><Money v={v} /></div>
            ))}
          </div>
        </>
      )}
      {!st && !busy && Object.keys(s.statements).length === 0 && <Empty title="Nenhuma fatura ainda" />}
    </Page>
  );
}
