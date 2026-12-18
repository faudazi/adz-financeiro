import { useState } from "react";
import { Bar, Empty, Money, Page } from "../components/ui.jsx";
import { addGoal, deleteGoal, updateGoal } from "../lib/actions.js";
import { goalMonthly, goalProjection } from "../lib/engine.js";
import { fmt, parseMoney } from "../lib/format.js";
import { monthLabel } from "../lib/months.js";

export default function Goals({ s, up, today, month }) {
  const [f, setF] = useState({ name: "", target: "", deadline: "" });
  const add = () => {
    const target = parseMoney(f.target);
    if (!f.name.trim() || !(target > 0) || !f.deadline) return;
    up((st) => addGoal(st, { name: f.name.trim(), target, deadline: f.deadline }));
    setF({ name: "", target: "", deadline: "" });
  };
  const contribute = (g) => {
    const v = parseMoney(prompt(`Quanto você guardou para "${g.name}"?`) || "");
    if (v > 0) up((st) => updateGoal(st, g.id, { saved: (g.saved || 0) + v }));
  };

  return (
    <Page title="Metas" sub="Quanto reservar por mês e quanto falta, considerando o caixa projetado.">
      {s.goals.length === 0 && <div className="card"><Empty title="Nenhuma meta">Crie a primeira abaixo. Ex.: Intercâmbio, jan/2027.</Empty></div>}
      <div className="grid">
        {s.goals.map((g) => {
          const proj = goalProjection(s, g, today);
          const pct = ((g.saved || 0) / g.target) * 100;
          const itemsTotal = (g.items || []).reduce((a, i) => a + i.value, 0);
          return (
            <div className="card" key={g.id}>
              <div className="card-h">
                <h3>{g.name}</h3>
                <div className="row">
                  <button className="btn sm" onClick={() => contribute(g)}>+ Guardei</button>
                  <button className="btn sm ghost" aria-label="Excluir meta" onClick={() => confirm(`Excluir a meta "${g.name}"?`) && up((st) => deleteGoal(st, g.id))}>×</button>
                </div>
              </div>
              <div className="pad">
                <div className="row between"><span className="big" style={{ margin: 0 }}>{fmt(g.saved || 0)}</span><span className="muted num">meta {fmt(g.target)} · até {monthLabel(g.deadline, true)}</span></div>
                <div style={{ margin: "12px 0" }}><Bar pct={pct} color="var(--accent)" /></div>
                <div className="grid g3" style={{ fontSize: 13 }}>
                  <div><div className="label">Reservar por mês</div><Money v={goalMonthly(g, month)} /></div>
                  <div><div className="label">Caixa projetado no prazo</div><span className={`num ${proj.projected < 0 ? "neg" : ""}`}>{fmt(proj.projected)}</span></div>
                  <div><div className="label">Ainda falta</div><span className={`num ${proj.gap > 0 ? "neg" : "pos"}`}>{fmt(proj.gap)}</span></div>
                </div>
                <p className="hint" style={{ marginTop: 10 }}>Hipótese: o caixa projetado até o prazo (já com faturas, parcelas e recebíveis) fica disponível para a meta, somado ao que você já guardou.</p>
                {g.items?.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="label">Composição</div>
                    {g.items.map((it, i) => (
                      <div key={i} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}><span>{it.name}</span><Money v={it.value} /></div>
                    ))}
                    {itemsTotal !== g.target && <div className="hint warn">A soma dos itens ({fmt(itemsTotal)}) difere da meta ({fmt(g.target)}).</div>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card pad mt">
        <div className="label" style={{ marginBottom: 10 }}>Nova meta</div>
        <div className="form">
          <input className="input grow" placeholder="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className="input" style={{ width: 130 }} inputMode="decimal" placeholder="Valor" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} />
          <input className="input" type="month" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} />
          <button className="btn primary" onClick={add}>Criar</button>
        </div>
      </div>
    </Page>
  );
}
