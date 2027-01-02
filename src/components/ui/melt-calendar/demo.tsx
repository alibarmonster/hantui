"use client";

import { MeltCalendar } from "@/components/ui/melt-calendar/melt-calendar";

const march = (day: number) => new Date(2027, 2, day);

/** Invented holidays for the demo, shown with a dot. */
const HOLIDAYS = [march(19), march(29)];

/** Nights already taken at the demo cabin. */
const BOOKED = [6, 7, 20, 21].map((day) => march(day).getTime());

const daysOff = (count: number) => `${count} ${count === 1 ? "day" : "days"} off`;

function nights(count: number) {
  if (count === 0) return "Pick your first night";
  if (count === 1) return "Now the last day";
  return `${count - 1} ${count === 2 ? "night" : "nights"}`;
}

/** "Days off" for March with two holidays: click, drag or Shift+click, and the days melt together. */
export function Default() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <p className="px-1 text-sm font-medium text-foreground">Days off</p>
      <MeltCalendar defaultMonth={march(1)} defaultValue={[march(9), march(10), march(17)]} marked={HOLIDAYS} summary={daysOff} />
      <p className="px-1 text-[13px] text-muted-foreground">The dots mark 19 and 29 March as holidays.</p>
    </div>
  );
}

/** A cabin booking in range mode: press the first night, then the last day. Booked nights refuse. */
export function CabinBooking() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <p className="px-1 text-sm font-medium text-foreground">Stay at the Fernwick cabin</p>
      <MeltCalendar
        mode="range"
        defaultMonth={march(1)}
        defaultValue={[march(10), march(14)]}
        min={march(1)}
        max={new Date(2027, 4, 31)}
        isDateDisabled={(date) => BOOKED.includes(date.getTime())}
        summary={nights}
      />
      <p className="px-1 text-[13px] text-muted-foreground">6, 7, 20 and 21 March are already booked.</p>
    </div>
  );
}
