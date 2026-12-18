import { QRCodeSVG } from 'qrcode.react';
import { Copy, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../auth/AuthContext';
import { Button, Card } from '../../components/ui';

export default function Share() {
  const { business } = useAuth();
  if (!business) return null;
  const url = `${window.location.origin}/b/${business.slug}`;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold tracking-tight">QR code & links</h1>
      <p className="text-sm text-slate-500">Print this and stick it at your entrance. Customers scan it to join a queue.</p>
      <Card className="mt-6 flex flex-col items-center gap-6 py-10 print:shadow-none print:ring-0">
        <div className="text-center">
          <div className="text-2xl font-bold">{business.name}</div>
          <div className="text-slate-500">Scan to join the queue, no app needed</div>
        </div>
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <QRCodeSVG value={url} size={240} level="M" marginSize={1} />
        </div>
        <code className="rounded bg-slate-100 px-3 py-1 text-sm">{url}</code>
        <div className="flex gap-2 print:hidden">
          <Button
            variant="secondary"
            onClick={() => {
              navigator.clipboard.writeText(url);
              toast.success('Link copied');
            }}
          >
            <Copy className="size-4" /> Copy link
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" /> Print poster
          </Button>
        </div>
      </Card>
    </div>
  );
}
