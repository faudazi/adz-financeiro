import { useRef, useState } from "react";
import { Page } from "../components/ui.jsx";
import { mergeStatements } from "../lib/actions.js";
import { exportJSON, importJSON, seedSet2026, emptyState } from "../lib/state.js";
import { fmt, parseMoney, uid } from "../lib/format.js";
import { addMonths, lastDayOf, monthLabel } from "../lib/months.js";

export default function Settings({ s, up, replace, today }) {
  const [cash, setCash] = useState(String(s.opening.value).replace(".", ","));
  const [date, setDate] = useState(s.opening.date);
  const [card, setCard] = useState({ label: "", dueDay: 10 });
  const file = useRef(null);

  const saveOpening = () => {
    const v = parseMoney(cash);
    if (isNaN(v) || !date) return;
    up((st) => ({ ...st, opening: { date, value: v } }));
  };

  function download() {
    const blob = new Blob([exportJSON(s)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `adz-financeiro-${today}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function restore(f) {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const next = importJSON(r.result);
        if (next.kind === "faturas") {
          const n = Object.keys(next.statements).length;
          if (confirm(`Importar ${n} faturas? Os dados atuais são mantidos e faturas do mesmo cartão e mês são substituídas.`)) up((st) => mergeStatements(st, next));
        } else if (confirm("Substituir todos os dados atuais por este backup?")) replace(next);
      } catch (e) { alert(e.message); }
    };
    r.readAsText(f);
  }

  const palette = ["#ef4444", "#a855f7", "#0ea5e9", "#f59e0b", "#22c55e", "#ec4899"];

  return (
    <Page title="Configurações" sub="Caixa inicial, cartões e backup do histórico.">
      <div className="card pad">
        <div className="label">Caixa inicial</div>
        <p className="hint">Saldo em conta numa data. Tudo que acontece depois dela entra no caixa e no fluxo.</p>
        <div className="form mt">
          <input className="input" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="Saldo" />
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn primary" onClick={saveOpening}>Salvar</button>
        </div>
      </div>

      <div className="card pad mt">
        <div className="label">Início do orçamento</div>
        <p className="hint">Primeiro mês do orçamento base zero. Hoje: {monthLabel(s.budgetStart, true)}.</p>
        <div className="form mt">
          <input className="input" type="month" value={s.budgetStart} onChange={(e) => e.target.value && up((st) => ({ ...st, budgetStart: e.target.value }))} />
          <button className="btn" onClick={() => up((st) => ({ ...st, budgetStart: addMonths(st.opening.date.slice(0, 7), st.opening.date.slice(8) > "20" ? 1 : 0) }))}>Sugerir a partir do caixa</button>
        </div>
      </div>

      <div className="card mt">
        <div className="card-h"><h3>Cartões</h3></div>
        <div className="list">
          {s.cards.map((c) => (
            <div className="li" key={c.id}>
              <i className="dot" style={{ background: c.color }} />
              <input className="input grow" value={c.label} onChange={(e) => up((st) => ({ ...st, cards: st.cards.map((x) => (x.id === c.id ? { ...x, label: e.target.value } : x)) }))} />
              <label className="hint">vence dia <input className="input" type="number" min="1" max="31" style={{ width: 70 }} value={c.dueDay} onChange={(e) => up((st) => ({ ...st, cards: st.cards.map((x) => (x.id === c.id ? { ...x, dueDay: Number(e.target.value) || 1 } : x)) }))} /></label>
            </div>
          ))}
        </div>
        <div className="form pad">
          <input className="input grow" placeholder="Novo cartão" value={card.label} onChange={(e) => setCard({ ...card, label: e.target.value })} />
          <input className="input" type="number" min="1" max="31" style={{ width: 90 }} value={card.dueDay} onChange={(e) => setCard({ ...card, dueDay: Number(e.target.value) })} />
          <button className="btn" onClick={() => { if (!card.label.trim()) return; up((st) => ({ ...st, cards: [...st.cards, { id: uid().slice(0, 8), label: card.label.trim(), color: palette[st.cards.length % palette.length], dueDay: card.dueDay || 10 }] })); setCard({ label: "", dueDay: 10 }); }}>Adicionar</button>
        </div>
      </div>

      <div className="card pad mt">
        <div className="label">Histórico e backup</div>
        <p className="hint">Os dados ficam só neste navegador (localStorage). Exporte de vez em quando: é o seu histórico. {Object.keys(s.statements).length} faturas, {s.tx.length} lançamentos.</p>
        <div className="row wrap mt">
          <button className="btn primary" onClick={download}>Exportar JSON</button>
          <button className="btn" onClick={() => file.current?.click()}>Restaurar backup ou importar faturas (.json)</button>
          <input ref={file} type="file" accept=".json" hidden onChange={(e) => { restore(e.target.files[0]); e.target.value = ""; }} />
        </div>
      </div>

      <div className="card pad mt">
        <div className="label">Zona de risco</div>
        <div className="row wrap mt">
          <button className="btn" onClick={() => confirm("Carregar dados de exemplo (fictícios)? Substitui os dados atuais.") && replace(seedSet2026())}>Carregar dados de exemplo</button>
          <button className="btn danger" onClick={() => confirm(`Apagar tudo e começar do zero? Caixa atual: ${fmt(s.opening.value)}. Exporte antes.`) && replace({ ...emptyState(today), opening: { date: lastDayOf(addMonths(today.slice(0, 7), -1)), value: 0 } })}>Apagar tudo</button>
        </div>
      </div>
    </Page>
  );
}
