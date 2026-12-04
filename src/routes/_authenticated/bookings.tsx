import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSecondsLeft } from "@/components/Countdown";
import { cancelBooking, cancelHold, myStuffQuery } from "@/lib/booking";

export const Route = createFileRoute("/_authenticated/bookings")({
  head: () => ({ meta: [{ title: "My bookings — Seatline" }] }),
  component: BookingsPage,
});

type Ev = { title: string; venue: string; starts_at: string } | null;

function BookingsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery(myStuffQuery);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["mine"] }); qc.invalidateQueries({ queryKey: ["events"] }); };
  const cb = useMutation({ mutationFn: cancelBooking, onSuccess: () => { toast("Booking cancelled — seats returned"); refresh(); }, onError: (e) => toast.error(e.message) });
  const ch = useMutation({ mutationFn: cancelHold, onSuccess: () => { toast("Hold released"); refresh(); }, onError: (e) => toast.error(e.message) });

  const holds = (data?.holds ?? []).filter((h) => h.status === "held");
  const bookings = data?.bookings ?? [];
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-4xl font-bold">My bookings</h1>
      {isLoading && <div className="mt-8 h-40 animate-pulse rounded-3xl bg-muted" />}
      <section className="mt-10">
        <h2 className="text-sm uppercase tracking-widest text-muted-foreground">Active holds</h2>
        <div className="mt-4 space-y-3">
          {holds.length === 0 && <p className="text-muted-foreground">No active holds.</p>}
          {holds.map((h) => <HoldRow key={h.id} h={h} ev={h.events as Ev} onCancel={() => ch.mutate(h.id)} />)}
        </div>
      </section>
      <section className="mt-12">
        <h2 className="text-sm uppercase tracking-widest text-muted-foreground">Bookings</h2>
        <div className="mt-4 space-y-3">
          {bookings.length === 0 && <p className="text-muted-foreground">No bookings yet.</p>}
          {bookings.map((b, i) => {
            const ev = b.events as Ev;
            const active = b.status === "confirmed";
            return (
              <div key={b.id} className={`animate-float-up grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-2xl glass p-5 ${active ? "" : "opacity-50"}`} style={{ animationDelay: `${i * 0.05}s` }}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{ev?.title}</p>
                  <p className="text-sm text-muted-foreground">{b.seats} seat{b.seats > 1 ? "s" : ""}{ev ? ` · ${format(new Date(ev.starts_at), "d MMM, HH:mm")}` : ""} · {active ? "Confirmed" : "Cancelled"}</p>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">#{b.id.slice(0, 8)}</p>
                </div>
                {active && <Button variant="outline" size="sm" className="rounded-full" disabled={cb.isPending} onClick={() => cb.mutate(b.id)}>Cancel</Button>}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function HoldRow({ h, ev, onCancel }: { h: { id: string; seats: number; expires_at: string }; ev: Ev; onCancel: () => void }) {
  const s = useSecondsLeft(h.expires_at);
  if (s === 0) return null;
  return (
    <div className="animate-float-up grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-2xl glass p-5">
      <div className="min-w-0">
        <p className="truncate font-semibold">{ev?.title}</p>
        <p className="text-sm text-muted-foreground">{h.seats} seat{h.seats > 1 ? "s" : ""} · expires in <span className="tabular-nums text-warning">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span></p>
      </div>
      <Button variant="outline" size="sm" className="rounded-full" onClick={onCancel}>Release</Button>
    </div>
  );
}
