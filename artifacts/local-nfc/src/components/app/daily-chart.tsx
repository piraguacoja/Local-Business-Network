import { useState } from "react";
import { cn } from "@/lib/utils";

/* =============================================================================
   Stamps per day — one series, so no legend: the heading names it.

   Bars in the brand token (it has its own dark-mode value), 2px surface gap
   between them, 4px rounded data-ends anchored to the baseline, recessive
   gridlines. Each column is a full-height hover target, much larger than the
   bar itself, and its tooltip carries that day's rewards and joins too. The
   same numbers are available as a table for anyone who wants them exact.
   ========================================================================== */

export interface DayPoint {
  date: string; // YYYY-MM-DD
  stamps: number;
  rewards: number;
  joins: number;
}

const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", opts);

/** A tidy axis maximum: 1, 2, 5 × 10ⁿ, at least 4 so a quiet month isn't all ceiling. */
function niceMax(v: number): number {
  const m = Math.max(4, v);
  const p = 10 ** Math.floor(Math.log10(m));
  for (const f of [1, 2, 5, 10]) if (f * p >= m) return f * p;
  return 10 * p;
}

export function DailyChart({ data, title }: { data: DayPoint[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = niceMax(Math.max(...data.map((d) => d.stamps), 0));
  const ticks = [0, max / 2, max];
  const total = data.reduce((n, d) => n + d.stamps, 0);

  return (
    <figure className="card-surface p-4 sm:p-5">
      <figcaption className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold">{title}</p>
          <p className="text-[13px] text-muted-foreground tnum">
            {total} in the last {data.length} days
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="shrink-0 rounded-[8px] px-2.5 py-1.5 text-[12px] font-semibold text-ink-2 hover:bg-surface-2"
          aria-pressed={asTable}
        >
          {asTable ? "Show as chart" : "Show as table"}
        </button>
      </figcaption>

      {asTable ? (
        <div className="mt-3 max-h-72 overflow-y-auto">
          <table className="w-full text-[13px] tnum">
            <thead className="sticky top-0 bg-surface text-left text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="py-1.5 font-semibold">Day</th>
                <th className="py-1.5 text-right font-semibold">Stamps</th>
                <th className="py-1.5 text-right font-semibold">Rewards</th>
                <th className="py-1.5 text-right font-semibold">Joins</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date} className="border-t border-rule">
                  <td className="py-1.5">{fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td className="py-1.5 text-right">{d.stamps}</td>
                  <td className="py-1.5 text-right">{d.rewards}</td>
                  <td className="py-1.5 text-right">{d.joins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 flex gap-2" aria-hidden="true">
          {/* y-axis labels — recessive, muted ink */}
          <div className="relative h-40 w-6 shrink-0 text-right text-[11px] text-muted-foreground tnum">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute right-0 leading-none"
                style={{ bottom: `${(t / max) * 100}%`, transform: "translateY(50%)" }}
              >
                {t}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative h-40">
              {ticks.map((t) => (
                <div
                  key={t}
                  className={cn("absolute inset-x-0 border-t", t === 0 ? "border-rule-strong" : "border-rule border-dashed")}
                  style={{ bottom: `${(t / max) * 100}%` }}
                />
              ))}

              <div className="absolute inset-0 flex items-end gap-[2px]">
                {data.map((d, i) => (
                  <div
                    key={d.date}
                    className="relative flex h-full min-w-0 flex-1 items-end"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover((h) => (h === i ? null : h))}
                    onTouchStart={() => setHover(i)}
                  >
                    <div
                      className={cn(
                        "w-full rounded-t-[4px] bg-primary transition-opacity",
                        hover !== null && hover !== i && "opacity-45",
                      )}
                      style={{ height: d.stamps ? `max(${(d.stamps / max) * 100}%, 3px)` : 0 }}
                    />
                    {hover === i && (
                      <div
                        className={cn(
                          "pointer-events-none absolute bottom-full z-10 mb-2 w-max rounded-[8px] bg-foreground px-2.5 py-1.5 text-[12px] leading-snug text-background shadow-raised",
                          i < data.length / 3 ? "left-0" : i > (data.length * 2) / 3 ? "right-0" : "left-1/2 -translate-x-1/2",
                        )}
                      >
                        <p className="font-semibold">
                          {fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" })}
                        </p>
                        <p className="tnum">
                          {d.stamps} stamp{d.stamps === 1 ? "" : "s"}
                          {d.rewards > 0 && ` · ${d.rewards} reward${d.rewards === 1 ? "" : "s"}`}
                          {d.joins > 0 && ` · ${d.joins} joined`}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* x-axis: first, middle, last — enough to orient, never crowded */}
            <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
              {[0, Math.floor(data.length / 2), data.length - 1].map((i) =>
                data[i] ? (
                  <span key={i}>{fmtDay(data[i]!.date, { day: "numeric", month: "short" })}</span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      )}

      {/* Screen readers get the summary; the table toggle gives them the rest. */}
      <p className="sr-only">
        {title}: {total} over {data.length} days. Busiest day{" "}
        {(() => {
          const top = data.reduce((a, b) => (b.stamps > a.stamps ? b : a), data[0] ?? { date: "", stamps: 0, rewards: 0, joins: 0 });
          return top.date ? `${fmtDay(top.date, { weekday: "long", day: "numeric", month: "long" })} with ${top.stamps}.` : "none.";
        })()}
      </p>
    </figure>
  );
}
