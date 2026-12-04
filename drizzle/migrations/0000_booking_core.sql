CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organiser_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  venue text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'concert',
  starts_at timestamptz NOT NULL,
  capacity int NOT NULL CHECK (capacity BETWEEN 1 AND 100000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed in can view events" ON public.events FOR SELECT TO authenticated USING (true);
CREATE POLICY "organiser creates own events" ON public.events FOR INSERT TO authenticated WITH CHECK (organiser_id = auth.uid());

CREATE TABLE public.holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  seats int NOT NULL CHECK (seats BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'held' CHECK (status IN ('held','confirmed','cancelled','expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX holds_event_active ON public.holds(event_id) WHERE status = 'held';
CREATE INDEX holds_user ON public.holds(user_id);
GRANT SELECT ON public.holds TO authenticated;
GRANT ALL ON public.holds TO service_role;
ALTER TABLE public.holds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own holds" ON public.holds FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hold_id uuid NOT NULL UNIQUE REFERENCES public.holds(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  seats int NOT NULL CHECK (seats BETWEEN 1 AND 10),
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 100),
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX bookings_event_active ON public.bookings(event_id) WHERE status = 'confirmed';
GRANT SELECT ON public.bookings TO authenticated;
GRANT ALL ON public.bookings TO service_role;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bookings" ON public.bookings FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Seats in use: confirmed bookings + unexpired holds. An expired hold stops counting the instant its TTL lapses.
CREATE OR REPLACE FUNCTION public.seats_taken(_event uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (COALESCE((SELECT sum(seats) FROM bookings WHERE event_id = _event AND status = 'confirmed'),0)
        + COALESCE((SELECT sum(seats) FROM holds WHERE event_id = _event AND status = 'held' AND expires_at > now()),0))::int
$$;

CREATE OR REPLACE FUNCTION public.list_events()
RETURNS TABLE (id uuid, organiser_id uuid, title text, description text, venue text, category text,
  starts_at timestamptz, capacity int, available int, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id, e.organiser_id, e.title, e.description, e.venue, e.category, e.starts_at, e.capacity,
         GREATEST(e.capacity - seats_taken(e.id), 0), e.created_at
  FROM events e WHERE auth.uid() IS NOT NULL ORDER BY e.starts_at
$$;

-- HOLD: row lock on the event serialises concurrent holds, so the capacity check cannot race.
CREATE OR REPLACE FUNCTION public.create_hold(_event uuid, _seats int, _ttl_seconds int DEFAULT 120)
RETURNS public.holds LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cap int; h holds; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '28000'; END IF;
  IF _seats < 1 OR _seats > 10 THEN RAISE EXCEPTION 'You can hold 1 to 10 seats'; END IF;
  _ttl_seconds := LEAST(GREATEST(_ttl_seconds, 30), 600);
  SELECT capacity INTO cap FROM events WHERE id = _event FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Event not found'; END IF;
  UPDATE holds SET status = 'expired' WHERE event_id = _event AND status = 'held' AND expires_at <= now();
  IF seats_taken(_event) + _seats > cap THEN
    RAISE EXCEPTION 'Not enough seats left' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO holds(event_id, user_id, seats, expires_at)
  VALUES (_event, uid, _seats, now() + make_interval(secs => _ttl_seconds)) RETURNING * INTO h;
  RETURN h;
END $$;

-- CONFIRM: idempotent on (user, key); hold_id is UNIQUE on bookings so one hold → one booking.
CREATE OR REPLACE FUNCTION public.confirm_hold(_hold uuid, _key text)
RETURNS public.bookings LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h holds; b bookings; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '28000'; END IF;
  SELECT * INTO b FROM bookings WHERE user_id = uid AND idempotency_key = _key;
  IF FOUND THEN
    IF b.hold_id <> _hold THEN RAISE EXCEPTION 'Idempotency key already used for another hold'; END IF;
    RETURN b;
  END IF;
  SELECT * INTO h FROM holds WHERE id = _hold FOR UPDATE;
  IF NOT FOUND OR h.user_id <> uid THEN RAISE EXCEPTION 'Hold not found' USING ERRCODE = '42501'; END IF;
  IF h.status = 'confirmed' THEN
    SELECT * INTO b FROM bookings WHERE hold_id = _hold; RETURN b;
  END IF;
  IF h.status <> 'held' OR h.expires_at <= now() THEN
    IF h.status = 'held' THEN UPDATE holds SET status = 'expired' WHERE id = _hold; END IF;
    RAISE EXCEPTION 'This hold has expired or was cancelled';
  END IF;
  INSERT INTO bookings(hold_id, event_id, user_id, seats, idempotency_key)
  VALUES (h.id, h.event_id, uid, h.seats, _key) RETURNING * INTO b;
  UPDATE holds SET status = 'confirmed' WHERE id = _hold;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_hold(_hold uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '28000'; END IF;
  UPDATE holds SET status = 'cancelled' WHERE id = _hold AND user_id = auth.uid() AND status = 'held';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'No active hold of yours with that id' USING ERRCODE = '42501'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_booking(_booking uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '28000'; END IF;
  UPDATE bookings SET status = 'cancelled', cancelled_at = now()
  WHERE id = _booking AND user_id = auth.uid() AND status = 'confirmed';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RAISE EXCEPTION 'No active booking of yours with that id' USING ERRCODE = '42501'; END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.seats_taken(uuid), public.list_events(), public.create_hold(uuid,int,int),
  public.confirm_hold(uuid,text), public.cancel_hold(uuid), public.cancel_booking(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.seats_taken(uuid), public.list_events(), public.create_hold(uuid,int,int),
  public.confirm_hold(uuid,text), public.cancel_hold(uuid), public.cancel_booking(uuid) TO authenticated, service_role;