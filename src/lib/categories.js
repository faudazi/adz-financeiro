import { merchantOf } from "./merchants.js";

// Grupos no estilo YNAB: cada categoria é um "envelope" de orçamento.
export const GROUPS = [
  { name: "Essenciais", cats: ["Casa", "Fixo", "Alimentação", "Transporte", "Saúde"] },
  { name: "Estilo de vida", cats: ["Lazer", "Viagem", "Assinaturas", "Vestuário", "Compras online"] },
  { name: "Empresa / PJ", cats: ["PJ"] },
  { name: "Outros", cats: ["Juros e taxas", "Outro"] },
];

export const CATS = GROUPS.flatMap((g) => g.cats);
export const INCOME_CATS = ["Consultoria", "Vendas", "Renda"];

export const CAT_COLORS = {
  "Alimentação": "#f59e0b", "Transporte": "#3b82f6", "Saúde": "#22c55e",
  "Lazer": "#a855f7", "Viagem": "#06b6d4", "Assinaturas": "#f43f5e",
  "Vestuário": "#ec4899", "PJ": "#FE5000", "Casa": "#84cc16",
  "Fixo": "#64748b", "Outro": "#94a3b8", "Compras online": "#8b5cf6", "Juros e taxas": "#dc2626",
  "Consultoria": "#16a34a", "Vendas": "#FE5000", "Renda": "#16a34a",
};

export const isIncomeCat = (c) => INCOME_CATS.includes(c);

const CAT_RULES = [
  { cat: "Alimentação", keys: ["restaur", "lanche", "cafe", "padaria", "pizz", "burger", "hamburgu", "sushi", "acai", "galeto", "bistro", "pub", "cervej", "drink", "comida", "aliment", "mercearia", "supermercado", "snack", "grill", "sorvete", "confeit", "rotisser", "sanduiche", "smoothie", "liv up", "ifood", "coffee", "hortifruti", "emporio", "burrito", "outback", "poke"] },
  { cat: "Transporte", keys: ["metro", "uber", "99app", "99 ", "cabify", "gol linhas", "latam", "azul", "onibus", "taxi", "combustiv", "posto", "shell", "petrobras", "ipiranga", "parking", "estacion"] },
  { cat: "Saúde", keys: ["drogaria", "farmacia", "raia", "droga", "medic", "clinica", "hospital", "dentist", "otica", "academia", "gym", "pilates", "nutri"] },
  { cat: "Assinaturas", keys: ["apple", "netflix", "spotify", "amazon", "google", "microsoft", "adobe", "shopify", "canva", "figma", "slack", "zoom"] },
  { cat: "Vestuário", keys: ["riachuelo", "renner", "zara", "shein", "amaro", "farm", "arezzo", "nike", "adidas", "puma", "lacoste", "reserva", "modas"] },
  { cat: "Viagem", keys: ["airbnb", "hotel", "pousada", "hostel", "booking", "decolar", "cvc", "aeroporto"] },
  { cat: "PJ", keys: ["cnpj", "mei ", "contador", "das simples"] },
  { cat: "Casa", keys: ["mobil", "movel", "decoracao", "leroy", "construc", "eletrodom", "magazine", "americanas", "casas bahia"] },
];

/** Chave estável de descrição: sem acento, sem dígitos, só letras (10 primeiras). */
export function descKey(desc) {
  return String(desc || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/parcela\s*\d+\/\d+/g, "")
    .replace(/[^a-z]/g, "")
    .slice(0, 10);
}

/** Regras aprendidas (o usuário corrigiu uma vez) têm prioridade sobre as regras de palavra-chave. */
export function autoCateg(desc, rules = {}) {
  const learned = rules[descKey(desc)];
  if (learned) return learned;
  const fam = merchantOf(desc).cat;
  if (fam) return fam;
  const d = String(desc).toLowerCase();
  for (const rule of CAT_RULES) if (rule.keys.some((k) => d.includes(k))) return rule.cat;
  return "Outro";
}
