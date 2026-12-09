import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { ApiResult, ApiSource } from '../services/api';

export interface AsyncDataState<T> {
  data: T | null;
  source: ApiSource | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useApiData<T>(
  fetcher: () => Promise<ApiResult<T>>,
  deps: DependencyList = []
): AsyncDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [source, setSource] = useState<ApiSource | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetcherRef
      .current()
      .then((res) => {
        if (cancelled) return;
        setData(res.data);
        setSource(res.source);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load data');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tick, ...deps]);

  return { data, source, loading, error, reload };
}
