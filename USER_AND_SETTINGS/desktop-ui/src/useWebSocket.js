/**
 * AuraOS — WebSocket Hook
 * Manages the persistent connection to ws://localhost:3000/ws
 * for real-time task lifecycle events.
 *
 * Signature: useWebSocket(onEvent)
 *   - onEvent(data) is called for EVERY incoming JSON event
 *   - Returns { wsStatus, sendMessage }
 */

import { useEffect, useRef, useState, useCallback } from 'react';

const WS_URL = `ws://${window.location.host}/ws`;

export function useWebSocket(onEvent) {
  const [wsStatus, setWsStatus] = useState('disconnected'); // connected | disconnected
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const onEventRef = useRef(onEvent);

  // Keep the callback ref fresh without re-creating the connection
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const connect = useCallback(() => {
    // Don't reconnect if already connected
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        setWsStatus('connected');
        console.log('[WS] Connected to AuraOS event stream');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (onEventRef.current) {
            onEventRef.current(data);
          }
        } catch {
          // Ignore non-JSON messages
        }
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
        console.log('[WS] Disconnected. Reconnecting in 3s...');
        // Auto-reconnect after 3 seconds
        reconnectTimer.current = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };

      wsRef.current = ws;
    } catch {
      setWsStatus('disconnected');
      reconnectTimer.current = setTimeout(connect, 3000);
    }
  }, []);

  useEffect(() => {
    connect();

    return () => {
      clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  /**
   * Send a JSON message over the WebSocket.
   * @param {object} data — will be JSON.stringify'd before sending
   */
  const sendMessage = useCallback((data) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    } else {
      console.warn('[WS] Cannot send — WebSocket is not connected');
    }
  }, []);

  return { wsStatus, sendMessage };
}
