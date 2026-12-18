import { useMemo, useState } from "react";
import { CatSelect, Empty, Money, MonthNav, Page, Stat } from "../components/ui.jsx";
import { addTx, deleteStatementTx, deleteTx, setCategory } from "../lib/actions.js";
import { CATS, INCOME_CATS, isIncomeCat } from "../lib/categories.js";
import { cardOf, incomeRows, spendingRows } from "../lib/engine.js";
import { parseMoney } from "../lib/format.js";
import { fmtDate } from "../lib/months.js";

export default function Transactions({ s, up, today, month, setMonth }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("todas");
  const [src, setSrc] = useState("todas");
  const [f, setF] = useState({ date: today, desc: "", amount: "", tipo: "saida", cat: "Outro" });

  const rows = useMemo(() => {
    const all = [...spendingRows(s).map((r) => ({ ...r, signed: -r.amount })), ...incomeRows(s).map((r) => ({ ...r, signed: r.amount }))];
    return all
      .filter((r) => r.month === month)
      .filter((r) => (cat === "todas" ? true : r.cat === cat))
      .filter((r) => (src === "todas" ? true : src === "cartao" ? r.kind === "card" : src === "entradas" ? r.signed > 0 : r.kind === "cash" && r.signed < 0))
      .filter((r) => !q || r.desc.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => b.iso.localeCompare(a.iso));
  }, [s, month, q, cat, src]);

  const income = rows.filter((r) => r.signed > 0).reduce((a, r) => a + r.signed, 0);
  const out = rows.filter((r) => r.signed < 0).reduce((a, r) => a - r.signed, 0);

  function add() {
    const v = parseMoney(f.amount);
    if (!f.desc.trim() || !(v > 0)) return;
    up((st) => addTx(st, { date: f.date, desc: f.desc.trim(), amount: f.tipo === "entrada" ? v : -v, cat: f.cat }));
    setF({ ...f, desc: "", amount: "" });
  }

  function remove(r) {
    if (r.kind === "card") up((st) => deleteStatementTx(st, r.ref));
    else up((st) => deleteTx(st, r.ref.tx));
  }

  return (
    <Page title="Transações" sub="Fatura e conta no mesmo lugar. Corrija a categoria uma vez e o sistema aprende."
      actions={<MonthNav month={month} onChange={setMonth} />}>
      <div className="grid g3">
        <Stat label="Entradas"><span className="pos">{<Money v={income} />}</span></Stat>
        <Stat label="Saídas"><Money v={out} /></Stat>
        <Stat label="Resultado"><Money v={income - out} sign /></Stat>
      </div>

      <div className="card pad mt">
        <div className="label" style={{ marginBottom: 10 }}>Novo lançamento</div>
        <div className="form">
          <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <input className="input grow" style={{ minWidth: 160 }} placeholder="Descrição" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} />
          <input className="input" style={{ width: 120 }} inputMode="decimal" placeholder="Valor" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} />
          <div className="seg">
            {[["saida", "Saída"], ["entrada", "Entrada"]].map(([v, l]) => (
              <button key={v} className={f.tipo === v ? "on" : ""} onClick={() => setF({ ...f, tipo: v, cat: v === "entrada" ? "Consultoria" : "Outro" })}>{l}</button>
            ))}
          </div>
          <CatSelect income={f.tipo === "entrada"} value={f.cat} onChange={(cat) => setF({ ...f, cat })} />
          <button className="btn primary" onClick={add}>Adicionar</button>
        </div>
      </div>

      <div className="card mt">
        <div className="card-h">
          <div className="form">
            <input className="input" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="todas">Todas as categorias</option>
              {[...CATS, ...INCOME_CATS].map((c) => <option key={c}>{c}</option>)}
            </select>
            <div className="seg">
              {[["todas", "Tudo"], ["cartao", "Cartão"], ["conta", "Conta"], ["entradas", "Entradas"]].map(([v, l]) => (
                <button key={v} className={src === v ? "on" : ""} onClick={() => setSrc(v)}>{l}</button>
              ))}
            </div>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>{rows.length} itens</span>
        </div>
        {rows.length === 0 && <Empty title="Nada por aqui">Sem transações neste filtro e mês.</Empty>}
        <div className="list">
          {rows.map((r) => (
            <div className="li" key={r.key}>
              <span className="d">{fmtDate(r.iso)}</span>
              <span className="grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.desc}</span>
              {r.kind === "card" && <span className="tag" style={{ color: cardOf(s, r.card)?.color }}>{cardOf(s, r.card)?.label.split(" ")[0]}</span>}
              <CatSelect income={isIncomeCat(r.cat)} value={r.cat} className="select" onChange={(c) => up((st) => setCategory(st, r.ref, c))} />
              <Money v={r.signed} sign className="right" />
              <button className="btn sm ghost" aria-label="Excluir" onClick={() => remove(r)}>×</button>
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}
