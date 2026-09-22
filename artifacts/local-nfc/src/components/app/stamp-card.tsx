import { motion } from "framer-motion";
import { Check, Gift } from "lucide-react";
import { cn } from "@/lib/utils";
import { Chip } from "./kit";

export const STAMP_GOAL = 10;

/* =============================================================================
   The stamp card.
   This product replaces a paper card that takes one ink stamp per visit, so
   that is what it draws: real wells, filled with amber as they are earned.
   Amber appears nowhere else in the interface.
   ========================================================================== */

interface StampCardProps {
  points: number;
  goal?: number;
  /** Business the card belongs to. Omitted on a single-business page. */
  companyName?: string;
  /** Tighter grid for list and grid contexts. */
  compact?: boolean;
  /** Fires the stamp animation on the most recently earned slot. */
  celebrate?: boolean;
  /** Rewards already claimed on this card — the only "status" a stamp card has. */
  rewardsClaimed?: number;
  className?: string;
}

export function StampCard({
  points,
  goal = STAMP_GOAL,
  companyName,
  compact = false,
  celebrate = false,
  rewardsClaimed = 0,
  className,
}: StampCardProps) {
  const earned = Math.min(points, goal);
  const remaining = Math.max(goal - earned, 0);
  const complete = earned >= goal;

  return (
    <div
      className={cn(
        "card-surface shadow-card overflow-hidden",
        complete && "border-accent-fill",
        className,
      )}
      data-testid="stamp-card"
    >
      <div className={cn("flex items-center justify-between gap-3", compact ? "px-4 pt-4" : "px-5 pt-5")}>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Loyalty card
          </p>
          <p className={cn("font-display font-bold truncate", compact ? "text-[15px]" : "text-[17px]")}>
            {companyName ?? "Your visits"}
          </p>
        </div>
        {complete ? (
          <Chip tone="earned">
            <Gift size={12} aria-hidden="true" /> Reward ready
          </Chip>
        ) : rewardsClaimed > 0 ? (
          <Chip tone="neutral">
            {rewardsClaimed} reward{rewardsClaimed === 1 ? "" : "s"} earned
          </Chip>
        ) : null}
      </div>

      {/* Tear line — the perforation on the paper card. */}
      <div
        aria-hidden="true"
        className={cn("border-t border-dashed border-rule-strong", compact ? "mt-4" : "mt-5")}
      />

      <div className={cn(compact ? "px-4 py-4" : "px-5 py-5")}>
        <ul
          className={cn("grid gap-2", compact ? "grid-cols-5 gap-1.5" : "grid-cols-5 sm:gap-2.5")}
          aria-label={`${earned} of ${goal} stamps collected`}
        >
          {Array.from({ length: goal }, (_, i) => {
            const isEarned = i < earned;
            const isNext = i === earned && !complete;
            return (
              <li key={i}>
                <motion.div
                  className="stamp-slot"
                  data-earned={isEarned || undefined}
                  data-next={isNext || undefined}
                  initial={
                    celebrate && i === earned - 1 ? { scale: 0.4, rotate: -14, opacity: 0 } : false
                  }
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.25 }}
                >
                  {isEarned ? (
                    <Check size={compact ? 13 : 16} strokeWidth={3} aria-hidden="true" />
                  ) : (
                    <span
                      className={cn(
                        "font-semibold tnum",
                        compact ? "text-[11px]" : "text-[12px]",
                        !isNext && "opacity-45",
                      )}
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                  )}
                </motion.div>
              </li>
            );
          })}
        </ul>

        <p className={cn("text-[13px] text-ink-2", compact ? "mt-3" : "mt-4")}>
          {complete ? (
            <span className="font-semibold text-foreground">
              Show this card at the counter to claim your reward.
            </span>
          ) : (
            <>
              <span className="font-semibold text-foreground tnum">{earned}</span>
              <span className="text-muted-foreground"> / {goal} stamps · </span>
              {remaining} more visit{remaining === 1 ? "" : "s"} to a reward
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** One-line version for dense lists. */
export function StampStrip({ points, goal = STAMP_GOAL }: { points: number; goal?: number }) {
  const earned = Math.min(points, goal);
  return (
    <div className="flex items-center gap-3">
      <ul className="flex gap-1" aria-label={`${earned} of ${goal} stamps collected`}>
        {Array.from({ length: goal }, (_, i) => (
          <li
            key={i}
            className="h-2.5 w-2.5 rounded-full"
            style={{
              backgroundColor: i < earned ? "hsl(var(--accent-fill))" : "hsl(var(--rule-strong))",
            }}
          />
        ))}
      </ul>
      <span className="text-[13px] text-muted-foreground tnum">
        {earned}/{goal}
      </span>
    </div>
  );
}
