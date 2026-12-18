import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, ListPlus, Monitor, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import type { QueueSnapshot } from '../../lib/types';
import { Button, Card, EmptyState, Input, Spinner } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { minutes } from '../../lib/format';

export default function Queues() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ['queues'],
    queryFn: async () => (await api.get<{ queues: QueueSnapshot[] }>('/queues')).data.queues,
  });

  const toggle = useMutation({
    mutationFn: (q: QueueSnapshot) => api.patch(`/queues/${q.id}`, { isOpen: !q.isOpen }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['queues'] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <Spinner />;
  const totalWaiting = data?.reduce((s, q) => s + q.waitingCount, 0) ?? 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Queues</h1>
          <p className="text-sm text-slate-500">
            {totalWaiting} {totalWaiting === 1 ? 'person' : 'people'} waiting right now · updates live
          </p>
        </div>
        {user?.role === 'owner' && (
          <Button onClick={() => setShowForm((s) => !s)}>
            <Plus className="size-4" /> New queue
          </Button>
        )}
      </div>

      {showForm && <NewQueueForm onDone={() => setShowForm(false)} />}

      {data?.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={<ListPlus className="size-8" />} title="No queues yet">
            Create a queue for each service you offer, like "Consultation" or "Billing".
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {data?.map((q) => (
            <Card key={q.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{q.name}</h2>
                  {q.description && <p className="text-sm text-slate-500">{q.description}</p>}
                </div>
                <button
                  onClick={() => toggle.mutate(q)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                    q.isOpen ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'
                  }`}
                  title="Toggle open/closed"
                >
                  {q.isOpen ? '● Open' : '○ Closed'}
                </button>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                <Stat icon={<Users className="size-4" />} label="Waiting" value={String(q.waitingCount)} />
                <Stat icon={<Clock className="size-4" />} label="Est. wait" value={minutes(q.estimatedWaitMinutes)} />
                <Stat icon={<Clock className="size-4" />} label="Avg service" value={minutes(q.avgServiceMinutes)} />
              </div>
              <div className="mt-4 text-sm text-slate-600">
                Now serving:{' '}
                {q.nowServing.length ? (
                  <b className="text-brand-700">{q.nowServing.map((t) => t.code).join(', ')}</b>
                ) : (
                  <span className="text-slate-400">nobody</span>
                )}
              </div>
              <div className="mt-5 flex gap-2">
                <Link to={`/dashboard/queues/${q.id}`} className="flex-1">
                  <Button className="w-full">Open console</Button>
                </Link>
                <a href={`/display/${q.id}`} target="_blank" rel="noreferrer" title="TV display">
                  <Button variant="secondary">
                    <Monitor className="size-4" />
                  </Button>
                </a>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2 py-3">
      <div className="flex items-center justify-center gap-1 text-xs text-slate-500">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}

function NewQueueForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', description: '', prefix: 'A', defaultServiceMinutes: '10' });
  const create = useMutation({
    mutationFn: () => api.post('/queues', { ...form, defaultServiceMinutes: Number(form.defaultServiceMinutes), description: form.description || undefined }),
    onSuccess: () => {
      toast.success('Queue created');
      qc.invalidateQueries({ queryKey: ['queues'] });
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <Card className="mt-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input label="Queue name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="General Consultation" />
        <Input label="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Input label="Ticket prefix" maxLength={3} value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })} />
        <Input label="Typical minutes per customer" type="number" min={1} max={240} value={form.defaultServiceMinutes} onChange={(e) => setForm({ ...form, defaultServiceMinutes: e.target.value })} />
        <div className="flex gap-2 sm:col-span-2">
          <Button loading={create.isPending}>Create queue</Button>
          <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}
