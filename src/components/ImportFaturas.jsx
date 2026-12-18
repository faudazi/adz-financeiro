import { useRef } from "react";
import { mergeStatements } from "../lib/actions.js";
import { importJSON } from "../lib/state.js";

/** Botão de importação de faturas (.json gerado por scripts/importar-faturas.mjs). Os dados ficam no navegador. */
export default function ImportFaturas({ up, label = "Importar faturas (.json)", className = "btn primary" }) {
  const ref = useRef(null);
  function read(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = importJSON(r.result);
        if (data.kind !== "faturas") { alert("Este arquivo é um backup completo. Use Configurações, Restaurar backup."); return; }
        up((st) => mergeStatements(st, data));
        alert(`${Object.keys(data.statements).length} faturas importadas e salvas neste navegador.`);
      } catch (e) { alert(`Não consegui ler o arquivo: ${e.message}`); }
    };
    r.readAsText(file);
  }
  return (
    <>
      <button className={className} onClick={() => ref.current?.click()}>{label}</button>
      <input ref={ref} type="file" accept=".json,application/json" hidden onChange={(e) => { read(e.target.files[0]); e.target.value = ""; }} />
    </>
  );
}
