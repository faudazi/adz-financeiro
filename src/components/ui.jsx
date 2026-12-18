import { CAT_COLORS, CATS, INCOME_CATS } from "../lib/categories.js";
import { fmt } from "../lib/format.js";
import { addMonths, monthLabel } from "../lib/months.js";

const ICONS = {
  visao: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  orcamento: "M4 7h16M4 12h16M4 17h10",
  transacoes: "M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3",
  faturas: "M3 6h18v12H3zM3 10h18",
  fluxo: "M3 17l6-6 4 4 8-8M15 7h6v6",
  metas: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01",
  criticos: "M12 3l10 18H2zM12 10v5M12 18h.01",
  relatorios: "M5 20V10M12 20V4M19 20v-7",
  agente: "M4 5h16v11H9l-5 4z",
  config: "M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1V5H9v2L7 8 5 7 3 11l2 1v2l-2 1 2 4 2-1 2 1v2h6v-2l2-1 2 1 2-4-2-1z",
};

export function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

export const Money = ({ v, sign = false, className = "" }) => (
  <span className={`num ${v > 0 && sign ? "pos" : v < 0 && sign ? "neg" : ""} ${className}`}>{sign && v > 0 ? "+" : ""}{fmt(v)}</span>
);

export const CatDot = ({ cat }) => <i className="dot" style={{ background: CAT_COLORS[cat] || "#94a3b8" }} />;

export function CatSelect({ value, onChange, income = false, className = "select" }) {
  const list = income ? INCOME_CATS : CATS;
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((c) => <option key={c}>{c}</option>)}
    </select>
  );
}

export function MonthNav({ month, onChange }) {
  return (
    <div className="monthnav">
      <button onClick={() => onChange(addMonths(month, -1))} aria-label="Mês anterior">‹</button>
      <span>{monthLabel(month, true)}</span>
      <button onClick={() => onChange(addMonths(month, 1))} aria-label="Próximo mês">›</button>
    </div>
  );
}

export function Modal({ children, onClose }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export const Empty = ({ title, children }) => (
  <div className="empty"><b>{title}</b>{children}</div>
);

export const Stat = ({ label, children, hint }) => (
  <div className="card pad">
    <div className="label">{label}</div>
    <div className="big">{children}</div>
    {hint && <div className="hint">{hint}</div>}
  </div>
);

export const Bar = ({ pct, color = "var(--text)" }) => (
  <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>
);

export function Page({ title, sub, actions, children }) {
  return (
    <>
      <div className="topbar">
        <div>
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        <div className="row wrap">{actions}</div>
      </div>
      {children}
    </>
  );
}
