# ADZ Financeiro

App de finanças pessoais e de pequeno negócio que combina orçamento base zero (referência YNAB) com plano de gastos, contas a pagar e fluxo de caixa projetado (referência Quicken Simplifi). Em produção: [adz-financeiro.vercel.app](https://adz-financeiro.vercel.app).

Para ver o app preenchido, abra **Configurações** e clique em **Carregar dados de exemplo**. Os dados de exemplo são fictícios.

## Stack

- React 19 e Vite 8, sem biblioteca de estado nem de UI.
- Regras de cálculo em funções puras (`src/lib`), cobertas por testes com `node:test`, sem dependências.
- Persistência em `localStorage`, com migração automática entre versões do formato de dados e exportação e restauração em JSON.
- Função serverless na Vercel (`api/claude.js`) como proxy para a API da Anthropic, usada na leitura de faturas em PDF e no agente de chat.

## Telas

| Tela | O que faz |
|---|---|
| Visão geral | Caixa hoje, plano de gastos do mês, alertas, próximas contas e metas |
| Orçamento | Pronto para designar, designado, atividade e disponível por categoria; sobra rola e estouro consome o mês seguinte |
| Transações | Fatura e conta juntas, filtros, categoria que aprende com as correções |
| Faturas | Importa CSV (Itaú, Nubank), PDF (lido pelo Claude) ou JSON gerado pelo script local; concilia previsto e realizado |
| Fluxo de caixa | 12 meses com faturas, parcelas, recorrentes e previstos; "Paguei" e "Recebi" viram lançamento real |
| Metas | Reserva mensal, caixa projetado no prazo e lacuna até o objetivo |
| Gastos críticos | Classifica gastos (taxa, recorrente, frequente, pontual), simula cortes e o efeito nas metas |
| Relatórios | Categoria por mês, maiores estabelecimentos e cobranças recorrentes |
| Agente | Chat com o contexto completo; entende "recebi 3k" e "paguei 500 de ads" e cria o lançamento |

## Decisões do modelo

- A fatura pertence ao **mês de vencimento**, e o dia de vencimento é configurável por cartão.
- **Atividade** do orçamento é a fatura do mês mais as saídas de conta.
- **Caixa** é o saldo inicial numa data mais os lançamentos reais depois dela. Faturas, parcelas, recorrentes e previstos são projeção.
- Parcelas futuras vêm só da fatura mais recente de cada cartão, para não duplicar. Uma fatura real substitui a estimativa do mesmo cartão e mês.
- Corrigir uma categoria cria uma regra por descrição e reclassifica os lançamentos iguais.

## Segurança do proxy

`/api/claude` não é aberto ao público. Ele aceita apenas a origem do app e localhost, exige o header `x-app-token` igual à variável `APP_TOKEN` (comparação em tempo constante), aceita só os modelos da lista `ALLOWED_MODELS` e limita `max_tokens` a 16000. A chave da Anthropic fica no servidor e nunca chega ao navegador. O app pede o token uma vez e o guarda no navegador.

## Desenvolvimento

```bash
npm install
npm run dev      # front
npm test         # motor de cálculo
npm run lint
npx vercel dev   # necessário para /api/claude (PDF e agente) localmente
```

Estrutura: `src/lib` (regras puras), `src/views` (telas), `src/components`, `api/claude.js` (proxy), `scripts/` (importador de faturas em PDF via `pdftotext`) e `test/`.

## Deploy

Variáveis de ambiente na Vercel:

- `ANTHROPIC_API_KEY`: chave da Anthropic.
- `APP_TOKEN`: token que o app envia no header `x-app-token`.

Os dados ficam só no navegador de quem usa. Exporte um backup em Configurações de tempos em tempos.
