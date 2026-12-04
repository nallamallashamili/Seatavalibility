import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type EventRow = {
  id: string;
  organiser_id: string;
  title: string;
  description: string;
  venue: string;
  category: string;
  starts_at: string;
  capacity: number;
  available: number;
};

export const eventsQuery = queryOptions({
  queryKey: ["events"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("list_events");
    if (error) throw error;
    return (data ?? []) as EventRow[];
  },
  refetchInterval: 3000,
});

export const myStuffQuery = queryOptions({
  queryKey: ["mine"],
  queryFn: async () => {
    const [h, b] = await Promise.all([
      supabase.from("holds").select("*, events(title, venue, starts_at)").order("created_at", { ascending: false }),
      supabase.from("bookings").select("*, events(title, venue, starts_at)").order("created_at", { ascending: false }),
    ]);
    if (h.error) throw h.error;
    if (b.error) throw b.error;
    return { holds: h.data, bookings: b.data };
  },
  refetchInterval: 5000,
});

export async function createHold(eventId: string, seats: number) {
  const { data, error } = await supabase.rpc("create_hold", { _event: eventId, _seats: seats, _ttl_seconds: 120 });
  if (error) throw new Error(error.message);
  return data;
}
export async function confirmHold(holdId: string, key: string) {
  const { data, error } = await supabase.rpc("confirm_hold", { _hold: holdId, _key: key });
  if (error) throw new Error(error.message);
  return data;
}
export async function cancelHold(holdId: string) {
  const { error } = await supabase.rpc("cancel_hold", { _hold: holdId });
  if (error) throw new Error(error.message);
}
export async function cancelBooking(id: string) {
  const { error } = await supabase.rpc("cancel_booking", { _booking: id });
  if (error) throw new Error(error.message);
}

export const CATEGORY_EMOJI: Record<string, string> = { concert: "🎸", workshop: "🛠️", bus: "🚌", talk: "🎤" };
