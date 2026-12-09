# SignalDesk — Evidence-Backed AI Investment Research Desk

Built for the **PromptWaves AI Research Desk Challenge** (anonymized NSE equities, pre-cutoff `Time T` historical window, sealed `T+1..T+28` evaluation).

## Workspace Structure

```text
signaldesk/
├── frontend/               # Person 4 — React + Vite + Tailwind + TypeScript UI
│   ├── src/
│   │   ├── components/     # Shared Layout shell, GuardrailBanner, UI primitives
│   │   ├── data/           # Deterministic pre-T mock dataset for offline UI dev
│   │   ├── hooks/          # Data fetching hook with live/mock fallback
│   │   ├── pages/          # Dashboard, Company Research, Agent Debate, Portfolio, Shock Room
│   │   ├── services/       # Express backend API client (/api/*)
│   │   └── types/          # Shared TypeScript interfaces for frontend & backend alignment
│   └── package.json
├── backend/                # Persons 1, 2, 3 — Express + TypeScript + SQLite + Agents
├── scripts/                # Market data utilities (fetch_market_data.py)
└── .env.example
```

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and automatically proxies `/api/*` requests to `http://localhost:4000` (configurable via `VITE_API_BASE_URL`). When the backend is not yet running, the UI transparently falls back to **Sandbox Preview Data** so every page and the **Market Shock Room** remain testable.

## Backend API Contract (For Persons 1–3 Integration)

All JSON shapes are typed in `frontend/src/types/signaldesk.ts`.

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/market/overview` | `GET` | Benchmark summary, rolling Brier score, citation faithfulness, blocked count |
| `/api/companies` | `GET` | Anonymized company watchlist with 4W probability & audit counts |
| `/api/research/history` | `GET` | Immutable pre-T forecast snapshots & post-T Brier scores |
| `/api/research/:companyCode` | `GET` | Full company report, charts, calibrated forecast, citations, 4-agent debate |
| `/api/portfolio` | `GET` | Paper portfolio holdings, 10%/30%/15% limits, sector exposure, stress tests |
| `/api/shock/history` | `GET` | Past Market Shock Room audit entries |
| `/api/shock/analyze` | `POST` | Submit live event/document for credibility check, injection defense & reassessment |

## Educational Guardrails

- Strictly **simulated paper research** as of cutoff `Time T` (no live orders or guaranteed returns).
- All factual claims require verifiable passage-level citations; uncorroborated rumours and prompt injections are quarantined.
