import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../lib/api';
import type { Analytics as AnalyticsData } from '../../lib/types';
import { Card, Spinner } from '../../components/ui';
import { minutes } from '../../lib/format';

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Analytics() {
  const [days, setDays] = useState(14);
  const { data, isLoading } = useQuery({
    queryKey: ['analytics', days],
    queryFn: async () => (await api.get<AnalyticsData>('/analytics', { params: { days, tz } })).data,
  });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
          <p className="text-sm text-slate-500">Times shown in {tz}</p>
        </div>
        <div className="flex rounded-lg bg-white p-1 ring-1 ring-slate-200">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-md px-3 py-1 text-sm font-medium ${d === days ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      {isLoading || !data ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Kpi label="Customers" value={String(data.kpis.total)} />
            <Kpi label="Served" value={String(data.kpis.served)} />
            <Kpi label="Avg wait" value={minutes(data.kpis.avgWaitMinutes)} />
            <Kpi label="90% waited under" value={minutes(data.kpis.p90WaitMinutes)} />
            <Kpi label="No-show rate" value={`${data.kpis.noShowRate}%`} tone={data.kpis.noShowRate > 10 ? 'bad' : undefined} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Customers per day</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer>
                  <BarChart data={data.daily}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={12} />
                    <YAxis fontSize={12} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="served" name="Served" stackId="a" fill="#4f46e5" />
                    <Bar dataKey="noShows" name="No-shows" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <h2 className="font-semibold">Average wait (minutes)</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer>
                  <LineChart data={data.daily}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Line type="monotone" dataKey="avgWaitMinutes" name="Avg wait" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <h2 className="font-semibold">When are you busiest?</h2>
              <p className="text-sm text-slate-500">Customers joining, by weekday and hour. Use it to plan staff shifts.</p>
              <Heatmap cells={data.peakHours} />
            </Card>
            <Card>
              <h2 className="font-semibold">By queue</h2>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr><th className="py-1">Queue</th><th>Joined</th><th>Avg wait</th></tr>
                </thead>
                <tbody>
                  {data.byQueue.map((q) => (
                    <tr key={q.queueId} className="border-t border-slate-100">
                      <td className="py-2 font-medium">{q.name}</td>
                      <td>{q.joined}</td>
                      <td>{minutes(q.avgWaitMinutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone === 'bad' ? 'text-rose-600' : ''}`}>{value}</div>
    </Card>
  );
}

function Heatmap({ cells }: { cells: AnalyticsData['peakHours'] }) {
  const hours = cells.map((c) => c.hour);
  if (!hours.length) return <p className="mt-4 text-sm text-slate-400">No data yet.</p>;
  const minH = Math.min(...hours);
  const maxH = Math.max(...hours);
  const max = Math.max(...cells.map((c) => c.count));
  const get = (d: number, h: number) => cells.find((c) => c.dayOfWeek === d && c.hour === h)?.count ?? 0;
  const range = Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i);

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="text-xs">
        <thead>
          <tr>
            <th />
            {range.map((h) => (
              <th key={h} className="px-0.5 font-normal text-slate-400">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((day, i) => (
            <tr key={day}>
              <td className="pr-2 text-slate-500">{day}</td>
              {range.map((h) => {
                const v = get(i + 1, h);
                return (
                  <td key={h} className="p-0.5">
                    <div
                      title={`${day} ${h}:00 · ${v} customers`}
                      className="size-6 rounded"
                      style={{ background: v ? `rgb(79 70 229 / ${0.12 + (v / max) * 0.88})` : '#f1f5f9' }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
