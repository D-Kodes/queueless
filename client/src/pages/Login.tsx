import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../auth/AuthContext';
import { Button, Card, Input, Logo } from '../components/ui';
import { errorMessage } from '../lib/api';

const DEMO = {
  owner: { email: 'owner@demo.queueless.app', password: 'Demo@12345' },
  staff: { email: 'staff@demo.queueless.app', password: 'Demo@12345' },
};

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preset = DEMO[params.get('demo') as keyof typeof DEMO];
  const [email, setEmail] = useState(preset?.email ?? '');
  const [password, setPassword] = useState(preset?.password ?? '');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(e: FormEvent, creds = { email, password }) {
    e.preventDefault();
    setLoading(true);
    try {
      await login(creds.email, creds.password);
      navigate('/dashboard');
    } catch (err) {
      toast.error(errorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 flex justify-center">
          <Logo className="text-xl" />
        </Link>
        <Card>
          <h1 className="text-lg font-semibold">Log in to your dashboard</h1>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button className="w-full" loading={loading}>Log in</Button>
          </form>
          <div className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-200">
            <div className="mb-2 font-semibold text-slate-700">Just looking around? Use a demo account</div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="flex-1" onClick={(e) => submit(e, DEMO.owner)}>Owner demo</Button>
              <Button size="sm" variant="secondary" className="flex-1" onClick={(e) => submit(e, DEMO.staff)}>Staff demo</Button>
            </div>
          </div>
        </Card>
        <p className="mt-4 text-center text-sm text-slate-600">
          New here? <Link to="/register" className="font-medium text-brand-600">Create your business</Link>
        </p>
      </div>
    </div>
  );
}
