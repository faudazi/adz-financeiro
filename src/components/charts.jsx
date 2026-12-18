import { fmtCompact } from "../lib/format.js";
import { monthLabel } from "../lib/months.js";

/** Barras de entrada/saída por mês com a linha do saldo final (Simplifi: projected cash flow). */
export function CashflowChart({ months, current }) {
  const W = 760, H = 220, pl = 46, pr = 12, pt = 14, pb = 26;
  const maxBar = Math.max(1, ...months.flatMap((m) => [m.income, m.outflow]));
  const bals = months.map((m) => m.end);
  const hi = Math.max(maxBar, ...bals), lo = Math.min(0, ...bals);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo || 1)) * (H - pt - pb);
  const step = (W - pl - pr) / months.length;
  const bw = Math.min(16, step / 3);
  const line = months.map((m, i) => `${i ? "L" : "M"}${pl + step * i + step / 2},${y(m.end)}`).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Fluxo de caixa projetado">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="#ececee" />
          <text x={pl - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#a1a1aa">{fmtCompact(t)}</text>
        </g>
      ))}
      <line x1={pl} x2={W - pr} y1={y(0)} y2={y(0)} stroke="#dcdce0" />
      {months.map((m, i) => {
        const cx = pl + step * i + step / 2;
        return (
          <g key={m.month}>
            {m.month === current && <rect x={cx - step / 2} y={pt} width={step} height={H - pt - pb} fill="#fff1ea" />}
            <rect x={cx - bw - 1} y={y(m.income)} width={bw} height={Math.max(0, y(0) - y(m.income))} fill="#22c55e" rx="2" />
            <rect x={cx + 1} y={y(m.outflow)} width={bw} height={Math.max(0, y(0) - y(m.outflow))} fill="#ef4444" rx="2" />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="#71717a">{monthLabel(m.month)}</text>
          </g>
        );
      })}
      <path d={line} fill="none" stroke="#16161a" strokeWidth="2" />
      {months.map((m, i) => <circle key={m.month} cx={pl + step * i + step / 2} cy={y(m.end)} r="3.5" fill={m.end < 0 ? "#dc2626" : "#16161a"} />)}
    </svg>
  );
}

export function MiniBars({ values, labels, color = "#16161a", height = 80 }) {
  const max = Math.max(1, ...values);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height }}>
      {values.map((v, i) => (
        <div key={i} style={{ flex: 1, textAlign: "center" }}>
          <div title={String(v)} style={{ height: Math.max(2, (v / max) * (height - 18)), background: color, borderRadius: 4, opacity: i === values.length - 1 ? 1 : 0.35 }} />
          <div style={{ fontSize: 10, color: "#a1a1aa", marginTop: 4 }}>{labels[i]}</div>
        </div>
      ))}
    </div>
  );
}
