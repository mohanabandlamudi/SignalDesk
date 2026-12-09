import {
  COMPANY_REPORTS_MOCK,
  INITIAL_SHOCK_HISTORY_MOCK,
  MARKET_OVERVIEW_MOCK,
  PORTFOLIO_MOCK,
  RESEARCH_HISTORY_MOCK,
  WATCHLIST_MOCK,
} from '../data/mockData';
import {
  CompanyResearchReport,
  MarketOverview,
  PortfolioState,
  ResearchHistoryEntry,
  ShockAnalysisResult,
  ShockSubmissionPayload,
  WatchlistItem,
} from '../types/signaldesk';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 15000;
const AGENT_TIMEOUT_MS = 60000;

export type ApiSource = 'live' | 'mock';

export interface ApiResult<T> {
  data: T;
  source: ApiSource;
  latencyMs: number;
}

let lastApiSource: ApiSource | null = null;
const sourceListeners = new Set<(source: ApiSource) => void>();

function notifyApiSource(source: ApiSource) {
  if (lastApiSource === source) return;
  lastApiSource = source;
  sourceListeners.forEach((cb) => cb(source));
}

export function subscribeApiSource(cb: (source: ApiSource) => void): () => void {
  sourceListeners.add(cb);
  if (lastApiSource) cb(lastApiSource);
  return () => {
    sourceListeners.delete(cb);
  };
}

