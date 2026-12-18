import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../lib/api';
import type { QueueSnapshot } from '../../lib/types';
import { Spinner } from '../../components/ui';
import { minutes } from '../../lib/format';
import { useLiveInvalidate } from '../../lib/socket';

/** Full-screen "Now serving" board for a TV in the waiting area */
export default function DisplayBoard() {
  const { id = '' } = useParams();
  const { data } = useQuery({
    queryKey: ['display', id],
    queryFn: async () => (await api.get<{ business: { name: string; slug: string }; queue: QueueSnapshot }>(`/public/queues/${id}`)).data,
  });
  useLiveInvalidate({ event: 'queue:subscribe', payload: id }, ['queue:changed'], [['display', id]]);

  if (!data) return <Spinner className="h-screen bg-slate-900" />;
  const { queue, business } = data;
  const joinUrl = `${window.location.origin}/b/${business.slug}`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-900 p-10 text-white">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-2xl text-slate-400">{business.name}</div>
          <div className="text-5xl font-bold">{queue.name}</div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl bg-white p-4 text-slate-900">
          <QRCodeSVG value={joinUrl} size={110} />
          <div className="text-lg font-semibold">Scan to<br />join the queue</div>
        </div>
      </div>
      <div className="mt-10 grid flex-1 gap-8 md:grid-cols-3">
        <div className="rounded-3xl bg-brand-600 p-10 md:col-span-2">
          <div className="text-2xl text-brand-100">Now serving</div>
          <div className="mt-6 space-y-6">
            {queue.nowServing.length === 0 && <div className="text-5xl text-brand-200">–</div>}
            {queue.nowServing.slice(0, 3).map((t) => (
              <div key={t.code} className="flex items-baseline justify-between">
                <span className="text-8xl font-extrabold tracking-tight">{t.code}</span>
                {t.counter && <span className="text-4xl text-brand-100">→ {t.counter}</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-8">
          <div className="flex-1 rounded-3xl bg-slate-800 p-8">
            <div className="text-xl text-slate-400">People waiting</div>
            <div className="mt-2 text-8xl font-bold">{queue.waitingCount}</div>
          </div>
          <div className="flex-1 rounded-3xl bg-slate-800 p-8">
            <div className="text-xl text-slate-400">Estimated wait</div>
            <div className="mt-2 text-6xl font-bold">{minutes(queue.estimatedWaitMinutes)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
