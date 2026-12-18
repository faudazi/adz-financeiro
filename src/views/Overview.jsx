import { CashflowChart } from "../components/charts.jsx";
import { Bar, CatDot, Empty, Money, MonthNav, Page, Stat } from "../components/ui.jsx";
import { settleEvent } from "../lib/actions.js";
import { addMonths, fmtDate, monthLabel, monthOf } from "../lib/months.js";
import { alerts, budgetView, cashEvents, cashNow, cashflow, goalMonthly, spendingPlan } from "../lib/engine.js";
import { fmt } from "../lib/format.js";
import { CAT_COLORS } from "../lib/categories.js";
import { seedSet2026 } from "../lib/state.js";

function Onboarding({ replace, go }) {
  return (
    <div className="card">
      <Empty title="Comece pelo caixa">
        <p style={{ maxWidth: 460, margin: "0 auto 16px" }}>
          O ADZ Financeiro junta o orçamento base zero (YNAB) com a visão de contas a pagar e fluxo projetado (Simplifi).
          Informe o saldo atual em Configurações, suba as faturas e designe cada real a uma categoria.
        </p>
        <div className="row wrap" style={{ justifyContent: "center" }}>
          <button className="btn primary" onClick={() => go("config")}>Definir caixa inicial</button>
          <button className="btn" onClick={() => go("faturas")}>Importar fatura</button>
          <button className="btn" onClick={() => { if (confirm("Carregar os números de 29/09/2026 (caixa, faturas, recebíveis e meta da Austrália)? Isso substitui os dados atuais.")) replace(seedSet2026()); }}>
            Carregar meus números de set/2026
          </button>
        </div>
      </Empty>
    </div>
  );
}