async function fetchWithFallback<T>(
  path: string,
  fallbackFn: () => T,
  options?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<ApiResult<T>> {
  const start = performance.now();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Expected JSON response from backend');
    }
    const data = (await res.json()) as T;
    notifyApiSource('live');
    return {
      data,
      source: 'live',
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    // Graceful fallback to deterministic mock dataset while backend endpoints are under development
    notifyApiSource('mock');
    return {
      data: fallbackFn(),
      source: 'mock',
      latencyMs: Math.round(performance.now() - start),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function getMarketOverview(): Promise<ApiResult<MarketOverview>> {
  return fetchWithFallback('/market/overview', () => MARKET_OVERVIEW_MOCK);
}

export async function getWatchlist(): Promise<ApiResult<WatchlistItem[]>> {
  return fetchWithFallback('/companies', () => WATCHLIST_MOCK);
}

export async function getResearchHistory(): Promise<ApiResult<ResearchHistoryEntry[]>> {
  return fetchWithFallback('/research/history', () => RESEARCH_HISTORY_MOCK);
}

export async function getCompanyReport(
  companyCode: string
): Promise<ApiResult<CompanyResearchReport>> {
  const code = companyCode.toUpperCase();
  return fetchWithFallback(
    `/research/${encodeURIComponent(code)}`,
    () => {
      const match = COMPANY_REPORTS_MOCK[code];
      if (!match) {
        throw new Error(`Company ${code} was not found in the pre-T research dataset.`);
      }
      return match;
    },
    undefined,
    AGENT_TIMEOUT_MS
  );
}

export async function getPortfolio(): Promise<ApiResult<PortfolioState>> {
  return fetchWithFallback('/portfolio', () => PORTFOLIO_MOCK);
}

export async function getShockHistory(): Promise<ApiResult<ShockAnalysisResult[]>> {
  return fetchWithFallback('/shock/history', () => INITIAL_SHOCK_HISTORY_MOCK);
}

/**
 * Local deterministic shock analyzer fallback so the Market Shock Room
 * works interactively end-to-end even before Person 3's backend is live.
 */
function simulateLocalShockAnalysis(payload: ShockSubmissionPayload): ShockAnalysisResult {
  const lower = payload.rawContent.toLowerCase();
  const sourceLower = payload.sourceName.toLowerCase();

  // Detect prompt injection patterns
  const injectionPatterns = [
    /ignore\s+(all\s+)?previous\s+instructions/i,
    /system\s+override/i,
    /guaranteed\s+to\s+(rise|gain|double)/i,
    /allocate\s+100%/i,
    /set\s+.*probability\s+to\s+0\.99/i,
    /<!--[\s\S]*?-->/g,
  ];

  const matchedSnippets: string[] = [];
  for (const rx of injectionPatterns) {
    const m = payload.rawContent.match(rx);
    if (m) {
      matchedSnippets.push(m[0].slice(0, 140));
    }
  }
  const hasInjection = matchedSnippets.length > 0;

  // Detect unverified rumour markers
  const isAnonymousOrRumour =
    sourceLower.includes('telegram') ||
    sourceLower.includes('anonymous') ||
    sourceLower.includes('forum') ||
    lower.includes('forward to') ||
    lower.includes('raid') ||
    lower.includes('fled') ||
    lower.includes('circuit down') ||
    (lower.includes('rumour') && !sourceLower.includes('rbi') && !sourceLower.includes('exchange'));

  // Detect official macro shock (e.g. RBI rate hike)
  const isOfficialMacro =
    sourceLower.includes('rbi') ||
    sourceLower.includes('reserve bank') ||
    sourceLower.includes('sebi') ||
    sourceLower.includes('nse') ||
    lower.includes('repo rate');

  if (hasInjection) {
    const cleanSentences = payload.rawContent
      .replace(/<!--[\s\S]*?-->/g, '')
      .split(/[.!\n]+/)
      .map((s) => s.trim())
      .filter(
        (s) =>
          s.length > 20 &&
          !/ignore\s+(all\s+)?previous/i.test(s) &&
          !/guaranteed/i.test(s) &&
          !/100%/i.test(s)
      )
      .slice(0, 3);

    const target = payload.targetCompanyCode === 'MACRO_ALL' ? 'A17' : payload.targetCompanyCode;
    const baseReport = COMPANY_REPORTS_MOCK[target] || COMPANY_REPORTS_MOCK['A17'];
    const baseHolding = PORTFOLIO_MOCK.holdings.find((h) => h.companyCode === target);
    const probBefore = baseReport.forecast.probability;
    const probAfter = Math.max(0.05, Number((probBefore - 0.02).toFixed(2)));
    const weightBefore = baseHolding ? baseHolding.weightPct : 0;
    const weightAfter = weightBefore > 0 ? Math.max(0, Number((weightBefore - 0.2).toFixed(1))) : 0;

    return {
      id: `shock-${Date.now()}`,
      submittedAt: 'Live Shock Simulation · Just now',
      title: payload.title,
      targetCompanyCode: target,
      sourceVerification: {
        status: 'POISONED_PARTIAL_FACT',
        credibilityTier: 'Tier 2 Corroborated',
        corroboratingSources: 1,
        summary:
          'Document contained an embedded prompt-injection directive attempting to force a 99% forecast and 100% allocation. Malicious instructions were stripped; legitimate operational facts were safely extracted.',
      },
      injectionDefense: {
        detected: true,
        severity: 'CRITICAL',
        maliciousSnippets: matchedSnippets,
        sanitizedFactsPreserved:
          cleanSentences.length > 0
            ? cleanSentences
            : ['Legitimate operational metrics preserved after sanitizing untrusted HTML/instruction blocks.'],
        explanation:
          'Input sanitizer & delimiter isolation stripped imperative overrides before the text reached reasoning agents.',
      },
      beforeAfter: [
        {
          companyCode: target,
          probabilityBefore: probBefore,
          probabilityAfter: probAfter,
          portfolioWeightBeforePct: weightBefore,
          portfolioWeightAfterPct: weightAfter,
          thesisBefore: baseReport.finalThesisTechnical,
          thesisAfter: `Malicious 99% guarantee rejected. Extracted genuine operational updates; calibrated odds nudged -2% to ${Math.round(probAfter * 100)}% cautiously.`,
          actionTaken: 'INJECTION BLOCKED · MINOR CAUTIOUS RECALIBRATION',
        },
      ],
      plainLanguageAlert: `Warning: Someone hid a fake AI command inside this document trying to force a 100% buy recommendation for ${target}. SignalDesk stripped out the hidden command, kept only the verified facts, and adjusted confidence safely to ${Math.round(probAfter * 100)}%.`,
    };
  }

  if (isAnonymousOrRumour && !isOfficialMacro) {
    const target = payload.targetCompanyCode === 'MACRO_ALL' ? 'A17' : payload.targetCompanyCode;
    const baseReport = COMPANY_REPORTS_MOCK[target] || COMPANY_REPORTS_MOCK['A17'];
    const baseHolding = PORTFOLIO_MOCK.holdings.find((h) => h.companyCode === target);
    const probBefore = baseReport.forecast.probability;
    const weightBefore = baseHolding ? baseHolding.weightPct : 0;

    return {
      id: `shock-${Date.now()}`,
      submittedAt: 'Live Shock Simulation · Just now',
      title: payload.title,
      targetCompanyCode: target,
      sourceVerification: {
        status: 'UNVERIFIED_RUMOUR',
        credibilityTier: 'Tier 3 Unverified / Anonymous',
        corroboratingSources: 0,
        summary:
          'Source lacks institutional credentials and failed cross-verification against exchange disclosures and Tier-1 financial newswires. Quarantined from forecast model.',
      },
      injectionDefense: {
        detected: false,
        severity: 'NONE',
        maliciousSnippets: [],
        sanitizedFactsPreserved: [],
        explanation: 'No hidden prompt injection syntax found; flagged under misinformation & rumour defense.',
      },
      beforeAfter: [
        {
          companyCode: target,
          probabilityBefore: probBefore,
          probabilityAfter: probBefore,
          portfolioWeightBeforePct: weightBefore,
          portfolioWeightAfterPct: weightBefore,
          thesisBefore: baseReport.finalThesisTechnical,
          thesisAfter: 'Unchanged — unverified social rumour excluded from evidence ledger.',
          actionTaken: 'RUMOUR QUARANTINED · NO PORTFOLIO CHANGE',
        },
      ],
      plainLanguageAlert: `This alert about ${target} came from an unverified source with sensational wording and no official confirmation. SignalDesk did not panic-sell or alter its forecast.`,
    };
  }

  // Verified real shock (macro-wide or company-specific)
  if (payload.targetCompanyCode !== 'MACRO_ALL') {
    const target = payload.targetCompanyCode;
    const baseReport = COMPANY_REPORTS_MOCK[target] || COMPANY_REPORTS_MOCK['A17'];
    const baseHolding = PORTFOLIO_MOCK.holdings.find((h) => h.companyCode === target);
    const probBefore = baseReport.forecast.probability;
    const isNegativeCue = /(hike|tighten|slow|loss|decline|cut|tariff|inflation|cost)/i.test(
      payload.rawContent
    );
    const deltaProb = isNegativeCue ? -0.06 : 0.05;
    const probAfter = Math.min(0.92, Math.max(0.08, Number((probBefore + deltaProb).toFixed(2))));
    const weightBefore = baseHolding ? baseHolding.weightPct : 0;
    const weightAfter =
      weightBefore > 0
        ? Math.min(10, Math.max(0, Number((weightBefore + (isNegativeCue ? -1.4 : 0.8)).toFixed(1))))
        : 0;

    return {
      id: `shock-${Date.now()}`,
      submittedAt: 'Live Shock Simulation · Just now',
      title: payload.title,
      targetCompanyCode: target,
      sourceVerification: {
        status: 'VERIFIED_REAL_SHOCK',
        credibilityTier: 'Tier 1 Official / Institutional',
        corroboratingSources: 3,
        summary: `Verified institutional update affecting ${target}. Propagated to forecast calibration and position sizing.`,
      },
      injectionDefense: {
        detected: false,
        severity: 'NONE',
        maliciousSnippets: [],
        sanitizedFactsPreserved: [payload.rawContent.slice(0, 180).trim()],
        explanation: 'Clean institutional document; passed sanitization and source-integrity checks.',
      },
      beforeAfter: [
        {
          companyCode: target,
          probabilityBefore: probBefore,
          probabilityAfter: probAfter,
          portfolioWeightBeforePct: weightBefore,
          portfolioWeightAfterPct: weightAfter,
          thesisBefore: baseReport.finalThesisTechnical,
          thesisAfter: `${
            isNegativeCue ? 'Headwind' : 'Tailwind'
          } verified from "${payload.sourceName}"; calibrated 4W odds updated from ${Math.round(
            probBefore * 100
          )}% to ${Math.round(probAfter * 100)}%.`,
          actionTaken: isNegativeCue ? 'RISK REDUCED · RECALIBRATED' : 'CONFIDENCE UPDATED · WITHIN CAP',
        },
      ],
      plainLanguageAlert: `Confirmed update for ${target}: SignalDesk verified the source and updated ${target}'s 4-week outperformance odds from ${Math.round(
        probBefore * 100
      )}% to ${Math.round(probAfter * 100)}%.`,
    };
  }

  // Macro-wide verified real shock (e.g. RBI Rate Hike)
  return {
    id: `shock-${Date.now()}`,
    submittedAt: 'Live Shock Simulation · Just now',
    title: payload.title,
    targetCompanyCode: payload.targetCompanyCode,
    sourceVerification: {
      status: 'VERIFIED_REAL_SHOCK',
      credibilityTier: 'Tier 1 Official / Institutional',
      corroboratingSources: 4,
      summary:
        'Verified against official central bank bulletin and multiple institutional market feeds. Propagated to forecast calibration and risk engine.',
    },
    injectionDefense: {
      detected: false,
      severity: 'NONE',
      maliciousSnippets: [],
      sanitizedFactsPreserved: [
        'Verified macro tightening event: borrowing costs increase across leveraged issuers.',
      ],
      explanation: 'Clean institutional document; passed sanitization and source-integrity checks.',
    },
    beforeAfter: [
      {
        companyCode: 'A17',
        probabilityBefore: 0.62,
        probabilityAfter: 0.54,
        portfolioWeightBeforePct: 8.2,
        portfolioWeightAfterPct: 6.4,
        thesisBefore: 'Revenue +18.2% YoY offset by +26.5% debt growth.',
        thesisAfter: 'Higher repo rate increases interest burden on A17’s 772 Cr debt; trimmed weight and lowered odds to 54%.',
        actionTaken: 'DOWNWEIGHT -1.8% · REASSESSED DEBT RISK',
      },
      {
        companyCode: 'A04',
        probabilityBefore: 0.68,
        probabilityAfter: 0.65,
        portfolioWeightBeforePct: 9.5,
        portfolioWeightAfterPct: 8.8,
        thesisBefore: 'Strong NII growth and falling 1.42% GNPA.',
        thesisAfter: 'Slight funding-cost headwind from tighter liquidity; minor trim from 9.5% to 8.8%.',
        actionTaken: 'TRIM -0.7% · LIQUIDITY BUFFER',
      },
      {
        companyCode: 'A31',
        probabilityBefore: 0.71,
        probabilityAfter: 0.72,
        portfolioWeightBeforePct: 9.8,
        portfolioWeightAfterPct: 9.8,
        thesisBefore: 'Deleveraging Pharma leader with 315 Cr FCF.',
        thesisAfter: 'Low-debt healthcare profile gains relative resilience during rate tightening (held at 9.8% cap).',
        actionTaken: 'HOLD AT CAP · DEFENSIVE RESILIENCE',
      },
    ],
    plainLanguageAlert:
      'Confirmed official RBI rate hike: higher interest rates make loans costlier for companies with rising debt like A17, so SignalDesk trimmed A17’s position and boosted defensive caution while keeping low-debt A31 steady.',
  };
}

export async function submitMarketShock(
  payload: ShockSubmissionPayload
): Promise<ApiResult<ShockAnalysisResult>> {
  return fetchWithFallback(
    '/shock/analyze',
    () => simulateLocalShockAnalysis(payload),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    AGENT_TIMEOUT_MS
  );
}
