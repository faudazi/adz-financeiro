import { useMemo } from "react";
import { MiniBars } from "../components/charts.jsx";
import ImportFaturas from "../components/ImportFaturas.jsx";
import { Bar, CatDot, Empty, Money, Page, Stat } from "../components/ui.jsx";
import { setCut } from "../lib/actions.js";
import { CAT_COLORS } from "../lib/categories.js";
import { KIND_LABEL, criticalSpending, goalProjection } from "../lib/engine.js";
import { fmt } from "../lib/format.js";
import { monthDiff, monthLabel, monthOf } from "../lib/months.js";

const CHIPS = [0, 25, 50, 100];
const KIND_TONE = { taxa: "neg", recorrente: "accent", frequente: "warn", pontual: "", comprometido: "", encerrado: "", essencial: "" };
const nearest = (v) => CHIPS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

export default function Critical({ s, up, today, go }) {
  const data = useMemo(() => criticalSpending(s), [s]);
  const { rows, months } = data;

  if (!months.length) {
    return (
      <Page title="Gastos críticos">
        <div className="card"><Empty title="Nenhuma fatura neste navegador"><p style={{ maxWidth: 480, margin: "0 auto 14px" }}>Os dados ficam salvos no navegador em que você importou. Se já importou e esta tela está vazia, você provavelmente está em outro navegador, aba anônima ou endereço diferente do Vercel.</p><div className="row wrap" style={{ justifyContent: "center" }}><ImportFaturas up={up} /><button className="btn" onClick={() => go("faturas")}>Importar CSV ou PDF</button></div></Empty></div>
      </Page>
    );
  }

  const cuttable = rows.filter((r) => ["taxa", "recorrente", "frequente", "pontual"].includes(r.kind));
  const cutPct = (r) => (s.cuts[r.name] ?? nearest(r.suggested * 100));
  const savings = cuttable.reduce((a, r) => a + (r.monthly * cutPct(r)) / 100, 0);
  const cuttableTotal = cuttable.reduce((a, r) => a + r.monthly, 0);
  const shown = cuttable.slice(0, 30);
  const maxMonthly = Math.max(1, ...shown.map((r) => r.monthly));
  const top10 = cuttable.slice(0, 10).reduce((a, r) => a + r.monthly, 0);
  const goal = s.goals[0];
  const monthsLeft = goal ? Math.max(1, monthDiff(monthOf(today), goal.deadline)) : 0;
  const proj = goal ? goalProjection(s, goal, today) : null;
  const cats = {};
  for (const r of rows) cats[r.cat] = (cats[r.cat] || 0) + r.monthly;
  const catRows = Object.entries(cats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const fees = rows.filter((r) => r.kind === "taxa");
  const feesTotal = fees.reduce((a, r) => a + r.total, 0);
  const unknown = rows.filter((r) => r.cat === "Outro" && r.kind !== "encerrado").slice(0, 6);
  const commitMonths = Object.keys(data.commitmentsByMonth).sort();
  const nextMonths = commitMonths.slice(0, 6);
  const cumulative = shown.map((_, i) => shown.slice(0, i + 1).reduce((a, r) => a + r.monthly, 0));

  return (
    <Page title="Gastos críticos" sub={`Base: ${months.length} meses de fatura (${months.map((m) => monthLabel(m)).join(", ")}). Média mensal por cartão.`}>
      <div className="grid g4">
        <Stat label="Média mensal no cartão" hint="todas as faturas importadas"><Money v={data.monthlyTotal} /></Stat>
        <Stat label="Dá para mexer" hint={`${Math.round((cuttableTotal / data.monthlyTotal) * 100)}% do gasto: recorrente, frequente, pontual e taxas`}><Money v={cuttableTotal} /></Stat>
        <Stat label="Já comprometido em parcelas" hint={`nas próximas ${commitMonths.length} faturas`}><Money v={data.commitmentsTotal} /></Stat>
        <Stat label="Juros e taxas no período" hint="IOF, multa e juros de atraso"><span className={feesTotal > 0 ? "neg" : ""}>{fmt(feesTotal)}</span></Stat>
      </div>

      <div className="card mt" style={{ borderColor: "var(--accent)" }}>
        <div className="pad row between wrap" style={{ background: "var(--accent-soft)", borderRadius: "12px 12px 0 0" }}>
          <div>
            <div className="label" style={{ color: "var(--accent)" }}>Plano de corte</div>
            <div className="big" style={{ margin: "4px 0 0" }}>{fmt(savings)}<span className="muted" style={{ fontSize: 14, fontWeight: 500 }}> por mês</span></div>
            <div className="hint">{fmt(savings * 12)} em 12 meses{goal && ` · ${fmt(savings * monthsLeft)} até ${monthLabel(goal.deadline, true)}`}</div>
          </div>
          {goal && proj?.gap > 0 && (
            <div style={{ maxWidth: 320, fontSize: 13 }}>
              <div className="row between"><span>Meta: {goal.name}</span><b className="num">{fmt(proj.gap)} faltam</b></div>
              <div style={{ margin: "6px 0" }}><Bar pct={((savings * monthsLeft) / proj.gap) * 100} color="var(--accent)" /></div>
              <div className="hint">O plano cobre {Math.min(100, Math.round(((savings * monthsLeft) / proj.gap) * 100))}% da lacuna até o prazo.</div>
            </div>
          )}
        </div>
        <div className="thead" style={{ gridTemplateColumns: "26px minmax(0,1.4fr) minmax(0,1fr) 70px 196px", gap: 10 }}>
          <span>#</span><span>Estabelecimento</span><span>Média mensal</span><span>Ago a out</span><span className="right">Cortar</span>
        </div>
        <div className="list">
          {shown.map((r, i) => {
            const pct = cutPct(r);
            const custom = s.cuts[r.name] !== undefined;
            return (
              <div className="li" key={r.name} style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1.4fr) minmax(0,1fr) 70px 196px", gap: 10, alignItems: "center" }}>
                <span className="muted" style={{ fontSize: 12 }}>{i + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}><CatDot cat={r.cat} /><b style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</b></div>
                  <div className="row" style={{ gap: 6, marginTop: 3 }}>
                    <span className={`pill ${KIND_TONE[r.kind]}`}>{KIND_LABEL[r.kind]}</span>
                    <span className="hint" style={{ margin: 0 }}>{r.count}x · {r.cat} · acumulado {Math.round((cumulative[i] / cuttableTotal) * 100)}%</span>
                  </div>
                </div>
                <div>
                  <div className="num" style={{ fontWeight: 600 }}>{fmt(r.monthly)}</div>
                  <div style={{ marginTop: 4 }}><Bar pct={(r.monthly / maxMonthly) * 100} color={CAT_COLORS[r.cat] || "var(--text)"} /></div>
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 34, maxWidth: 58 }} title={months.map((m) => `${monthLabel(m)}: ${fmt(r.byMonth[m] || 0)}`).join("\n")}>
                  {months.map((m) => {
                    const peak = Math.max(1, ...months.map((x) => r.byMonth[x] || 0));
                    return <i key={m} style={{ flex: 1, height: Math.max(2, ((r.byMonth[m] || 0) / peak) * 32), background: "#16161a", opacity: 0.75, borderRadius: 2 }} />;
                  })}
                </div>
                <div className="seg" style={{ justifySelf: "end" }} title={custom ? "Definido por você" : "Sugestão automática"}>
                  {CHIPS.map((c) => (
                    <button key={c} className={pct === c ? "on" : ""} style={{ padding: "5px 9px", ...(pct === c && !custom ? { background: "var(--accent)" } : {}) }} onClick={() => up((st) => setCut(st, r.name, c))}>{c}%</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <p className="hint pad">
          Os 10 maiores respondem por {Math.round((top10 / cuttableTotal) * 100)}% do que dá para mexer. A sugestão inicial (laranja) considera juros e taxas 100%, recorrentes 50%, frequentes 30% e pontuais 25%. Clique para definir o seu.
        </p>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <div className="card-h"><h3>Onde o dinheiro vai, por categoria</h3><span className="muted" style={{ fontSize: 12 }}>média mensal</span></div>
          <div className="pad grid" style={{ gap: 11 }}>
            {catRows.map(([c, v]) => (
              <div key={c}>
                <div className="row between" style={{ marginBottom: 4 }}><span className="row"><CatDot cat={c} />{c}</span><span className="num">{fmt(v)} <span className="muted">· {Math.round((v / data.monthlyTotal) * 100)}%</span></span></div>
                <Bar pct={(v / catRows[0][1]) * 100} color={CAT_COLORS[c]} />
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h3>Já contratado: parcelas a vencer</h3><span className="muted" style={{ fontSize: 12 }}>não corta, mas acaba</span></div>
          <div className="pad"><MiniBars values={nextMonths.map((m) => data.commitmentsByMonth[m])} labels={nextMonths.map((m) => monthLabel(m))} color="#71717a" height={90} /></div>
          <div className="list">
            {data.commitments.slice(0, 7).map((c) => (
              <div className="li" key={c.name}>
                <span className="grow">{c.name}<span className="hint"> · {c.left}x de {fmt(c.monthly)} até {monthLabel(c.lastMonth)}</span></span>
                <Money v={c.total} />
              </div>
            ))}
          </div>
          <p className="hint pad">Essas parcelas já estão no fluxo de caixa. Evite abrir parcelas novas enquanto o caixa estiver apertado.</p>
        </div>
      </div>

      {fees.length > 0 && feesTotal > 20 && (
        <div className="alert bad mt">
          Você pagou {fmt(feesTotal)} em juros, multa e IOF nas faturas importadas. Multa e juros de atraso são 100% evitáveis: vale um lembrete de vencimento e a data de pagamento no fluxo de caixa.
        </div>
      )}

      {unknown.length > 0 && (
        <div className="card mt">
          <div className="card-h"><h3>A classificar</h3><button className="btn sm" onClick={() => go("transacoes")}>Abrir transações</button></div>
          <div className="list">
            {unknown.map((r) => <div className="li" key={r.name}><span className="grow">{r.name}<span className="hint"> · {r.count}x</span></span><Money v={r.monthly} /><span className="muted" style={{ fontSize: 12 }}>por mês</span></div>)}
          </div>
          <p className="hint pad">Sem categoria definida. Ao classificar em Transações, o sistema aprende e recalcula o plano.</p>
        </div>
      )}
    </Page>
  );
}
