import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bell, Check, Play, RotateCcw, UserPlus, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import type { QueueSnapshot, Ticket, TicketStatus } from '../../lib/types';
import { Button, Card, EmptyState, Input, Spinner, StatusBadge } from '../../components/ui';
import { clock, minutes, timeAgo } from '../../lib/format';
import { useLiveInvalidate } from '../../lib/socket';

interface ConsoleData { queue: QueueSnapshot; tickets: Ticket[]; recent: Ticket[] }

export default function QueueConsole() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [counter, setCounter] = useState(() => localStorage.getItem('ql_counter') ?? 'Desk 1');
  const [walkIn, setWalkIn] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['queue', id],
    queryFn: async () => (await api.get<ConsoleData>(`/queues/${id}`)).data,
  });
  useLiveInvalidate({ event: 'queue:subscribe', payload: id }, ['queue:changed'], [['queue', id]]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['queue', id] });
  const callNext = useMutation({
    mutationFn: async () => (await api.post(`/queues/${id}/call-next`, { counter })).data,
    onSuccess: (res) => {
      if (res.ticket) toast.success(`Called ${res.ticket.code}: ${res.ticket.customerName}`);
      else toast.info('Nobody is waiting');
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const setStatus = useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: TicketStatus }) => api.patch(`/tickets/${ticketId}/status`, { status }),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const addWalkIn = useMutation({
    mutationFn: () => api.post(`/queues/${id}/walk-in`, { customerName: walkIn }),
    onSuccess: (res) => {
      toast.success(`Added ${res.data.ticket.code}`);
      setWalkIn('');
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading || !data) return <Spinner />;
  const active = data.tickets.filter((t) => t.status !== 'waiting');
  const waiting = data.tickets.filter((t) => t.status === 'waiting');
  const act = (ticketId: string, status: TicketStatus) => setStatus.mutate({ ticketId, status });

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> All queues
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{data.queue.name}</h1>
          <p className="text-sm text-slate-500">
            {waiting.length} waiting · ~{minutes(data.queue.avgServiceMinutes)} per customer · {data.queue.isOpen ? 'open' : 'closed to new joins'}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Input
            label="Your desk"
            value={counter}
            onChange={(e) => {
              setCounter(e.target.value);
              localStorage.setItem('ql_counter', e.target.value);
            }}
            className="w-28"
          />
          <Button size="lg" onClick={() => callNext.mutate()} loading={callNext.isPending} disabled={!waiting.length}>
            <Bell className="size-5" /> Call next
          </Button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <section>
            <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">At the desk</h2>
            {active.length === 0 ? (
              <EmptyState icon={<Bell className="size-7" />} title="Nobody called yet">Press "Call next" to invite the next customer.</EmptyState>
            ) : (
              <div className="space-y-3">
                {active.map((t) => (
                  <Card key={t._id} className="flex flex-wrap items-center justify-between gap-3 ring-2 ring-brand-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-bold text-brand-700">{t.code}</span>
                        <StatusBadge status={t.status} />
                      </div>
                      <div className="text-sm text-slate-600">
                        {t.customerName} {t.counter && <>· {t.counter}</>} · called {timeAgo(t.calledAt)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {t.status === 'called' && (
                        <>
                          <Button size="sm" onClick={() => act(t._id, 'serving')}><Play className="size-4" /> Start</Button>
                          <Button size="sm" variant="secondary" onClick={() => act(t._id, 'waiting')} title="Put back in line"><RotateCcw className="size-4" /></Button>
                          <Button size="sm" variant="danger" onClick={() => act(t._id, 'no_show')}><UserX className="size-4" /> No-show</Button>
                        </>
                      )}
                      {t.status === 'serving' && (
                        <Button size="sm" variant="success" onClick={() => act(t._id, 'done')}><Check className="size-4" /> Done</Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">Waiting ({waiting.length})</h2>
            <Card className="p-0">
              {waiting.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">The line is empty.</p>
              ) : (
                <ol className="divide-y divide-slate-100">
                  {waiting.map((t, i) => (
                    <li key={t._id} className="flex items-center justify-between px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-right text-sm text-slate-400">{i + 1}</span>
                        <span className="font-semibold">{t.code}</span>
                        <span className="text-sm text-slate-600">{t.customerName}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-slate-400">joined {timeAgo(t.createdAt)}</span>
                        <button onClick={() => act(t._id, 'cancelled')} className="text-xs text-slate-400 hover:text-rose-600">Remove</button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="flex items-center gap-2 font-semibold"><UserPlus className="size-4" /> Add a walk-in</h2>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (walkIn.trim()) addWalkIn.mutate();
              }}
            >
              <Input placeholder="Customer name" value={walkIn} onChange={(e) => setWalkIn(e.target.value)} />
              <Button loading={addWalkIn.isPending}>Add</Button>
            </form>
          </Card>
          <Card>
            <h2 className="font-semibold">Recently finished</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {data.recent.length === 0 && <li className="text-slate-400">Nothing yet today.</li>}
              {data.recent.map((t) => (
                <li key={t._id} className="flex items-center justify-between">
                  <span><b>{t.code}</b> <span className="text-slate-500">{t.customerName}</span></span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status={t.status} />
                    <span className="text-xs text-slate-400">{clock(t.completedAt)}</span>
                    {t.status === 'no_show' && (
                      <button className="text-xs text-brand-600" onClick={() => act(t._id, 'waiting')}>Re-queue</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
