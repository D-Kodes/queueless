import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import clsx from 'clsx';
import { api, errorMessage } from '../../lib/api';
import type { TicketView } from '../../lib/types';
import { Button, Logo, Spinner } from '../../components/ui';
import { alertCustomer, minutes } from '../../lib/format';
import { useLiveInvalidate } from '../../lib/socket';

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

export default function TicketTracker() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const qc = useQueryClient();
  const key = ['ticket', id];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<TicketView>(`/public/tickets/${id}`, { params: { token } })).data,
    refetchInterval: 60_000, // safety net if the socket drops
  });

  // Ticket room tells us about our own ticket; queue room tells us when people ahead move
  useLiveInvalidate({ event: 'ticket:subscribe', payload: { ticketId: id, token } }, ['ticket:changed'], [key], (d) => {
    if ((d as { status: string }).status === 'called') alertCustomer();
  });
  useLiveInvalidate(data ? { event: 'queue:subscribe', payload: data.queue.id } : null, ['queue:changed'], [key]);

  // Browser notification if the tab is in the background
  const prev = useRef<string | undefined>(undefined);
  useEffect(() => {
    const status = data?.ticket.status;
    if (prev.current && prev.current !== 'called' && status === 'called' && document.hidden && Notification.permission === 'granted') {
      new Notification(`It's your turn! ${data!.ticket.code}`, { body: data!.ticket.counter ? `Please go to ${data!.ticket.counter}` : undefined });
    }
    prev.current = status;
  }, [data]);

  const cancel = useMutation({
    mutationFn: async () => (await api.post<TicketView>(`/public/tickets/${id}/cancel`, null, { params: { token } })).data,
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <Spinner className="h-screen" />;
  if (error || !data) return <div className="p-10 text-center text-slate-600">This ticket link is invalid or has expired.</div>;
  const { ticket } = data;
  const isCalled = ticket.status === 'called' || ticket.status === 'serving';

  return (
    <div className={clsx('min-h-screen transition-colors', isCalled ? 'bg-brand-600 text-white' : 'bg-slate-50')}>
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-8 text-center">
        <Logo className={clsx('text-sm', isCalled && '[&_span]:text-white')} />
        <div className={clsx('mt-6 text-sm', isCalled ? 'text-brand-100' : 'text-slate-500')}>
          {data.business.name} · {data.queue.name}
        </div>
        <div className={clsx('mt-6 text-sm', isCalled ? 'text-brand-100' : 'text-slate-500')}>Your ticket</div>
        <div className={clsx('text-6xl font-extrabold tracking-tight', !isCalled && 'text-brand-600')}>{ticket.code}</div>

        {ticket.status === 'waiting' && (
          <>
            <div className="pulse-ring mt-10 flex size-40 flex-col items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-200">
              <div className="text-5xl font-bold">{ordinal(data.position)}</div>
              <div className="text-sm text-slate-500">in line</div>
            </div>
            <p className="mt-8 text-lg">
              {data.peopleAhead === 0 ? "You're next!" : <>About <b>{minutes(data.etaMinutes)}</b> to go</>}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Now serving: {data.queue.nowServing.map((t) => t.code).join(', ') || '–'}
            </p>
            {'Notification' in window && Notification.permission === 'default' && (
              <Button variant="secondary" className="mt-6" onClick={() => Notification.requestPermission()}>
                <BellRing className="size-4" /> Notify me even if I switch apps
              </Button>
            )}
            <button onClick={() => cancel.mutate()} className="mt-10 text-sm text-slate-400 underline hover:text-rose-600">
              I don't need this anymore. Leave the queue
            </button>
          </>
        )}

        {isCalled && (
          <div className="mt-10">
            <BellRing className="mx-auto size-16 animate-bounce" />
            <div className="mt-4 text-3xl font-bold">{ticket.status === 'serving' ? "You're being served" : "It's your turn!"}</div>
            {ticket.counter && <div className="mt-2 text-xl">Please go to <b>{ticket.counter}</b></div>}
          </div>
        )}

        {ticket.status === 'done' && (
          <div className="mt-10">
            <CheckCircle2 className="mx-auto size-16 text-emerald-500" />
            <div className="mt-4 text-2xl font-bold">All done. Thanks for visiting!</div>
          </div>
        )}

        {(ticket.status === 'cancelled' || ticket.status === 'no_show') && (
          <div className="mt-10">
            <XCircle className="mx-auto size-16 text-slate-400" />
            <div className="mt-4 text-xl font-semibold">
              {ticket.status === 'cancelled' ? 'You left the queue' : 'We missed you. Please ask at the desk.'}
            </div>
            <Link to={`/b/${data.business.slug}`} className="mt-6 inline-block text-brand-600 underline">Join again</Link>
          </div>
        )}
      </div>
    </div>
  );
}
