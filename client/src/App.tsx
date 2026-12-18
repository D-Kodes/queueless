import { lazy, Suspense } from 'react';
import { createBrowserRouter, Link, RouterProvider } from 'react-router';
import DashboardLayout from './components/DashboardLayout';
import { Spinner } from './components/ui';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Queues from './pages/dashboard/Queues';
import QueueConsole from './pages/dashboard/QueueConsole';
import Share from './pages/dashboard/Share';
import Team from './pages/dashboard/Team';
import BusinessPage from './pages/public/BusinessPage';
import TicketTracker from './pages/public/TicketTracker';
import DisplayBoard from './pages/public/DisplayBoard';

// Charts are heavy: load them only when an owner opens analytics
const Analytics = lazy(() => import('./pages/dashboard/Analytics'));

const NotFound = () => (
  <div className="flex h-screen flex-col items-center justify-center gap-3">
    <div className="text-5xl font-bold">404</div>
    <Link to="/" className="text-brand-600 underline">Back home</Link>
  </div>
);

const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  { path: '/b/:slug', element: <BusinessPage /> },
  { path: '/t/:id', element: <TicketTracker /> },
  { path: '/display/:id', element: <DisplayBoard /> },
  {
    path: '/dashboard',
    element: <DashboardLayout />,
    children: [
      { index: true, element: <Queues /> },
      { path: 'queues/:id', element: <QueueConsole /> },
      { path: 'share', element: <Share /> },
      { path: 'team', element: <Team /> },
      { path: 'analytics', element: <Suspense fallback={<Spinner />}><Analytics /></Suspense> },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
