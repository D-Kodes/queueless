export type Role = 'owner' | 'staff';
export type TicketStatus = 'waiting' | 'called' | 'serving' | 'done' | 'no_show' | 'cancelled';

export interface User { _id: string; name: string; email: string; role: Role; business: string; isActive: boolean }
export interface Business { _id: string; name: string; slug: string; category: string; address?: string }

export interface QueueSnapshot {
  id: string;
  name: string;
  description?: string;
  prefix: string;
  isOpen: boolean;
  maxSize: number;
  defaultServiceMinutes: number;
  waitingCount: number;
  avgServiceMinutes: number;
  estimatedWaitMinutes: number;
  nowServing: { code: string; status: TicketStatus; counter?: string }[];
}

export interface Ticket {
  _id: string;
  code: string;
  customerName: string;
  phone?: string;
  note?: string;
  status: TicketStatus;
  counter?: string;
  createdAt: string;
  calledAt?: string;
  servingAt?: string;
  completedAt?: string;
}

export interface TicketView {
  ticket: { id: string; code: string; status: TicketStatus; customerName: string; counter?: string; createdAt: string; calledAt?: string };
  position: number;
  peopleAhead: number;
  etaMinutes: number;
  queue: { id: string; name: string; isOpen: boolean; nowServing: QueueSnapshot['nowServing'] };
  business: { name: string; slug: string };
}

export interface Analytics {
  range: { days: number; timezone: string };
  kpis: {
    total: number; served: number; noShows: number; cancelled: number; noShowRate: number;
    avgWaitMinutes: number | null; p90WaitMinutes: number | null; avgServiceMinutes: number | null;
  };
  daily: { date: string; joined: number; served: number; noShows: number; avgWaitMinutes: number | null }[];
  peakHours: { dayOfWeek: number; hour: number; count: number }[];
  byQueue: { queueId: string; name: string; joined: number; served: number; avgWaitMinutes: number | null }[];
}
