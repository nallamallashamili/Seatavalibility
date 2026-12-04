import { useEffect, useState } from "react";

export function useSecondsLeft(expiresAt: string | null | undefined) {
  const calc = () => (expiresAt ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)) : 0);
  const [s, setS] = useState(calc);
  useEffect(() => {
    setS(calc());
    const t = setInterval(() => setS(calc()), 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);
  return s;
}

export function CountdownRing({ expiresAt, total = 120, size = 120 }: { expiresAt: string; total?: number; size?: number }) {
  const s = useSecondsLeft(expiresAt);
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, s / total);
  const color = s <= 20 ? "var(--destructive)" : s <= 60 ? "var(--warning)" : "var(--success)";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--muted)" strokeWidth={8} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset .25s linear, stroke .3s" }} />
      </svg>
      <div className="absolute text-center">
        <div className="font-display text-2xl font-bold tabular-nums">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</div>
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">held</div>
      </div>
    </div>
  );
}
