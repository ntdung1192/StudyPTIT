import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tải dữ liệu bất đồng bộ với 3 trạng thái rõ ràng: đang tải / lỗi / có dữ liệu.
 *
 * - `fetcher` phải ổn định (module-level hoặc `useCallback`); đổi `fetcher` sẽ tải lại và xóa dữ liệu cũ.
 * - `reload()` tải lại nhưng giữ dữ liệu cũ trong lúc chờ để giao diện không nhấp nháy.
 */
export function useAsyncData(fetcher) {
  const [state, setState] = useState({ data: null, error: null, isLoading: true });
  const [refreshKey, setRefreshKey] = useState(0);
  const lastFetcher = useRef(fetcher);

  useEffect(() => {
    let active = true;
    const fetcherChanged = lastFetcher.current !== fetcher;
    lastFetcher.current = fetcher;
    setState((prev) => ({ data: fetcherChanged ? null : prev.data, error: null, isLoading: true }));

    Promise.resolve()
      .then(fetcher)
      .then((data) => {
        if (active) setState({ data, error: null, isLoading: false });
      })
      .catch((error) => {
        if (active) setState({ data: null, error, isLoading: false });
      });

    return () => {
      active = false;
    };
  }, [fetcher, refreshKey]);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);
  return { ...state, reload };
}
