const TOKEN_KEY = 'voxa_session_token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Empty body
  }
  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) || `Erreur serveur (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export type WsEventHandler = (event: string, payload: unknown) => void;

export function connectVoxaSocket(
  token: string,
  onEvent: WsEventHandler,
  onStatusChange?: (connected: boolean) => void
): {
  send: (event: string, payload: unknown) => void;
  close: () => void;
} {
  let closedByCaller = false;
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closedByCaller) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    socket = new WebSocket(url);

    socket.onopen = () => {
      onStatusChange?.(true);
    };
    socket.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as { event?: string; payload?: unknown };
        if (msg.event) {
          onEvent(msg.event, msg.payload);
        }
      } catch {
        // Ignore malformed frame
      }
    };
    socket.onclose = () => {
      onStatusChange?.(false);
      if (!closedByCaller) {
        retryTimer = setTimeout(connect, 2500);
      }
    };
    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return {
    send(event: string, payload: unknown) {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ event, payload }));
      }
    },
    close() {
      closedByCaller = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    },
  };
}
