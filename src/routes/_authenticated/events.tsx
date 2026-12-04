import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { format } from "date-fns";
import { CalendarDays, MapPin, Minus, Plus, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CountdownRing, useSecondsLeft } from "@/components/Countdown";
import { CATEGORY_EMOJI, cancelHold, confirmHold, createHold, eventsQuery, type EventRow } from "@/lib/booking";

export const Route = createFileRoute("/_authenticated/events")({
  head: () => ({ meta: [{ title: "Events — Seatline" }] }),
  component: EventsPage,
});

function EventsPage() {
  const { data: events = [], isLoading } = useQuery(eventsQuery);
  const [selected, setSelected] = useState<EventRow | null>(null);
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><span className="live-dot size-2 rounded-full bg-success" /> Live availability</p>
          <h1 className="mt-2 text-4xl font-bold">Upcoming events</h1>
        </div>
        <CreateEventDialog />
      </div>
      {isLoading ? (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-64 animate-pulse rounded-3xl bg-muted" />)}</div>
      ) : events.length === 0 ? (
        <div className="mt-16 rounded-3xl glass p-12 text-center">
          <p className="text-lg">No events yet.</p>
          <p className="mt-1 text-muted-foreground">Create the first one with a fixed number of seats.</p>
        </div>
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e, i) => <EventCard key={e.id} e={e} index={i} onBook={() => setSelected(e)} />)}
        </div>
      )}
      <HoldDialog event={selected} onClose={() => setSelected(null)} />
    </main>
  );
}

