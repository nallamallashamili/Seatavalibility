import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  const [email, setEmail] = useState<string | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setEmail(session?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const linkCls = "rounded-full px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground";
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
        <Link to="/" className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-primary text-primary-foreground shadow-glow">
            <Ticket className="size-5" />
          </span>
          <span className="font-display text-lg font-bold">Seatline</span>
        </Link>
        <nav className="flex items-center gap-1">
          {email ? (
            <>
              <Link to="/events" className={linkCls} activeProps={{ className: "text-foreground bg-secondary" }}>Events</Link>
              <Link to="/bookings" className={linkCls} activeProps={{ className: "text-foreground bg-secondary" }}>My bookings</Link>
              <Button variant="ghost" size="sm" onClick={signOut} className="hidden sm:inline-flex">Sign out</Button>
            </>
          ) : (
            <Button asChild size="sm" className="rounded-full bg-gradient-primary text-primary-foreground">
              <Link to="/auth">Sign in</Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
