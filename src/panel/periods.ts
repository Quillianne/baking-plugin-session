import type { Group, Numbers } from "../../contract/index.d.ts";
import { month, shortDay } from "./format.ts";

export type Step = "day" | "week" | "month";

export interface Period {
  label: string;
  numbers: Numbers;
}

/** More bars than this would be too thin to read. */
const MOST = 31;

/** Groups days into weeks or months when there are too many of them. */
export function toPeriods(days: Group[]): { step: Step; periods: Period[] } {
  for (const step of ["day", "week", "month"] as const) {
    const periods = new Map<number, Numbers>();
    for (const { key, numbers } of days) {
      const start = beginning(String(key), step);
      const known = periods.get(start);
      periods.set(start, known ? add(known, numbers) : numbers);
    }
    if (periods.size <= MOST || step === "month") {
      return {
        step,
        periods: [...periods]
          .sort(([a], [b]) => a - b)
          .map(([start, numbers]) => ({ label: step === "month" ? month(start) : shortDay(start), numbers })),
      };
    }
  }
  throw new Error("unreachable");
}

/** `day` is written `2026-12-28`, in the time zone of the user. */
function beginning(day: string, step: Step): number {
  const date = new Date(`${day}T00:00:00`);
  if (step === "week") date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  if (step === "month") date.setDate(1);
  return date.getTime();
}

function add(a: Numbers, b: Numbers): Numbers {
  const total = Object.fromEntries(
    Object.keys(a).map((name) => [name, Number(a[name as keyof Numbers]) + Number(b[name as keyof Numbers])]),
  ) as unknown as Numbers;
  total.fastestGoal =
    a.fastestGoal === null || b.fastestGoal === null
      ? (a.fastestGoal ?? b.fastestGoal)
      : Math.max(a.fastestGoal, b.fastestGoal);
  return total;
}