export default function Overview({ s, up, replace, today, month, setMonth, go }) {
  const empty = !s.tx.length && !Object.keys(s.statements).length && !s.planned.length && !s.recurring.length && !s.opening.value;
  if (empty) return <Page title="Visão geral"><Onboarding replace={replace} go={go} /></Page>;

  const plan = spendingPlan(s, month, today);
  const now = cashNow(s, today);
  const al = alerts(s, today);
  const from = monthOf(s.opening.date) < month ? month : monthOf(s.opening.date);
  const cf = cashflow(s, from, addMonths(from, 5), today);
  const upcoming = cashEvents(s, addMonths(month, 1), today).filter((e) => e.date >= addDaysISO(today, -30) && e.date <= addDaysISO(today, 30)).filter((e) => e.kind !== "real").slice(0, 8);
  const bv = budgetView(s, month);
  const top = bv.rows.filter((r) => r.activity > 0 || r.assigned > 0).sort((a, b) => b.activity - a.activity).slice(0, 6);
  const segTotal = Math.max(plan.income, plan.bills + plan.goals + plan.spent, 1);

  return (
    <Page title="Visão geral" sub={`${monthLabel(month, true)} · plano de gastos e próximos compromissos`} actions={<MonthNav month={month} onChange={setMonth} />}>
      {al.length > 0 && (
        <div className="grid" style={{ marginBottom: 14 }}>
          {al.map((a, i) => (
            <div key={i} className={`alert ${a.level}`}>{a.text}<button className="btn sm" onClick={() => go(a.go)}>Ver</button></div>
          ))}
        </div>
      )}

      <div className="grid g4">
        <Stat label="Caixa hoje" hint={`base em ${fmtDate(s.opening.date)} + lançamentos`}><Money v={now} /></Stat>
        <Stat label="Receita do mês" hint="recebido + previsto"><Money v={plan.income} /></Stat>
        <Stat label="Contas e faturas" hint="faturas, parcelas, recorrentes, previstos"><Money v={plan.bills} /></Stat>
        <Stat label="Livre para gastar" hint="saldo pós contas, metas e gastos">
          <span className={plan.left < 0 ? "neg" : "pos"}>{fmt(plan.left)}</span>
        </Stat>
      </div>

      <div className="grid mt">
        <div className="card">
          <div className="card-h"><h3>Plano de gastos do mês</h3><span className="muted" style={{ fontSize: 12 }}>receita − contas − metas − gasto = livre para gastar</span></div>
          <div className="pad">
            <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: "var(--bg-soft)" }}>
              <i style={{ width: `${(plan.bills / segTotal) * 100}%`, background: "#16161a" }} title="Contas" />
              <i style={{ width: `${(plan.goals / segTotal) * 100}%`, background: "#FE5000" }} title="Metas" />
              <i style={{ width: `${(plan.spent / segTotal) * 100}%`, background: "#f59e0b" }} title="Gasto" />
            </div>
            <div className="grid g4 mt" style={{ fontSize: 13 }}>
              <div><div className="label">Contas</div><Money v={plan.bills} /></div>
              <div><div className="label">Metas</div><Money v={plan.goals} /></div>
              <div><div className="label">Teto do mês</div><Money v={plan.available} /><div className="hint">depois de contas e metas</div></div>
              <div><div className="label">Livre para gastar</div><span className={plan.left < 0 ? "neg num" : "pos num"}>{fmt(plan.left)}</span><div className="hint">saldo pós contas, metas e gastos</div></div>
            </div>
          </div>
        </div>
      </div>

      <div className="card mt">
        <div className="card-h"><h3>Fluxo de caixa projetado, 6 meses</h3><div className="row" style={{ fontSize: 12 }}><i className="dot" style={{ background: "#22c55e" }} />Entradas<i className="dot" style={{ background: "#ef4444" }} />Saídas<i className="dot" style={{ background: "#16161a" }} />Saldo</div></div>
        <div className="pad"><CashflowChart months={cf} current={month} /></div>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <div className="card-h"><h3>Próximas contas (30 dias)</h3><button className="btn sm ghost" onClick={() => go("fluxo")}>Fluxo completo</button></div>
          {upcoming.length === 0 && <Empty title="Nada a vencer">Nenhuma conta prevista nos próximos 30 dias.</Empty>}
          <div className="list">
            {upcoming.map((e) => (
              <div className="li" key={e.id}>
                <span className="d">{fmtDate(e.date)}</span>
                <span className="grow">{e.desc}{e.overdue && <span className="pill warn" style={{ marginLeft: 8 }}>atrasado</span>}</span>
                <Money v={e.amount} sign />
                {e.pending && <button className="btn sm" onClick={() => up((st) => settleEvent(st, e))}>{e.amount > 0 ? "Recebi" : "Paguei"}</button>}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h3>Categorias do mês</h3><button className="btn sm ghost" onClick={() => go("relatorios")}>Relatórios</button></div>
          {top.length === 0 && <Empty title="Sem gastos no mês">Importe uma fatura ou lance um gasto.</Empty>}
          <div className="pad grid" style={{ gap: 12 }}>
            {top.map((r) => (
              <div key={r.cat}>
                <div className="row between" style={{ marginBottom: 5 }}>
                  <span className="row"><CatDot cat={r.cat} />{r.cat}</span>
                  <span className="num muted">{fmt(r.activity)}{r.assigned > 0 && ` de ${fmt(r.assigned + r.carryIn)}`}</span>
                </div>
                <Bar pct={r.assigned + r.carryIn > 0 ? (r.activity / (r.assigned + r.carryIn)) * 100 : 100} color={r.available < 0 ? "var(--neg)" : CAT_COLORS[r.cat]} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {s.goals.length > 0 && (
        <div className="card mt">
          <div className="card-h"><h3>Metas</h3><button className="btn sm ghost" onClick={() => go("metas")}>Detalhes</button></div>
          <div className="pad grid g2">
            {s.goals.map((g) => (
              <div key={g.id}>
                <div className="row between"><b>{g.name}</b><span className="num muted">{fmt(g.saved || 0)} / {fmt(g.target)}</span></div>
                <div style={{ margin: "8px 0" }}><Bar pct={((g.saved || 0) / g.target) * 100} color="var(--accent)" /></div>
                <div className="hint">Reservar {fmt(goalMonthly(g, month))} por mês até {monthLabel(g.deadline, true)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Page>
  );
}

function addDaysISO(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
