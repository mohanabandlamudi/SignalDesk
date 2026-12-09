import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { LoadingSkeleton } from './components/UiPrimitives';
import { ApiSource, getHealth, subscribeApiSource } from './services/api';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const CompanyResearchPage = lazy(() =>
  import('./pages/CompanyResearchPage').then((m) => ({ default: m.CompanyResearchPage }))
);
const AgentDebatePage = lazy(() =>
  import('./pages/AgentDebatePage').then((m) => ({ default: m.AgentDebatePage }))
);
const PortfolioPage = lazy(() =>
  import('./pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage }))
);
const MarketShockPage = lazy(() =>
  import('./pages/MarketShockPage').then((m) => ({ default: m.MarketShockPage }))
);

export function App() {
  const [apiSource, setApiSource] = useState<ApiSource | null>(null);

  useEffect(() => {
    const unsub = subscribeApiSource(setApiSource);
    void getHealth();
    return unsub;
  }, []);

  return (
    <BrowserRouter>
      <Layout apiSource={apiSource}>
        <ErrorBoundary>
          <Suspense fallback={<LoadingSkeleton rows={4} />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/research" element={<CompanyResearchPage />} />
              <Route path="/research/:symbol" element={<CompanyResearchPage />} />
              <Route path="/debate" element={<AgentDebatePage />} />
              <Route path="/debate/:symbol" element={<AgentDebatePage />} />
              <Route path="/portfolio" element={<PortfolioPage />} />
              <Route path="/shock" element={<MarketShockPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
