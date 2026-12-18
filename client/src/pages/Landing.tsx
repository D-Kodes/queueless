import { Link } from 'react-router';
import { BarChart3, BellRing, QrCode, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { Logo } from '../components/ui';
import { listTickets } from '../lib/myTickets';

const features = [
  { icon: QrCode, title: 'Scan to join', text: 'Customers scan a QR code at the door. No app, no sign-up.' },
  { icon: Smartphone, title: 'Live position on their phone', text: 'Position and wait time update in real time over WebSockets.' },
  { icon: BellRing, title: "Alert when it's their turn", text: 'A sound and vibration as soon as staff call the ticket, so people can wait anywhere.' },
  { icon: Zap, title: 'One-tap staff console', text: 'Call next, start, finish, or mark a no-show. Safe with several desks at once.' },
  { icon: BarChart3, title: 'Wait-time analytics', text: 'Average and p90 waits, no-show rate and peak hours, to plan staffing.' },
  { icon: ShieldCheck, title: 'Built like production', text: 'JWT rotation, role-based access, multi-tenant isolation, rate limits, tests and CI.' },
];

export default function Landing() {
  const mine = listTickets();
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo className="text-lg" />
        <nav className="flex items-center gap-3 text-sm">
          <Link to="/login" className="font-medium text-slate-600 hover:text-slate-900">Log in</Link>
          <Link to="/register" className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700">
            Start free
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-10 pb-20 md:grid-cols-2 md:pt-20">
        <div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            For clinics, salons, service centres and government counters
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 md:text-5xl">
            Nobody should spend an hour in a waiting room.
          </h1>
          <p className="mt-5 text-lg text-slate-600">
            QueueLess turns any line into a virtual queue. Customers join from their phone, see exactly how long
            they'll wait, and get pinged when it's their turn. Staff serve faster and owners finally see where time goes.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/b/sunrise-clinic" className="rounded-lg bg-brand-600 px-5 py-3 font-semibold text-white shadow-sm hover:bg-brand-700">
              Try it as a customer →
            </Link>
            <Link to="/login?demo=owner" className="rounded-lg px-5 py-3 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50">
              Open the staff dashboard
            </Link>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Tip: open the customer view on your phone and the dashboard on your laptop, then press "Call next".
          </p>
          {mine.length > 0 && (
            <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200">
              <div className="font-semibold text-amber-900">Your tickets on this device</div>
              {mine.map((t) => (
                <Link key={t.id} to={`/t/${t.id}?token=${t.token}`} className="mt-1 block text-amber-800 underline">
                  {t.code} · {t.queueName} at {t.businessName}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-brand-100 to-sky-100 blur-2xl" />
          <div className="relative mx-auto w-72 rounded-[2.5rem] bg-slate-900 p-3 shadow-2xl">
            <div className="rounded-[2rem] bg-white px-6 py-10 text-center">
              <div className="text-xs font-medium text-slate-500">Sunrise Family Clinic · General Consultation</div>
              <div className="mt-6 text-sm text-slate-500">Your ticket</div>
              <div className="text-5xl font-extrabold tracking-tight text-brand-600">A-014</div>
              <div className="mx-auto mt-6 flex size-28 items-center justify-center rounded-full bg-brand-50 pulse-ring">
                <div>
                  <div className="text-3xl font-bold">3rd</div>
                  <div className="text-xs text-slate-500">in line</div>
                </div>
              </div>
              <div className="mt-6 text-sm text-slate-600">
                About <b>24 min</b>. Grab a coffee, we'll buzz you.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">Everything a busy front desk needs</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                <Icon className="size-6 text-brand-600" />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="py-8 text-center text-sm text-slate-500">
        Built with MongoDB · Express · React · Node.js · Socket.io · TypeScript
      </footer>
    </div>
  );
}
