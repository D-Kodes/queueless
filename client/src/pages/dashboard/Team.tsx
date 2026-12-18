import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';
import type { User } from '../../lib/types';
import { Button, Card, Input, Spinner } from '../../components/ui';

export default function Team() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const { data, isLoading } = useQuery({
    queryKey: ['team'],
    queryFn: async () => (await api.get<{ members: User[] }>('/team')).data.members,
  });
  const add = useMutation({
    mutationFn: () => api.post('/team', form),
    onSuccess: () => {
      toast.success('Staff account created. Share the login details with them.');
      setForm({ name: '', email: '', password: '' });
      qc.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const toggle = useMutation({
    mutationFn: (m: User) => api.patch(`/team/${m._id}`, { isActive: !m.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team'] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold tracking-tight">Team</h1>
      <p className="text-sm text-slate-500">Staff can run queues. Only owners can change settings, see analytics and manage the team.</p>

      <Card className="mt-6">
        <h2 className="font-semibold">Add a staff member</h2>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <Input placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Temporary password" type="text" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Button className="sm:col-span-3 sm:justify-self-start" loading={add.isPending}>Add staff</Button>
        </form>
      </Card>

      <Card className="mt-6 p-0">
        {isLoading ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data?.map((m) => (
              <li key={m._id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="font-medium">
                    {m.name} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs capitalize text-slate-600">{m.role}</span>
                  </div>
                  <div className="text-sm text-slate-500">{m.email}</div>
                </div>
                {m.role === 'staff' && (
                  <Button size="sm" variant={m.isActive ? 'secondary' : 'primary'} onClick={() => toggle.mutate(m)}>
                    {m.isActive ? 'Deactivate' : 'Reactivate'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
