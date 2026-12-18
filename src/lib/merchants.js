// Famílias de estabelecimentos: o mesmo lugar aparece com grafias diferentes entre Itaú e Nubank.
// `cat` (opcional) manda na categoria; `essential` marca o que costuma ser difícil de cortar.
export const MERCHANTS = [
  { name: "99 (corridas)", re: /99app|dl\*99|99 ?ride|99 ?pop/i, cat: "Transporte" },
  { name: "99Food (delivery)", re: /99 ?food/i, cat: "Alimentação" },
  { name: "iFood", re: /ifood|^ifd/i, cat: "Alimentação" },
  { name: "Uber", re: /uber/i, cat: "Transporte" },
  { name: "Mercado Livre", re: /mercado ?livre|mercado\*|mercadolsa|mercadolp/i, cat: "Compras online" },
  { name: "Shopee", re: /shopee/i, cat: "Compras online" },
  { name: "Amazon Prime", re: /amazon ?prime/i, cat: "Assinaturas" },
  { name: "Amazon (compras)", re: /amazon/i, cat: "Compras online" },
  { name: "Apple (assinaturas)", re: /apple/i, cat: "Assinaturas" },
  { name: "Anthropic (Claude)", re: /anthropic/i, cat: "Assinaturas" },
  { name: "Figma", re: /figma/i, cat: "Assinaturas" },
  { name: "Airbnb", re: /airbnb/i, cat: "Viagem" },
  { name: "Juros e multas de atraso", re: /^(juros|multa) de atraso|^iof de atraso/i, cat: "Juros e taxas" },
  { name: "IOF", re: /^iof/i, cat: "Juros e taxas" },
];

export function merchantOf(desc) {
  const m = MERCHANTS.find((x) => x.re.test(desc));
  if (m) return { name: m.name, cat: m.cat };
  const clean = String(desc).replace(/[*_]/g, " ").replace(/\s+\d[\d/]*$/g, "").replace(/\s{2,}/g, " ").trim();
  const name = clean.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).slice(0, 28);
  return { name: name || String(desc), cat: undefined };
}
