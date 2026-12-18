/** Customers have no account: remember their tickets on this device so they can find them again */
const KEY = 'ql_my_tickets';
export interface SavedTicket { id: string; token: string; code: string; queueName: string; businessName: string; at: number }

export function saveTicket(t: SavedTicket) {
  const all = listTickets().filter((x) => x.id !== t.id);
  localStorage.setItem(KEY, JSON.stringify([t, ...all].slice(0, 10)));
}
export function listTickets(): SavedTicket[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedTicket[];
    return all.filter((t) => Date.now() - t.at < 864e5);
  } catch {
    return [];
  }
}
