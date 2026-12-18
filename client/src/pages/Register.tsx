import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../auth/AuthContext';
import { Button, Card, Input, Logo } from '../components/ui';
import { errorMessage } from '../lib/api';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', businessName: '', category: 'clinic' });
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
      toast.success('Your business is ready. Create your first queue!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not create account'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-8 flex justify-center">
          <Logo className="text-xl" />
        </Link>
        <Card>
          <h1 className="text-lg font-semibold">Set up your business</h1>
          <p className="text-sm text-slate-500">Free, takes 30 seconds.</p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <Input label="Business name" required value={form.businessName} onChange={set('businessName')} placeholder="e.g. Smile Dental Care" />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Type</span>
              <select value={form.category} onChange={set('category')} className="w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-300">
                {['clinic', 'salon', 'government', 'restaurant', 'retail', 'other'].map((c) => (
                  <option key={c} value={c} className="capitalize">{c}</option>
                ))}
              </select>
            </label>
            <Input label="Your name" required value={form.name} onChange={set('name')} />
            <Input label="Email" type="email" required value={form.email} onChange={set('email')} />
            <Input label="Password" type="password" required minLength={8} value={form.password} onChange={set('password')} placeholder="At least 8 characters" />
            <Button className="w-full" loading={loading}>Create account</Button>
          </form>
        </Card>
        <p className="mt-4 text-center text-sm text-slate-600">
          Already have an account? <Link to="/login" className="font-medium text-brand-600">Log in</Link>
        </p>
      </div>
    </div>
  );
}
