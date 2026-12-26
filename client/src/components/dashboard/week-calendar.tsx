import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function startOfWeek(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

export function WeekCalendar({
  schedules,
}: {
  schedules: Array<Record<string, string>>;
}) {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const columns = useMemo(() => {
    return days.map((label, index) => {
      const day = new Date(weekStart);
      day.setDate(weekStart.getDate() + index);
      const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
      const items = schedules.filter((item) => {
        const starts = new Date(item.starts_at ?? "");
        return starts.getFullYear() === day.getFullYear() && starts.getMonth() === day.getMonth() && starts.getDate() === day.getDate();
      });
      return { label, key, date: day, items };
    });
  }, [schedules, weekStart]);

  return (
    <Card className="mb-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="font-semibold">Weekly timetable</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setWeekStart(new Date(weekStart.getTime() - 7 * 24 * 3600_000))}>Previous week</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>This week</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setWeekStart(new Date(weekStart.getTime() + 7 * 24 * 3600_000))}>Next week</Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-7">
        {columns.map((column) => (
          <div key={column.key} className="rounded-xl border border-line p-3">
            <p className="text-sm font-semibold">{column.label}</p>
            <p className="text-xs text-muted">{column.date.toLocaleDateString("en-IN")}</p>
            {column.items.length === 0 ? <p className="mt-3 text-xs text-muted">No class</p> : null}
            {column.items.map((item) => (
              <div key={item.id} className="mt-3 rounded-lg bg-paper p-2 text-xs">
                <p className="font-semibold">{item.title || "Class"}</p>
                <p>{item.student_name}</p>
                <p>{new Date(item.starts_at ?? "").toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {item.duration_minutes || 60} min</p>
                <p className="capitalize">{item.status}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}
