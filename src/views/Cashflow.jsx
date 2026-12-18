import { useState } from "react";
import { CashflowChart } from "../components/charts.jsx";
import { CatSelect, Empty, Modal, Money, Page } from "../components/ui.jsx";
import { addPlanned, addRecurring, deletePlanned, deleteRecurring, settleEvent } from "../lib/actions.js";
import { cashflow, cardOf } from "../lib/engine.js";
import { fmt, parseMoney } from "../lib/format.js";
import { addMonths, fmtDate, monthLabel, monthOf } from "../lib/months.js";

const KIND = { real: "Real", fatura: "Fatura", parcela: "Parcela", recorrente: "Recorrente", previsto: "Previsto" };

function NewItem({ today, onSave, onClose }) {
  const [f, setF] = useState({ mode: "avulso", date: today, desc: "", amount: "", tipo: "saida", cat: "Fixo", day: Number(today.slice(8)), end: "" });
  const save = () => {
    const v = parseMoney(f.amount);
    if (!f.desc.trim() || !(v > 0)) return;
    onSave(f, v);
  };
  return (
    <Modal onClose={onClose}>
      <h2>Novo compromisso</h2>
      <div className="grid mt" style={{ gap: 10 }}>
        <div className="seg" style={{ width: "fit-content" }}>
          {[["avulso", "Avulso"], ["recorrente", "Recorrente mensal"]].map(([v, l]) => <button key={v} className={f.mode === v ? "on" : ""} onClick={() => setF({ ...f, mode: v })}>{l}</button>)}
        </div>
        <div className="seg" style={{ width: "fit-content" }}>
          {[["saida", "Conta a pagar"], ["entrada", "A receber"]].map(([v, l]) => <button key={v} className={f.tipo === v ? "on" : ""} onClick={() => setF({ ...f, tipo: v, cat: v === "entrada" ? "Consultoria" : "Fixo" })}>{l}</button>)}
        </div>
        <input className="input" placeholder="Descrição" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} />
        <div className="form">
          <input className="input grow" inputMode="decimal" placeholder="Valor" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          {f.mode === "avulso"
            ? <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            : <input className="input" type="number" min="1" max="31" style={{ width: 90 }} value={f.day} onChange={(e) => setF({ ...f, day: Number(e.target.value) })} title="Dia do mês" />}
          <CatSelect income={f.tipo === "entrada"} value={f.cat} onChange={(cat) => setF({ ...f, cat })} />
        </div>
        {f.mode === "recorrente" && <label className="hint">Termina em (opcional): <input className="input" type="month" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>}
      </div>
      <div className="row mt2" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" onClick={save}>Salvar</button>
      </div>
    </Modal>
  );
}

export default function Cashflow({ s, up, today, month, setMonth }) {
  const [open, setOpen] = useState(month);
  const [adding, setAdding] = useState(false);
  const start = monthOf(s.opening.date);
  const from = start > addMonths(month, -1) ? start : addMonths(month, -1);
  const months = cashflow(s, from, addMonths(from, 11), today);
  const shown = months.find((m) => m.month === open) || months[0];
  const lowest = months.reduce((a, m) => (m.end < a.end ? m : a), months[0]);
  const negative = months.find((m) => m.end < 0);

  function save(f, v) {
    const amount = f.tipo === "entrada" ? v : -v;
    if (f.mode === "avulso") up((st) => addPlanned(st, { date: f.date, desc: f.desc.trim(), amount, cat: f.cat }));
    else up((st) => addRecurring(st, { desc: f.desc.trim(), amount, cat: f.cat, day: f.day || 1, start: monthOf(today), end: f.end || null }));
    setAdding(false);
  }

  return (
    <Page title="Fluxo de caixa" sub={`Saldo parte de ${fmt(s.opening.value)} em ${fmtDate(s.opening.date)}. Faturas, parcelas, recorrentes e previstos entram sozinhos.`}
      actions={<button className="btn primary" onClick={() => setAdding(true)}>+ Compromisso</button>}>
      {adding && <NewItem today={today} onSave={save} onClose={() => setAdding(false)} />}

      {negative
        ? <div className="alert bad" style={{ marginBottom: 14 }}>Caixa projetado negativo em {monthLabel(negative.month, true)} ({fmt(negative.end)}). Antecipe recebimentos ou corte saídas.</div>
        : <div className="alert warn" style={{ marginBottom: 14, background: "var(--pos-soft)", color: "var(--pos)" }}>Menor saldo projetado: {fmt(lowest.end)} em {monthLabel(lowest.month, true)}.</div>}

      <div className="card pad"><CashflowChart months={months} current={month} /></div>

      <div className="chip-scroll mt">
        {months.map((m) => (
          <button key={m.month} className={`mcard ${open === m.month ? "on" : ""} ${m.month === month ? "cur" : ""}`} onClick={() => { setOpen(m.month); setMonth(m.month); }}>
            <div className="label">{monthLabel(m.month)}</div>
            <div className="row between mt" style={{ fontSize: 12 }}><span className="pos num">+{fmt(m.income)}</span><span className="neg num">−{fmt(m.outflow)}</span></div>
            <div className={`num ${m.end < 0 ? "neg" : ""}`} style={{ fontWeight: 700, marginTop: 6 }}>{fmt(m.end)}</div>
            <div className="hint">saldo final</div>
          </button>
        ))}
      </div>

      <div className="card mt">
        <div className="card-h"><h3>{monthLabel(shown.month, true)}</h3><span className="num muted">início {fmt(shown.start)} → fim {fmt(shown.end)}</span></div>
        {shown.items.length === 0 && <Empty title="Sem movimentos">Nada previsto para este mês.</Empty>}
        <div className="list">
          {shown.items.map((e) => (
            <div className="li" key={e.id}>
              <span className="d">{fmtDate(e.date)}</span>
              <span className="tag">{KIND[e.kind]}</span>
              {e.card && <span className="tag" style={{ color: cardOf(s, e.card)?.color }}>{cardOf(s, e.card)?.label.split(" ")[0]}</span>}
              <span className="grow">{e.desc}{e.overdue && <span className="pill warn" style={{ marginLeft: 8 }}>atrasado</span>}{e.note && <span className="hint"> · {e.note}</span>}</span>
              <Money v={e.amount} sign />
              <span className="num muted" style={{ width: 96, textAlign: "right", fontSize: 12 }}>{fmt(e.balance)}</span>
              {e.pending
                ? <button className="btn sm" onClick={() => up((st) => settleEvent(st, e))}>{e.amount > 0 ? "Recebi" : "Paguei"}</button>
                : <span style={{ width: 62 }} />}
              {e.kind === "previsto" && <button className="btn sm ghost" aria-label="Excluir" onClick={() => up((st) => deletePlanned(st, e.id))}>×</button>}
              {e.kind === "recorrente" && <button className="btn sm ghost" title="Encerrar recorrência" onClick={() => confirm(`Encerrar a recorrência "${e.desc}"?`) && up((st) => deleteRecurring(st, e.recId))}>×</button>}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}
