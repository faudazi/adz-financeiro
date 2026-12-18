const pad = (n) => String(n).padStart(2, "0");

const SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const LONG = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const monthOf = (iso) => iso.slice(0, 7);

export function addMonths(ym, n) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function daysIn(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export const lastDayOf = (ym) => `${ym}-${pad(daysIn(ym))}`;

export function monthDiff(a, b) {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

export function monthRange(from, to) {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export function dayOn(ym, day) {
  return `${ym}-${pad(Math.min(day, daysIn(ym)))}`;
}

export function monthLabel(ym, long = false) {
  const [y, m] = ym.split("-").map(Number);
  return long ? `${LONG[m - 1]} ${y}` : `${SHORT[m - 1]} ${String(y).slice(2)}`;
}

export const monthName = (ym) => LONG[Number(ym.split("-")[1]) - 1];

export function fmtDate(iso) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** "DD/MM" de uma fatura do mês `month` → ISO. Compras de dez numa fatura de jan são do ano anterior. */
export function stmtIso(dm, month) {
  const [d, m] = dm.split("/").map(Number);
  if (!d || !m) return `${month}-01`;
  const [y, sm] = month.split("-").map(Number);
  const year = m > sm ? y - 1 : y;
  return `${year}-${pad(m)}-${pad(d)}`;
}
