/* global process, Buffer */
// Proxy serverless para a API da Anthropic. Protegido por origem permitida, token do app
// (header x-app-token), lista de modelos e teto de max_tokens. A chave nunca vai ao navegador.
import { timingSafeEqual } from "node:crypto";

export const config = {
  api: { bodyParser: { sizeLimit: "20mb" } },
  maxDuration: 60,
};

const ALLOWED_ORIGINS = ["https://adz-financeiro.vercel.app"];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const ALLOWED_MODELS = ["claude-sonnet-4-20250514"];
const MAX_TOKENS_LIMIT = 16000;

const originAllowed = (o) => !!o && (ALLOWED_ORIGINS.includes(o) || LOCAL_ORIGIN.test(o));

function tokenOk(received, expected) {
  if (typeof received !== "string" || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (originAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-app-token");
  }
  if (req.method === "OPTIONS") return res.status(originAllowed(origin) ? 204 : 403).end();
  if (origin && !originAllowed(origin)) return res.status(403).json({ error: "Origem não permitida" });
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido" });

  if (!process.env.APP_TOKEN || !process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "APP_TOKEN ou ANTHROPIC_API_KEY não configurada" });
  if (!tokenOk(req.headers["x-app-token"], process.env.APP_TOKEN)) return res.status(401).json({ error: "Token inválido" });

  const body = req.body;
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Corpo inválido" });
  if (!ALLOWED_MODELS.includes(body.model)) return res.status(400).json({ error: "Modelo não permitido" });
  const requested = Number(body.max_tokens);
  const max_tokens = Number.isFinite(requested) && requested > 0 ? Math.min(requested, MAX_TOKENS_LIMIT) : MAX_TOKENS_LIMIT;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ ...body, max_tokens }),
    });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(502).json({ error: `Falha ao chamar a Anthropic: ${err.message}` });
  }
}
