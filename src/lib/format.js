export const fmt = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const fmtInt = (v) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function fmtCompact(v) {
  const a = Math.abs(v || 0);
  const s = v < 0 ? "-" : "";
  if (a >= 1000) return `${s}${(a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return `${s}${Math.round(a)}`;
}

export function parseMoney(s) {
  if (typeof s === "number") return s;
  const t = String(s || "").trim().replace(/[R$\s]/g, "");
  if (!t) return NaN;
  const norm = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  return parseFloat(norm);
}

export const uid = () =>
  globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
