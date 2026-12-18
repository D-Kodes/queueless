import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Clock, MapPin, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import type { Business, QueueSnapshot } from '../../lib/types';
import { Button, Card, Input, Logo, Spinner } from '../../components/ui';
import { minutes } from '../../lib/format';
import { saveTicket } from '../../lib/myTickets';
import { useLiveInvalidate } from '../../lib/socket';

export default function BusinessPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<QueueSnapshot | null>(null);
  const [form, setForm] = useState({ customerName: '', phone: '' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-business', slug],
    queryFn: async () => (await api.get<{ business: Business; queues: QueueSnapshot[] }>(`/public/businesses/${slug}`)).data,
    refetchInterval: 30_000,
  });
  // Live wait times: listen to every queue of this business
  const firstQueue = data?.queues[0]?.id;
  useLiveInvalidate(firstQueue ? { event: 'queue:subscribe', payload: firstQueue } : null, ['queue:changed'], [['public-business', slug]]);

  const join = useMutation({
    mutationFn: async () =>
      (await api.post<{ ticketId: string; accessToken: string; code: string }>(`/public/queues/${selected!.id}/join`, form)).data,
    onSuccess: (t) => {
      saveTicket({ id: t.ticketId, token: t.accessToken, code: t.code, queueName: selected!.name, businessName: data!.business.name, at: Date.now() });
      navigate(`/t/${t.ticketId}?token=${t.accessToken}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <Spinner className="h-screen" />;
  if (error || !data) return <div className="p-10 text-center text-slate-600">We couldn't find this business.</div>;

  return (
    <div className="mx-auto min-h-screen max-w-md px-4 py-8">
      <Logo className="text-sm" />
      <h1 className="mt-6 text-2xl font-bold tracking-tight">{data.business.name}</h1>
      {data.business.address && (
        <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin className="size-4" /> {data.business.address}</p>
      )}

      <h2 className="mt-8 text-sm font-semibold tracking-wide text-slate-500 uppercase">What do you need today?</h2>
      <div className="mt-3 space-y-3">
        {data.queues.map((q) => (
          <button
            key={q.id}
            disabled={!q.isOpen}
            onClick={() => setSelected(q)}
            className={`w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition disabled:opacity-50 ${
              selected?.id === q.id ? 'ring-2 ring-brand-500' : 'ring-slate-200 hover:ring-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">{q.name}</span>
              {!q.isOpen && <span className="text-xs font-medium text-slate-500">Closed</span>}
            </div>
            {q.description && <p className="text-sm text-slate-500">{q.description}</p>}
            <div className="mt-2 flex gap-4 text-sm text-slate-600">
              <span className="flex items-center gap-1"><Users className="size-4" /> {q.waitingCount} waiting</span>
              <span className="flex items-center gap-1"><Clock className="size-4" /> ~{minutes(q.estimatedWaitMinutes)}</span>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <Card className="mt-6">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              join.mutate();
            }}
            className="space-y-4"
          >
            <div className="text-sm text-slate-600">Joining <b>{selected.name}</b></div>
            <Input label="Your name" required autoFocus value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
            <Input label="Phone (optional)" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" />
            <Button size="lg" className="w-full" loading={join.isPending}>Get my ticket</Button>
            <p className="text-center text-xs text-slate-500">Keep this page open. We'll buzz you when it's your turn.</p>
          </form>
        </Card>
      )}
    </div>
  );
}
