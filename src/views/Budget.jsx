import { useState } from "react";
import { Bar, CatDot, MonthNav, Page } from "../components/ui.jsx";
import { setAssigned, setBudgetMonth, setTarget } from "../lib/actions.js";
import { GROUPS } from "../lib/categories.js";
import { budgetView, cashflow } from "../lib/engine.js";
import { fmt, parseMoney } from "../lib/format.js";
import { addMonths, monthLabel } from "../lib/months.js";

function AmountInput({ value, onCommit, placeholder = "0,00" }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (value ? String(value).replace(".", ",") : "");
  const commit = () => {
    if (draft === null) return;
    const v = parseMoney(draft);
    onCommit(isNaN(v) ? 0 : Math.max(0, v));
    setDraft(null);
  };
  return (
    <input className="input plain" inputMode="decimal" placeholder={placeholder} value={shown}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.target.blur()} />
  );
}

export default function Budget({ s, up, today, month, setMonth }) {
  const bv = budgetView(s, month);
  const [open, setOpen] = useState(null);
  const planned = cashflow(s, month, month, today)[0].items.filter((i) => i.kind === "recorrente" || i.kind === "parcela" || i.kind === "previsto");

  const fundTargets = () => up((st) => {
    const map = { ...(st.budget[month] || {}) };
    for (const r of bv.rows) if (r.needed > 0) map[r.cat] = (map[r.cat] || 0) + r.needed;
    return setBudgetMonth(st, month, map);
  });
  const copyPrev = () => up((st) => setBudgetMonth(st, month, { ...(st.budget[addMonths(month, -1)] || {}) }));
  const assignedAll = bv.rows.reduce((a, r) => a + r.assigned, 0);
  const rtaTone = bv.rta < 0 ? "over" : bv.rta === 0 ? "zero" : "ok";
  const underfunded = bv.rows.reduce((a, r) => a + r.needed, 0);

  return (
    <Page title="Orçamento" sub="Base zero: cada real ganha um trabalho antes de ser gasto."
      actions={<MonthNav month={month} onChange={setMonth} />}>
      {bv.before ? (
        <div className="card pad">O orçamento começa em <b>{monthLabel(s.budgetStart, true)}</b>. Antes disso você vê só a atividade. Mude o início em Configurações.</div>
      ) : (
        <div className={`rta ${rtaTone}`}>
          <div>
            <div className="label">Pronto para designar</div>
            <div className={`big ${bv.rta < 0 ? "neg" : bv.rta > 0 ? "pos" : ""}`}>{fmt(bv.rta)}</div>
            <div className="hint">
              {bv.rta < 0 ? "Você designou mais do que tem. Tire de alguma categoria." : bv.rta === 0 ? "Tudo designado. Base zero." : "Dinheiro sem função. Distribua nas categorias."}
              {bv.income > 0 && ` · Recebido no mês: ${fmt(bv.income)}`}
            </div>
          </div>
          <div className="row wrap">
            <button className="btn" onClick={copyPrev}>Copiar mês anterior</button>
            <button className="btn primary" disabled={!underfunded} onClick={fundTargets}>{underfunded ? `Atender metas (${fmt(underfunded)})` : "Metas atendidas"}</button>
          </div>
        </div>
      )}

      <div className="card mt" style={{ overflow: "hidden" }}>
        <div className="brow head"><span>Categoria</span><span className="right">Meta mensal</span><span className="right">Designado</span><span className="right">Atividade</span><span className="right">Disponível</span></div>
        {GROUPS.map((g) => {
          const rows = bv.rows.filter((r) => g.cats.includes(r.cat));
          const tot = rows.reduce((a, r) => ({ assigned: a.assigned + r.assigned, activity: a.activity + r.activity, available: a.available + r.available }), { assigned: 0, activity: 0, available: 0 });
          return (
            <div key={g.name}>
              <div className="gh"><span>{g.name}</span><span className="num">{fmt(tot.assigned)} · {fmt(tot.activity)} · {fmt(tot.available)}</span></div>
              {rows.map((r) => {
                const cap = r.assigned + r.carryIn;
                const tone = r.available < 0 ? "over" : r.available === 0 ? "zero" : "ok";
                const commitments = planned.filter((p) => p.cat === r.cat).reduce((a, p) => a - p.amount, 0);
                return (
                  <div key={r.cat}>
                    <div className="brow">
                      <div>
                        <button className="row" style={{ background: "none", border: 0, padding: 0, fontWeight: 500 }} onClick={() => setOpen(open === r.cat ? null : r.cat)}>
                          <CatDot cat={r.cat} />{r.cat}
                        </button>
                        {cap > 0 && <div style={{ marginTop: 4, maxWidth: 220 }}><Bar pct={(r.activity / cap) * 100} color={r.available < 0 ? "var(--neg)" : "var(--text)"} /></div>}
                        {commitments > 0 && <div className="hint">previsto {fmt(commitments)} (recorrentes e parcelas)</div>}
                      </div>
                      <div className="right"><AmountInput value={r.target} placeholder="meta" onCommit={(v) => up((st) => setTarget(st, r.cat, v))} /></div>
                      <div className="right">{bv.before ? <span className="muted">n/d</span> : <AmountInput value={r.assigned} onCommit={(v) => up((st) => setAssigned(st, month, r.cat, v))} />}</div>
                      <div className="right num muted">{fmt(r.activity)}</div>
                      <div className="right"><span className={`avail ${tone}`}>{fmt(r.available)}</span>{r.needed > 0 && <div className="hint">falta {fmt(r.needed)}</div>}</div>
                    </div>
                    {open === r.cat && (
                      <div className="pad" style={{ background: "var(--bg-soft)", fontSize: 12 }} >
                        Sobra do mês anterior: <b>{fmt(r.carryIn)}</b> · Designado: <b>{fmt(r.assigned)}</b> − Atividade: <b>{fmt(r.activity)}</b> = Disponível <b>{fmt(r.available)}</b>.
                        Estouro não rola: ele reduz o "pronto para designar" do mês seguinte.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
        <div className="brow" style={{ background: "var(--bg-soft)", fontWeight: 600 }}>
          <span>Total</span><span />
          <span className="right num">{fmt(assignedAll)}</span><span className="right num">{fmt(bv.totals.activity)}</span><span className="right num">{fmt(bv.totals.available)}</span>
        </div>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>
        Atividade = gastos com competência no mês (fatura do cartão pelo mês de vencimento, mais saídas de conta). A meta mensal alimenta o botão "Atender metas".
      </p>
    </Page>
  );
}
