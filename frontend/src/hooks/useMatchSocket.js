import { useEffect, useRef, useState } from 'react';
import { getLastSequence, getWsUrl, saveLastSequence } from '../lib/api.js';

export function useMatchSocket(onEvent, matchId = 'demo') {
  const callbackRef = useRef(onEvent);
  const sequence = useRef(getLastSequence(matchId));
  const socketRef = useRef(null);
  const [connection, setConnection] = useState('connecting');

  useEffect(() => { callbackRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    let active = true;
    let retry = 0;
    let initialTimer;
    let timer;
    let stableTimer;
    const connect = () => {
      if (!active) return;
      setConnection(retry ? 'reconnecting' : 'connecting');
      const socket = new WebSocket(getWsUrl(matchId, sequence.current));
      socketRef.current = socket;
      socket.onopen = () => {
        window.clearTimeout(stableTimer);
        stableTimer = window.setTimeout(() => { retry = 0; }, 10000);
        if (active) setConnection('connected');
      };
      socket.onmessage = ({ data }) => {
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          socket.close(1003, 'Invalid event payload');
          return;
        }
        if (event.type === 'ball') {
          const seq = Number(event.seq ?? event.data?.seq ?? event.data?.sequence);
          if (!Number.isSafeInteger(seq) || seq <= sequence.current) return;
          sequence.current = seq;
          saveLastSequence(matchId, seq);
        }
        callbackRef.current?.(event);
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (!active) return;
        window.clearTimeout(stableTimer);
        setConnection('reconnecting');
        retry += 1;
        timer = window.setTimeout(connect, Math.min(1000 * (2 ** Math.min(retry - 1, 5)), 30000));
      };
    };
    const onOnline = () => {
      window.clearTimeout(timer);
      if (!socketRef.current || socketRef.current.readyState === WebSocket.CLOSED) {
        connect();
      } else if (socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.close(1000, 'Network restored');
      }
    };
    initialTimer = window.setTimeout(connect, 0);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearTimeout(timer);
      window.clearTimeout(stableTimer);
      window.removeEventListener('online', onOnline);
      if (socketRef.current && socketRef.current.readyState !== WebSocket.CLOSED) {
        socketRef.current.close();
      }
      socketRef.current = null;
    };
  }, [matchId]);

  return connection;
}
