import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function useResource(path, enabled = true) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError('');
    try {
      setData(await api(path, { token }));
    } catch (issue) {
      setError(issue.message || 'Unable to load this information.');
    } finally {
      setLoading(false);
    }
  }, [enabled, path, token]);

  useEffect(() => {
    if (enabled) refresh();
    else setLoading(false);
  }, [enabled, refresh]);
  return { data, setData, loading, error, refresh };
}
