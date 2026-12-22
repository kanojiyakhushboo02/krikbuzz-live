import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const client = axios.create({ baseURL: API_URL });

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getLastSequence(matchId) {
  try {
    const value = Number(localStorage.getItem(`krikbuzz.match.${matchId}.sequence`));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveLastSequence(matchId, sequence) {
  try {
    localStorage.setItem(`krikbuzz.match.${matchId}.sequence`, String(sequence));
  } catch {
    return;
  }
}

export async function api(path, { token, body, ...options } = {}) {
  try {
    const response = await client.request({
      ...options,
      url: `/api${path}`,
      data: body,
      headers: {
        ...options.headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error)) throw error;
    if (!error.response) {
      throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
    }
    const result = error.response.data;
    throw new ApiError(
      result?.message || result?.error || `Request failed (${error.response.status})`,
      error.response.status,
    );
  }
}

export function getWsUrl(matchId, since) {
  const configured = import.meta.env.VITE_WS_URL;
  const fallback = API_URL || window.location.origin;
  const base = configured || fallback.replace(/^http/, 'ws');
  const url = new URL(base, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : url.protocol === 'http:' ? 'ws:' : url.protocol;
  url.pathname = '/ws';
  url.search = new URLSearchParams({ matchId, since: String(since) }).toString();
  return url.toString();
}
