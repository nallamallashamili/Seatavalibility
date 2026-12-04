import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, ShieldCheck, Repeat, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Seatline — fair, live seat booking" }] }),
  component: Index,
});

const features = [
  { icon: Zap, title: "Live availability", text: "Seat counts refresh every few seconds, so what you see is what's left." },
  { icon: Clock, title: "2-minute holds", text: "Grab seats while you decide. Let the timer lapse and they go back to everyone." },
  { icon: Repeat, title: "Retry-safe checkout", text: "Double-click or lose signal — you still get exactly one booking." },
  { icon: ShieldCheck, title: "Never oversold", text: "The seat ledger is locked per event, even when hundreds book at once." },
];

function Index() {
  return (
    <main className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-40">
        <div className="beam h-[38rem] w-40 bg-linear-to-b from-primary/30 to-transparent blur-2xl" />
        <div className="beam h-[38rem] w-40 bg-linear-to-b from-accent/25 to-transparent blur-2xl [animation-delay:-3s]" />
      </div>
      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-24 text-center">
        <span className="animate-float-up inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground">
          <span className="live-dot size-2 rounded-full bg-success" /> Seats moving right now
        </span>
        <h1 className="animate-float-up mx-auto mt-6 max-w-4xl text-5xl font-extrabold leading-[1.05] sm:text-7xl [animation-delay:.1s]">
          Every seat, <span className="text-gradient">exactly once.</span>
        </h1>
        <p className="animate-float-up mx-auto mt-6 max-w-xl text-lg text-muted-foreground [animation-delay:.2s]">
          Concerts, workshops, bus rides — book limited seats fairly, even when everyone hits the button in the same second.
        </p>
        <div className="animate-float-up mt-10 flex flex-wrap justify-center gap-3 [animation-delay:.3s]">
          <Button asChild size="lg" className="rounded-full bg-gradient-primary px-8 text-primary-foreground shadow-glow transition hover:scale-105">
            <Link to="/events">Browse events</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full px-8">
            <Link to="/auth">Create an account</Link>
          </Button>
        </div>
        <SeatMap />
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-24 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f, i) => (
          <div key={f.title} className="animate-float-up glass rounded-2xl p-6 transition hover:-translate-y-1 hover:shadow-glow" style={{ animationDelay: `${0.4 + i * 0.08}s` }}>
            <f.icon className="size-6 text-primary" />
            <h3 className="mt-4 text-base font-bold">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

function SeatMap() {
  const seats = Array.from({ length: 6 * 18 }, (_, i) => i);
  return (
    <div className="animate-float-up mx-auto mt-16 max-w-3xl rounded-3xl glass p-6 [animation-delay:.35s]">
      <div className="mx-auto mb-6 h-2 w-2/3 rounded-full bg-gradient-primary opacity-70 blur-[1px]" />
      <div className="grid grid-cols-18 gap-1.5" style={{ gridTemplateColumns: "repeat(18, minmax(0, 1fr))" }}>
        {seats.map((i) => {
          const taken = (i * 37) % 7 < 3;
          return (
            <div key={i} className={`aspect-square rounded-[4px] animate-pop ${taken ? "bg-primary/70" : "bg-muted"}`} style={{ animationDelay: `${0.4 + (i % 18) * 0.02 + Math.floor(i / 18) * 0.05}s` }} />
          );
        })}
      </div>
    </div>
  );
}
