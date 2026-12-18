import { useEffect, useState } from "react";
import { Icon } from "./components/ui.jsx";
import { todayISO } from "./lib/months.js";
import { emptyState, loadState, saveState } from "./lib/state.js";
import Agent from "./views/Agent.jsx";
import Budget from "./views/Budget.jsx";
import Cashflow from "./views/Cashflow.jsx";
import Critical from "./views/Critical.jsx";
import Goals from "./views/Goals.jsx";
import Overview from "./views/Overview.jsx";
import Reports from "./views/Reports.jsx";
import Settings from "./views/Settings.jsx";
import Statements from "./views/Statements.jsx";
import Transactions from "./views/Transactions.jsx";

const NAV = [
  ["visao", "Visão geral", Overview],
  ["orcamento", "Orçamento", Budget],
  ["transacoes", "Transações", Transactions],
  ["faturas", "Faturas", Statements],
  ["fluxo", "Fluxo de caixa", Cashflow],
  ["metas", "Metas", Goals],
  ["criticos", "Gastos críticos", Critical],
  ["relatorios", "Relatórios", Reports],
  ["agente", "Agente", Agent],
];

export default function App() {
  const [state, setState] = useState(() => loadState() || emptyState());
  const [tab, setTab] = useState(() => location.hash.slice(1) || "visao");
  const [today] = useState(todayISO);

  useEffect(() => saveState(state), [state]);
  useEffect(() => { location.hash = tab; }, [tab]);

  const month = state.currentMonth;
  const setMonth = (m) => setState((s) => ({ ...s, currentMonth: m }));
  const props = { s: state, up: setState, replace: setState, today, month, setMonth, go: setTab };

  const View = tab === "config" ? Settings : (NAV.find(([id]) => id === tab) || NAV[0])[2];

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">ADZ<b>.</b>FINANCEIRO<small>orçamento, contas e fluxo de caixa</small></div>
        {NAV.map(([id, label]) => (
          <button key={id} className={`nav ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}><Icon name={id} />{label}</button>
        ))}
        <div className="spacer" />
        <button className={`nav ${tab === "config" ? "on" : ""}`} onClick={() => setTab("config")}><Icon name="config" />Configurações</button>
      </aside>
      <main className="main"><View {...props} /></main>
    </div>
  );
}
