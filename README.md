# SignalDesk — Autonomous AI Research Desk

Full-stack AI stock market research desk for Indian NSE equities (`.NS` tickers & `^NSEI` NIFTY 50 benchmark), built for the **PromptWaves Hackathon — Signal in the Noise**.

> **Disclaimer:** SignalDesk is for educational research and paper-portfolio simulation only. It does not provide investment advice, guarantee returns, or connect to live brokerages.

## Workspace Structure

```text
signaldesk/
├── frontend/               # React + Vite + Tailwind + TypeScript UI
│   ├── src/
│   │   ├── components/     # Layout shell, GuardrailBanner, CompanySelector, UI primitives
│   │   ├── data/           # NSE fallback dataset (RELIANCE, HDFCBANK, SUNPHARMA, TCS, INFY, TATAMOTORS)
│   │   ├── hooks/          # Data fetching hook with abort-safe updates
│   │   ├── pages/          # Dashboard, Company Research, Agent Debate, Portfolio & Trading, Shock Room
│   │   ├── services/       # Express backend API client (/api/*) with sandbox fallback
│   │   └── types/          # Shared TypeScript interfaces aligned with backend models
│   ├── vercel.json         # SPA rewrite rules for Vercel deployment
│   └── package.json
├── SignalDesk-backend      # Express + MongoDB + OpenAI backend service (linked repo / PORT 4000)
└── .env.example
```

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Runs on `http://localhost:5173` and proxies `/api/*` to `http://localhost:4000` (or `VITE_API_BASE_URL` in production). When the backend is offline, the UI transparently runs in **Sandbox Preview Data** mode so all pages, paper trading (`BUY`/`SELL`/`Reset`), and Market Shock Room simulations remain interactive.

## Backend API Endpoints Integrated

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | API, MongoDB, and LLM configuration status |
| `/api/companies` | `GET` | List NSE companies & metrics |
| `/api/market-data/sync/:symbol` | `POST` | Sync live NSE `.NS` OHLCV + NIFTY 50 metrics |
| `/api/feed?symbol=RELIANCE` | `GET` | List feed items with manipulation scan status |
| `/api/feed/shock-presets?symbol=RELIANCE` | `GET` | Pre-built Market Shock test payloads |
| `/api/feed` | `POST` | Add a feed item (runs manipulation guard immediately) |
| `/api/research/execute` | `POST` | Run 3-analyst debate (`BullAnalyst`, `BearAnalyst`, `MacroForensicAnalyst`) + `JudgeAgent` |
| `/api/research` & `/api/research/:runId` | `GET` | List or inspect research runs + MongoDB `Evidence` |
| `/api/research/:runId/shock` | `POST` | Inject live shock and re-run analysis (`before` vs `after`) |
| `/api/portfolio` | `GET` | Paper holdings, sector exposure, drawdown circuit-breaker (`10%`), stress tests |
| `/api/portfolio/trade` | `POST` | Execute risk-checked paper `BUY` / `SELL` (`20%` stock, `35%` sector, `10%` cash caps) |
| `/api/portfolio/reset` | `POST` | Reset paper portfolio to `₹10,00,000` |

## Disclosures (Per PromptWaves Rules)

- **Market Data Sources Used:**
  - Live Indian NSE equity quotes & historical OHLCV (`.NS` tickers) and the NIFTY 50 (`^NSEI`) benchmark via the **Yahoo Finance public chart API** (`https://query1.finance.yahoo.com/v8/finance/chart/`), persisted in MongoDB.
- **Models & Stack Used:**
  - **LLM Provider & Model:** OpenAI Chat Completions API (`gpt-4o-mini` by default) orchestrating parallel `BullAnalyst`, `BearAnalyst`, `MacroForensicAnalyst`, and `JudgeAgent` synthesis.
  - **Frontend Stack:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts, React Router, Lucide React, and browser Web Speech API (`speechSynthesis`) for Hindi/English accessibility.
  - **Backend Stack:** Node.js, Express, MongoDB/Mongoose (`SignalDesk-backend`).
- **AI Coding Assistant Disclosure:**
  - Built during the PromptWaves hackathon with coding assistance from **Antigravity (Gemini)** for frontend UI architecture, TypeScript API integration, and verification.
- **Educational & Paper-Trading Guardrail:**
  - SignalDesk is strictly an educational AI research and paper-portfolio simulation tool (`paperTradingOnly: true`). No real money, live brokerage integrations, or personalized investment recommendations are executed.
