import { useEffect, useRef, useState } from "react";
import { Page } from "../components/ui.jsx";
import { applyAgentEntry } from "../lib/actions.js";
import { CATS } from "../lib/categories.js";
import { budgetView, cashNow, cashflow, categoryMatrix, detectRecurring, spendingPlan } from "../lib/engine.js";
import { fmt, parseMoney } from "../lib/format.js";
import { addMonths, monthLabel, monthOf, monthRange } from "../lib/months.js";
import { callClaude } from "../lib/parse.js";

const SUGGESTIONS = ["Onde gastei mais?", "Como está meu fluxo até dezembro?", "Onde cortar?", "Quanto preciso guardar por mês para a minha meta?"];
const ACTION = /<acao>([\s\S]*?)<\/acao>/;

function buildContext(s, today, month) {
  const start = monthOf(s.opening.date);
  const bv = budgetView(s, month);
  return {
    hoje: today, mesSelecionado: month, caixaHoje: cashNow(s, today),
    planoDoMes: (({ income, bills, goals, spent, available, left }) => ({ income, bills, goals, spent, available, left }))(spendingPlan(s, month, today)),
    orcamento: bv.before ? "antes do início" : { prontoParaDesignar: bv.rta, categorias: bv.rows.filter((r) => r.assigned || r.activity).map((r) => ({ cat: r.cat, designado: r.assigned, atividade: r.activity, disponivel: r.available })) },
    fluxo: cashflow(s, start, addMonths(month, 6), today).filter((m) => m.month >= addMonths(month, -1)).map((m) => ({ mes: m.month, entradas: m.income, saidas: m.outflow, saldoFinal: m.end })),
    gastosPorCategoria3Meses: categoryMatrix(s, monthRange(addMonths(month, -2), month)).map((r) => ({ cat: r.cat, total: r.total })),
    recorrentesDetectados: detectRecurring(s).slice(0, 8),
    metas: s.goals.map((g) => ({ nome: g.name, meta: g.target, guardado: g.saved, prazo: g.deadline })),
  };
}

export default function Agent({ s, up, today, month }) {
  const [msgs, setMsgs] = useState([{ role: "assistant", content: "Fala, Fabiano. Eu leio seu orçamento, faturas e fluxo. Também lanço por texto: \"recebi 3k de consultoria\" ou \"paguei 500 de ads\"." }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const box = useRef(null);
  const rec = useRef(null);

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs, busy]);

  async function send(text) {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    const next = [...msgs, { role: "user", content: msg }];
    setMsgs(next);
    setBusy(true);
    try {
      const reply = await callClaude({
        max_tokens: 1500,
        system: `Você é o assistente financeiro pessoal do usuário (consultor e empreendedor). Português do Brasil, direto e analítico, sem travessão.
Não invente números: use só o contexto. Sinalize hipóteses.
Se o usuário relatar um lançamento (recebi, paguei, gastei), responda com uma linha curta de confirmação e, no fim, um bloco exato:
<acao>{"tipo":"entrada|saida","valor":123.45,"desc":"texto curto","cat":"uma de: ${CATS.join(", ")} (saída) ou Consultoria, Vendas, Renda (entrada)","data":"AAAA-MM-DD"}</acao>
Data futura vira previsão. Sem data informada, use ${today}.
Contexto atual:\n${JSON.stringify(buildContext(s, today, month))}`,
        messages: next.filter((m, i) => i > 0 || m.role === "user").map((m) => ({ role: m.role, content: m.content })),
      });
      let shown = reply.replace(ACTION, "").trim();
      const a = reply.match(ACTION);
      if (a) {
        try {
          const entry = JSON.parse(a[1]);
          const result = applyAgentEntry(s, entry, today); // só para validar; o estado é atualizado sobre o mais recente
          if (result.ok) up((st) => applyAgentEntry(st, entry, today).state);
          shown += result.ok ? `\n\n${result.planned ? "Previsão criada" : "Lançamento registrado"}: ${fmt(parseMoney(entry.valor))}.` : "\n\nNão consegui registrar: valor inválido.";
        } catch { shown += "\n\nNão consegui registrar o lançamento."; }
      }
      setMsgs([...next, { role: "assistant", content: shown }]);
    } catch (e) {
      setMsgs([...next, { role: "assistant", content: `Erro: ${e.message}` }]);
    }
    setBusy(false);
  }

  function voice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Reconhecimento de voz só funciona no Chrome."); return; }
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = "pt-BR"; r.interimResults = false;
    r.onresult = (e) => setInput(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }

  return (
    <Page title="Agente" sub={`Contexto: ${monthLabel(month, true)}, caixa, orçamento, fluxo e metas.`}>
      <div className="card">
        <div className="chat" ref={box}>
          {msgs.map((m, i) => <div key={i} className={`bubble ${m.role === "user" ? "me" : "ai"}`}>{m.content}</div>)}
          {busy && <div className="bubble ai muted">Pensando…</div>}
        </div>
        <div className="row wrap" style={{ padding: "0 20px 10px" }}>
          {SUGGESTIONS.map((t) => <button key={t} className="pill" style={{ border: 0, cursor: "pointer" }} onClick={() => send(t)}>{t}</button>)}
        </div>
        <div className="form" style={{ padding: "0 20px 20px", flexWrap: "nowrap" }}>
          <input className="input grow" placeholder="Pergunte ou lance: recebi 3k…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          <button className={`btn ${listening ? "danger" : ""}`} onClick={voice} aria-label="Voz">{listening ? "Parar" : "Voz"}</button>
          <button className="btn primary" disabled={busy} onClick={() => send()}>Enviar</button>
        </div>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>As respostas usam a API do Claude via /api/claude. Localmente, rode com "vercel dev" para o agente funcionar.</p>
    </Page>
  );
}
