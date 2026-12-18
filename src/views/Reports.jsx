import { useState } from "react";
import { MiniBars } from "../components/charts.jsx";
import { CatDot, Empty, Money, Page } from "../components/ui.jsx";
import { categoryMatrix, detectRecurring, topMerchants, activityMap } from "../lib/engine.js";
import { fmt, fmtCompact } from "../lib/format.js";
import { addMonths, monthLabel, monthRange } from "../lib/months.js";

export default function Reports({ s, month }) {
  const [span, setSpan] = useState(6);
  const months = monthRange(addMonths(month, -(span - 1)), month);
  const matrix = categoryMatrix(s, months);
  const act = activityMap(s);
  const totals = months.map((m) => Object.values(act[m] || {}).reduce((a, b) => a + b, 0));
  const max = Math.max(1, ...matrix.flatMap((r) => r.values));
  const merchants = topMerchants(s, months);
  const rec = detectRecurring(s);
  const recTotal = rec.reduce((a, r) => a + r.monthly, 0);
  const pj = months.map((m) => act[m]?.["PJ"] || 0);
  const income = months.map((m) => s.tx.filter((t) => t.amount > 0 && t.date.startsWith(m)).reduce((a, t) => a + t.amount, 0));

  return (
    <Page title="Relatórios" sub="Para onde o dinheiro foi, o que se repete e onde dá para cortar."
      actions={<div className="seg">{[3, 6, 12].map((n) => <button key={n} className={span === n ? "on" : ""} onClick={() => setSpan(n)}>{n} meses</button>)}</div>}>
      {matrix.length === 0 ? (
        <div className="card"><Empty title="Sem histórico neste período">Importe faturas de meses anteriores para ver tendências.</Empty></div>
      ) : (
        <>
          <div className="grid g3">
            <div className="card pad"><div className="label">Gasto por mês</div><div className="mt"><MiniBars values={totals} labels={months.map((m) => monthLabel(m))} /></div></div>
            <div className="card pad"><div className="label">Receita recebida por mês</div><div className="mt"><MiniBars values={income} labels={months.map((m) => monthLabel(m))} color="#16a34a" /></div></div>
            <div className="card pad"><div className="label">Empresa / PJ por mês</div><div className="mt"><MiniBars values={pj} labels={months.map((m) => monthLabel(m))} color="#FE5000" /></div></div>
          </div>

          <div className="card mt" style={{ overflowX: "auto" }}>
            <div className="card-h"><h3>Categoria por mês</h3></div>
            <table className="heat">
              <thead><tr><th>Categoria</th>{months.map((m) => <th key={m}>{monthLabel(m)}</th>)}<th>Total</th></tr></thead>
              <tbody>
                {matrix.map((r) => (
                  <tr key={r.cat}>
                    <td><span className="row"><CatDot cat={r.cat} />{r.cat}</span></td>
                    {r.values.map((v, i) => (
                      <td key={i} style={{ background: v ? `rgba(254,80,0,${0.05 + (v / max) * 0.3})` : undefined }}>{v ? fmtCompact(v) : "·"}</td>
                    ))}
                    <td><b>{fmt(r.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid g2 mt">
            <div className="card">
              <div className="card-h"><h3>Maiores estabelecimentos</h3></div>
              <div className="list">
                {merchants.map((m) => (
                  <div className="li" key={m.desc}><CatDot cat={m.cat} /><span className="grow">{m.desc}<span className="hint"> · {m.count}x</span></span><Money v={m.total} /></div>
                ))}
              </div>
            </div>
            <div className="card">
              <div className="card-h"><h3>Cobranças que se repetem</h3><span className="pill accent">{fmt(recTotal)}/mês</span></div>
              {rec.length === 0 && <Empty title="Nada recorrente detectado">Precisa de 2 ou mais faturas com o mesmo lançamento.</Empty>}
              <div className="list">
                {rec.map((r) => (
                  <div className="li" key={r.desc}>
                    <span className="grow">{r.desc}<span className="hint"> · {r.months} meses · {fmt(r.annual)}/ano</span></span>
                    <Money v={r.monthly} />
                  </div>
                ))}
              </div>
              <p className="hint pad">Candidatas a corte: o valor mensal se repete e já está dentro das faturas.</p>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
