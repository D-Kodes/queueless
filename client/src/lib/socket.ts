import { io, type Socket } from 'socket.io-client';
import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';

let socket: Socket | null = null;
export function getSocket() {
  socket ??= io({ transports: ['websocket', 'polling'] });
  return socket;
}

type Sub = { event: 'staff:subscribe'; payload: string } | { event: 'queue:subscribe'; payload: string } | {
  event: 'ticket:subscribe';
  payload: { ticketId: string; token: string };
};

/**
 * Subscribes to a socket room and invalidates the given React Query keys whenever the
 * server says something changed. REST stays the single source of truth; the socket
 * just tells us *when* to refetch. Re-subscribes automatically after reconnects.
 */
export function useLiveInvalidate(sub: Sub | null, events: string[], keys: QueryKey[], onEvent?: (data: unknown) => void) {
  const qc = useQueryClient();
  const subKey = JSON.stringify(sub);
  const keysKey = JSON.stringify(keys);

  useEffect(() => {
    if (!sub) return;
    const s = getSocket();
    const subscribe = () => s.emit(sub.event, sub.payload);
    subscribe();
    s.on('connect', subscribe);
    const handler = (data: unknown) => {
      for (const key of JSON.parse(keysKey) as QueryKey[]) qc.invalidateQueries({ queryKey: key });
      onEvent?.(data);
    };
    events.forEach((e) => s.on(e, handler));
    return () => {
      s.off('connect', subscribe);
      events.forEach((e) => s.off(e, handler));
      if (sub.event === 'queue:subscribe') s.emit('queue:unsubscribe', sub.payload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subKey, keysKey]);
}
