"use client";

import { useNowSeconds } from "@/lib/clock";
import { msUntilNextDay } from "@/lib/daily";

const pad = (n: number) => String(n).padStart(2, "0");

export function Countdown() {
  const now = useNowSeconds();
  if (now === null) return <span className="num">--:--:--</span>;
  const total = Math.max(0, Math.floor(msUntilNextDay(now * 1000) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (
    <span className="num" aria-label={`${h} horas e ${m} minutos`}>
      {pad(h)}:{pad(m)}:{pad(s)}
    </span>
  );
}
