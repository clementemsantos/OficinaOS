const lisbon = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon" });
export function shopDay(now = new Date()) {
  return lisbon.format(now);
}

// Find the first instant of each civil day independently, including DST changes.
function midnight(day: string) {
  let lo = Date.parse(day) - 86_400_000;
  let hi = lo + 172_800_000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (shopDay(new Date(mid)) < day) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return new Date(hi);
}
export function dayBounds(day: string) {
  const tomorrow = new Date(Date.parse(day) + 86_400_000)
    .toISOString()
    .slice(0, 10);
  return { start: midnight(day), end: midnight(tomorrow) };
}
interface Item {
  completedAt?: string | null;
  dueAt: string | null;
  priority?: string;
  scheduledAt: string;
}
function rank(item: Item) {
  if (item.priority === "HIGH") {
    return 0;
  }
  return item.priority === "LOW" ? 2 : 1;
}
export function agenda<T extends Item>(
  items: T[],
  day: string,
  now = Date.now()
) {
  const { end } = dayBounds(day);
  const cutoff = Math.min(now, end.getTime() - 1);
  const pending = items
    .filter((x) => !x.completedAt)
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)
    );
  const late = (x: T) => Date.parse(x.dueAt ?? x.scheduledAt) < cutoff;
  const done = items.length - pending.length;
  return {
    overdue: pending.filter(late),
    open: pending.filter((x) => !late(x)),
    done,
    percent: items.length ? Math.round((done * 100) / items.length) : 0,
  };
}