function EventCard({ e, index, onBook }: { e: EventRow; index: number; onBook: () => void }) {
  const pct = Math.round(((e.capacity - e.available) / e.capacity) * 100);
  const soldOut = e.available === 0;
  return (
    <article className="animate-float-up group relative overflow-hidden rounded-3xl glass p-6 transition duration-300 hover:-translate-y-1 hover:shadow-glow" style={{ animationDelay: `${index * 0.06}s` }}>
      <div className="absolute -right-10 -top-10 size-32 rounded-full bg-gradient-primary opacity-20 blur-2xl transition group-hover:opacity-40" />
      <div className="flex items-center justify-between">
        <span className="text-3xl">{CATEGORY_EMOJI[e.category] ?? "🎟️"}</span>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${soldOut ? "bg-destructive/20 text-destructive" : e.available <= e.capacity * 0.2 ? "bg-warning/20 text-warning" : "bg-success/15 text-success"}`}>
          {soldOut ? "Sold out" : `${e.available} left`}
        </span>
      </div>
      <h2 className="mt-4 truncate text-xl font-bold">{e.title}</h2>
      <div className="mt-3 space-y-1 text-sm text-muted-foreground">
        <p className="flex items-center gap-2"><CalendarDays className="size-4 shrink-0" />{format(new Date(e.starts_at), "EEE d MMM · HH:mm")}</p>
        {e.venue && <p className="flex min-w-0 items-center gap-2"><MapPin className="size-4 shrink-0" /><span className="truncate">{e.venue}</span></p>}
      </div>
      <div className="mt-5">
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-gradient-primary transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{e.capacity - e.available} of {e.capacity} seats taken</p>
      </div>
      <Button onClick={onBook} disabled={soldOut} className="mt-5 w-full rounded-full bg-gradient-primary text-primary-foreground">
        {soldOut ? "Sold out" : "Hold seats"}
      </Button>
    </article>
  );
}

type Hold = { id: string; expires_at: string; seats: number };

function HoldDialog({ event, onClose }: { event: EventRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [seats, setSeats] = useState(1);
  const [hold, setHold] = useState<Hold | null>(null);
  const [booked, setBooked] = useState(false);
  const keyRef = useRef<string | null>(null);
  const left = useSecondsLeft(hold?.expires_at);
  const expired = !!hold && left === 0 && !booked;

  const reset = () => { setSeats(1); setHold(null); setBooked(false); keyRef.current = null; };
  const refresh = () => { qc.invalidateQueries({ queryKey: ["events"] }); qc.invalidateQueries({ queryKey: ["mine"] }); };

  const holdM = useMutation({
    mutationFn: () => createHold(event!.id, seats),
    onSuccess: (h) => { setHold(h as Hold); keyRef.current = crypto.randomUUID(); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const confirmM = useMutation({
    // Same idempotency key on every retry of this hold, so retries return the same booking.
    mutationFn: () => confirmHold(hold!.id, keyRef.current!),
    onSuccess: () => { setBooked(true); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const cancelM = useMutation({
    mutationFn: () => cancelHold(hold!.id),
    onSuccess: () => { toast("Hold released"); refresh(); reset(); onClose(); },
    onError: (e) => toast.error(e.message),
  });

  const close = () => {
    if (hold && !booked && !expired) cancelM.mutate();
    else { reset(); onClose(); refresh(); }
  };

  return (
    <Dialog open={!!event} onOpenChange={(o) => !o && close()}>
      <DialogContent className="glass max-w-md rounded-3xl">
        {event && (
          <>
            <DialogHeader><DialogTitle className="font-display text-2xl">{event.title}</DialogTitle></DialogHeader>
            {booked ? (
              <div className="animate-pop py-6 text-center">
                <PartyPopper className="mx-auto size-14 text-primary" />
                <h3 className="mt-4 text-2xl font-bold">You're in!</h3>
                <p className="mt-2 text-muted-foreground">{hold?.seats} seat{hold!.seats > 1 ? "s" : ""} booked.</p>
                <Button asChild className="mt-6 rounded-full bg-gradient-primary text-primary-foreground"><Link to="/bookings">View my bookings</Link></Button>
              </div>
            ) : hold ? (
              <div className="flex flex-col items-center gap-5 py-4">
                {expired ? (
                  <div className="text-center">
                    <p className="text-lg font-semibold">Your hold expired</p>
                    <p className="mt-1 text-sm text-muted-foreground">The seats went back on sale.</p>
                    <Button className="mt-5 rounded-full" onClick={reset}>Try again</Button>
                  </div>
                ) : (
                  <>
                    <CountdownRing expiresAt={hold.expires_at} />
                    <p className="text-center text-sm text-muted-foreground">{hold.seats} seat{hold.seats > 1 ? "s" : ""} reserved for you. Confirm before the timer runs out.</p>
                    <div className="flex w-full gap-3">
                      <Button variant="outline" className="flex-1 rounded-full" onClick={() => cancelM.mutate()} disabled={cancelM.isPending || confirmM.isPending}>Release</Button>
                      <Button className="flex-1 rounded-full bg-gradient-primary text-primary-foreground" onClick={() => confirmM.mutate()} disabled={confirmM.isPending}>
                        {confirmM.isPending ? "Confirming…" : "Confirm booking"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="py-4">
                <p className="text-sm text-muted-foreground">{event.available} seats available. Holds last 2 minutes.</p>
                <div className="mt-6 flex items-center justify-center gap-6">
                  <Button size="icon" variant="outline" className="rounded-full" aria-label="Fewer seats" onClick={() => setSeats(Math.max(1, seats - 1))}><Minus /></Button>
                  <span key={seats} className="animate-pop w-16 text-center font-display text-5xl font-bold">{seats}</span>
                  <Button size="icon" variant="outline" className="rounded-full" aria-label="More seats" onClick={() => setSeats(Math.min(10, event.available, seats + 1))}><Plus /></Button>
                </div>
                <Button className="mt-8 w-full rounded-full bg-gradient-primary text-primary-foreground" disabled={holdM.isPending} onClick={() => holdM.mutate()}>
                  {holdM.isPending ? "Holding…" : `Hold ${seats} seat${seats > 1 ? "s" : ""}`}
                </Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CreateEventDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", venue: "", description: "", category: "concert", starts_at: "", capacity: 50 });
  const m = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("events").insert({ ...f, starts_at: new Date(f.starts_at).toISOString(), organiser_id: u.user!.id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Event created"); qc.invalidateQueries({ queryKey: ["events"] }); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" className="rounded-full">+ Organise an event</Button></DialogTrigger>
      <DialogContent className="glass rounded-3xl">
        <DialogHeader><DialogTitle className="font-display">New event</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div className="space-y-2"><Label htmlFor="t">Title</Label><Input id="t" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="c">Type</Label>
              <select id="c" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                <option value="concert">Concert</option><option value="workshop">Workshop</option><option value="bus">Bus</option><option value="talk">Talk</option>
              </select></div>
            <div className="space-y-2"><Label htmlFor="cap">Seats</Label><Input id="cap" type="number" min={1} max={100000} required value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="d">Starts</Label><Input id="d" type="datetime-local" required value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="v">Venue</Label><Input id="v" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="desc">Description</Label><Textarea id="desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <Button type="submit" disabled={m.isPending} className="w-full rounded-full bg-gradient-primary text-primary-foreground">{m.isPending ? "Creating…" : "Create event"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
