import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  AlertTriangle,
  BarChart3,
  Camera,
  Check,
  Clock,
  Gift,
  Keyboard,
  LogOut,
  QrCode,
  ScanLine,
  Star,
  Undo2,
  UserX,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useStaffClaim } from "@/lib/data/staff";
import { useMerchant } from "@/lib/data/hooks";
import {
  redeemReward,
  requestReview,
  scanCustomer,
  voidStamp,
  type RedeemResult,
  type ScanResult,
} from "@/lib/data/functions";
import { parseIdentity, useQrScanner } from "@/lib/use-qr-scanner";
import { brandFrom } from "@/lib/brand";
import { Button, EmptyState, buttonClass, inputClass } from "@/components/app/kit";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

/* =============================================================================
   The staff scan screen.

   Used standing at a till, one-handed, over a queue, in bad light. So: one
   camera, one action, and a result that can be read at arm's length without
   being interpreted. Everything else is subordinate to that.
   ========================================================================== */

const RESULT_DWELL_MS = 3200;
/** Mirrors STAFF_VOID_WINDOW_MINUTES in functions/src/rewards.ts. */
const STAFF_UNDO_WINDOW_MS = 15 * 60_000;
const RECENT_LIMIT = 5;

interface RecentStamp {
  eventId: string;
  /** Kept in memory only, so a review can be asked for after the fact. */
  token: string;
  name: string;
  stamps: number;
  goal: number;
  at: number;
  state: "done" | "undoing" | "undone";
  error?: string;
  review?: "asking" | "queued" | "already" | "declined" | "no-place-id" | "failed";
}

export default function StaffScan() {
  const { uid, currentUser, openLogin, isLoadingUser } = useAuth();
  const { claim, loading: claimLoading, refresh } = useStaffClaim();
  const { data: merchant } = useMerchant(claim?.merchantId);

  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [redeemed, setRedeemed] = useState<RedeemResult | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [rewardError, setRewardError] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentStamp[]>([]);
  const dismissTimer = useRef<number | null>(null);
  // The code behind the result on screen, and — once a reward is due — the id
  // its confirmation is sent under. Reusing that id on a retry is what stops a
  // flaky connection from spending the reward twice.
  const lastToken = useRef<string | null>(null);
  const redemptionId = useRef<string | null>(null);

  const submit = useCallback(
    async (token: string) => {
      setBusy(true);
      setError(null);
      try {
        const r = await scanCustomer(token, "web");
        lastToken.current = token;
        redemptionId.current = r.status === "REWARD_DUE" ? crypto.randomUUID() : null;
        setResult(r);
        if (r.status === "STAMPED" && r.eventId) {
          const entry: RecentStamp = {
            eventId: r.eventId,
            token,
            name: r.customer?.name ?? "Guest",
            stamps: r.stamps,
            goal: r.goal,
            at: Date.now(),
            state: "done",
          };
          setRecent((list) =>
            [entry, ...list.filter((x) => x.eventId !== entry.eventId)].slice(0, RECENT_LIMIT),
          );
        }
      } catch (err) {
        setError(
          (err as { message?: string }).message ??
            "The scan did not go through. Try again.",
        );
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const { videoRef, state, usingNative, start, stop, resume } = useQrScanner({
    onCode: (raw) => {
      const token = parseIdentity(raw);
      if (!token) {
        setError("That is not a LocalNFC card.");
        window.setTimeout(resume, 1500);
        return;
      }
      void submit(token);
    },
  });

  // Clear the result and re-arm, so the next customer can step up.
  const clear = useCallback(() => {
    if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    dismissTimer.current = null;
    setResult(null);
    setError(null);
    setRedeemed(null);
    setRewardError(null);
    setManual("");
    lastToken.current = null;
    redemptionId.current = null;
    resume();
  }, [resume]);

  useEffect(() => {
    if (!result && !error && !redeemed) return;
    // A reward needs a decision, so it waits. Everything else clears itself.
    if (result?.status === "REWARD_DUE") return;
    dismissTimer.current = window.setTimeout(clear, RESULT_DWELL_MS);
    return () => {
      if (dismissTimer.current) window.clearTimeout(dismissTimer.current);
    };
  }, [result, error, redeemed, clear]);

  const confirmReward = useCallback(async () => {
    if (!lastToken.current || !redemptionId.current) return;
    setRedeeming(true);
    setRewardError(null);
    try {
      const r = await redeemReward(lastToken.current, redemptionId.current);
      setResult(null);
      setRedeemed(r);
    } catch (err) {
      // Stay on the reward screen: the same id is safe to send again.
      setRewardError(
        (err as { message?: string }).message ?? "It did not go through. Try again.",
      );
    } finally {
      setRedeeming(false);
    }
  }, []);

  // Staff judgement beats any visit count: they just served this person.
  // The invitation lands in the customer's own app, never on this screen.
  const askForReview = useCallback(async (eventId: string, token: string) => {
    const patch = (review: RecentStamp["review"]) =>
      setRecent((list) => list.map((x) => (x.eventId === eventId ? { ...x, review } : x)));
    patch("asking");
    try {
      const { status } = await requestReview(token);
      patch(
        status === "QUEUED"
          ? "queued"
          : status === "DECLINED"
            ? "declined"
            : status === "NO_PLACE_ID"
              ? "no-place-id"
              : "already",
      );
    } catch {
      patch("failed");
    }
  }, []);

  const undo = useCallback(async (eventId: string) => {
    const patch = (p: Partial<RecentStamp>) =>
      setRecent((list) => list.map((x) => (x.eventId === eventId ? { ...x, ...p } : x)));
    patch({ state: "undoing", error: undefined });
    try {
      await voidStamp(eventId, "Undone at the till");
      patch({ state: "undone" });
    } catch (err) {
      patch({
        state: "done",
        error: (err as { message?: string }).message ?? "Could not undo.",
      });
    }
  }, []);

  if (isLoadingUser || claimLoading) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-16" aria-busy="true">
        <div className="h-64 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Checking access…</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16 sm:py-24">
        <EmptyState
          icon={<Camera size={18} aria-hidden="true" />}
          title="Sign in to the till"
          titleAs="h1"
          body="The scanner is tied to a staff account, so every stamp is attributable to whoever issued it."
          action={<Button onClick={openLogin}>Sign in</Button>}
        />
      </div>
    );
  }

  if (!claim) {
    return <NotStaff uid={uid} onRefresh={refresh} />;
  }

  const brand = brandFrom(merchant?.brandColor);

  return (
    <div className="mx-auto max-w-[560px] px-4 py-6">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Till scanner
          </p>
          <h1 className="font-display truncate text-[24px] font-extrabold leading-tight">
            {merchant?.name ?? "…"}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className="rounded-full px-3 py-1.5 text-[12px] font-semibold"
            style={{ backgroundColor: brand.soft, color: brand.ink }}
          >
            {claim.role === "owner" ? "Owner" : "Staff"}
          </span>
          {claim.role === "owner" && (
            <Link
              href="/m/dashboard"
              className={buttonClass("ghost", "icon")}
              aria-label="Open the dashboard"
              title="Open the dashboard"
              data-testid="link-dashboard"
            >
              <BarChart3 size={17} aria-hidden="true" />
            </Link>
          )}
          {claim.role === "owner" && (
            <Link
              href={`/m/poster/${claim.merchantId}`}
              className={buttonClass("ghost", "icon")}
              aria-label="Print the counter poster"
              title="Print the counter poster"
              data-testid="link-poster"
            >
              <QrCode size={17} aria-hidden="true" />
            </Link>
          )}
          <ThemeToggle />
          <Link
            href="/"
            className={buttonClass("ghost", "icon")}
            aria-label="Leave the till scanner"
            title="Leave the till scanner"
          >
            <LogOut size={17} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="relative overflow-hidden rounded-[14px] border border-rule bg-foreground aspect-[4/3]">
        <video
          ref={videoRef}
          muted
          playsInline
          className={cn(
            "h-full w-full object-cover",
            state !== "scanning" && "opacity-0",
          )}
        />

        {/* Framing guide — the only thing on screen while waiting. */}
        {state === "scanning" && !result && !error && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="h-[58%] aspect-square rounded-[18px] border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
        )}

        {state !== "scanning" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface/20 text-background">
                <ScanLine size={22} aria-hidden="true" />
              </span>
              <p className="mt-3 text-[15px] font-semibold text-background">
                {state === "denied"
                  ? "Camera blocked"
                  : state === "unavailable"
                    ? "No camera available"
                    : "Ready to scan"}
              </p>
              <p className="mx-auto mt-1 max-w-[34ch] text-[13px] text-background/70">
                {state === "denied"
                  ? "Allow camera access in the browser settings, then start again."
                  : state === "unavailable"
                    ? "Use the keypad below to type the customer's code instead."
                    : "Point the camera at the customer's card."}
              </p>
              {state !== "unavailable" && (
                <Button
                  onClick={() => void start()}
                  className="mt-4"
                  disabled={state === "starting"}
                  data-testid="btn-start-camera"
                >
                  {state === "starting" ? "Starting…" : "Start camera"}
                </Button>
              )}
            </div>
          </div>
        )}

        {(result || error || busy || redeemed) && (
          <ResultOverlay
            result={result}
            redeemed={redeemed}
            error={error}
            busy={busy}
            onDismiss={clear}
            onConfirmReward={() => void confirmReward()}
            redeeming={redeeming}
            rewardError={rewardError}
          />
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-[12px] text-muted-foreground">
          {state === "scanning"
            ? usingNative
              ? "Scanning · native decoder"
              : "Scanning"
            : "Camera off"}
        </p>
        <div className="flex gap-2">
          {state === "scanning" && (
            <Button variant="ghost" size="sm" onClick={stop}>
              Stop
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowManual((v) => !v)}
            aria-expanded={showManual}
            aria-controls="manual-entry"
          >
            <Keyboard size={14} aria-hidden="true" />
            Type a code
          </Button>
        </div>
      </div>

      {showManual && (
        <form
          id="manual-entry"
          className="mt-4 card-surface p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const token = parseIdentity(manual);
            if (!token) {
              setError("That code doesn't look right.");
              return;
            }
            void submit(token);
          }}
        >
          <label htmlFor="manual-code" className="block text-[13px] font-semibold">
            Customer code
          </label>
          <p className="mb-2 mt-0.5 text-[12px] text-muted-foreground">
            Ask the customer to read it from under their card.
          </p>
          <div className="flex gap-2">
            <input
              id="manual-code"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="0000000-0000-0000-…"
              className={cn(inputClass, "font-mono text-[13px]")}
              autoComplete="off"
              data-testid="input-manual-code"
            />
            <Button type="submit" disabled={busy}>
              Stamp
            </Button>
          </div>
        </form>
      )}

      {recent.length > 0 && (
        <RecentList
          recent={recent}
          isOwner={claim.role === "owner"}
          onUndo={undo}
          onAskReview={askForReview}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

const REVIEW_NOTE: Record<NonNullable<RecentStamp["review"]>, string> = {
  asking: "Asking…",
  queued: "They’ll see it in their app",
  already: "Asked recently — not again yet",
  declined: "They’ve asked not to be",
  "no-place-id": "Add a Google Place ID first",
  failed: "Didn’t send. Try again.",
};

function RecentList({
  recent,
  isOwner,
  onUndo,
  onAskReview,
}: {
  recent: RecentStamp[];
  isOwner: boolean;
  onUndo: (eventId: string) => void;
  onAskReview: (eventId: string, token: string) => void;
}) {
  return (
    <section className="mt-6" aria-labelledby="recent-heading">
      <h2
        id="recent-heading"
        className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
      >
        Just stamped
      </h2>
      <ul className="mt-2 divide-y divide-rule card-surface">
        {recent.map((r) => {
          const canUndo = isOwner || Date.now() - r.at < STAFF_UNDO_WINDOW_MS;
          return (
            <li key={r.eventId} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate text-[14px] font-semibold",
                    r.state === "undone" && "text-muted-foreground line-through",
                  )}
                >
                  {r.name}
                </p>
                <p className="text-[12px] text-muted-foreground tnum">
                  {r.state === "undone"
                    ? "Stamp undone"
                    : `${r.stamps} / ${r.goal} · ${new Date(r.at).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`}
                </p>
                {r.error && (
                  <p role="alert" className="text-[12px] font-semibold text-destructive">
                    {r.error}
                  </p>
                )}
                {r.review && (
                  <p
                    className={cn(
                      "text-[12px] font-semibold",
                      r.review === "queued" ? "text-primary" : "text-muted-foreground",
                    )}
                    data-testid="review-note"
                  >
                    {REVIEW_NOTE[r.review]}
                  </p>
                )}
              </div>

              {r.state === "done" && !r.review && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onAskReview(r.eventId, r.token)}
                  aria-label={`Ask ${r.name} for a Google review`}
                  data-testid="btn-ask-review"
                >
                  <Star size={14} aria-hidden="true" />
                  Review
                </Button>
              )}
              {r.state !== "undone" && canUndo && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onUndo(r.eventId)}
                  disabled={r.state === "undoing"}
                  aria-label={`Undo stamp for ${r.name}`}
                  data-testid="btn-undo-stamp"
                >
                  <Undo2 size={14} aria-hidden="true" />
                  {r.state === "undoing" ? "Undoing…" : "Undo"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

function ResultOverlay({
  result,
  redeemed,
  error,
  busy,
  onDismiss,
  onConfirmReward,
  redeeming,
  rewardError,
}: {
  result: ScanResult | null;
  redeemed: RedeemResult | null;
  error: string | null;
  busy: boolean;
  onDismiss: () => void;
  onConfirmReward: () => void;
  redeeming: boolean;
  rewardError: string | null;
}) {
  if (busy) {
    return (
      <Shade tone="neutral">
        <p className="text-[17px] font-semibold">Checking…</p>
      </Shade>
    );
  }

  if (error) {
    return (
      <Shade tone="bad" onDismiss={onDismiss}>
        <AlertTriangle size={38} aria-hidden="true" />
        <p className="mt-3 text-[19px] font-bold">Didn’t work</p>
        <p className="mt-1 max-w-[30ch] text-[14px] opacity-90">{error}</p>
      </Shade>
    );
  }

  if (redeemed) {
    if (redeemed.status === "REDEEMED") {
      return (
        <Shade tone="good" onDismiss={onDismiss}>
          <Gift size={42} aria-hidden="true" />
          <p className="mt-2 text-[26px] font-extrabold leading-tight">Reward given</p>
          <p className="mt-1 text-[16px] font-semibold">{redeemed.rewardText}</p>
          <p className="mt-2 text-[14px] opacity-85">
            {redeemed.customer?.name} · new card started
          </p>
          {redeemed.replayed && (
            <p className="mt-2 text-[12px] opacity-75">Already confirmed — not given twice.</p>
          )}
        </Shade>
      );
    }
    return (
      <Shade tone="bad" onDismiss={onDismiss}>
        <AlertTriangle size={38} aria-hidden="true" />
        <p className="mt-3 text-[19px] font-bold">
          {redeemed.status === "NOT_FOUND" ? "Card not recognised" : "Card isn’t full"}
        </p>
        {redeemed.status === "NOT_ELIGIBLE" && (
          <p className="mt-1 text-[14px] opacity-90">
            {redeemed.customer?.name} · {redeemed.stamps} of {redeemed.goal}
          </p>
        )}
      </Shade>
    );
  }

  if (!result) return null;

  if (result.status === "NOT_FOUND") {
    return (
      <Shade tone="bad" onDismiss={onDismiss}>
        <UserX size={38} aria-hidden="true" />
        <p className="mt-3 text-[19px] font-bold">Card not recognised</p>
        <p className="mt-1 max-w-[32ch] text-[14px] opacity-90">
          Ask them to open their card again, or set one up.
        </p>
      </Shade>
    );
  }

  if (result.status === "TOO_SOON") {
    const next = result.nextEligibleAt ? new Date(result.nextEligibleAt) : null;
    return (
      <Shade tone="neutral" onDismiss={onDismiss}>
        <Clock size={38} aria-hidden="true" />
        <p className="mt-3 text-[19px] font-bold">Already stamped</p>
        <p className="mt-1 text-[15px] opacity-90">
          {result.customer?.name} · {result.stamps} of {result.goal}
        </p>
        {next && (
          <p className="mt-1 text-[13px] opacity-75">
            Next stamp from{" "}
            {next.toLocaleString("en-GB", {
              weekday: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        )}
      </Shade>
    );
  }

  if (result.status === "REWARD_DUE") {
    return (
      <Shade tone="reward">
        <Gift size={40} aria-hidden="true" />
        <p className="mt-3 text-[26px] font-extrabold leading-tight">Reward due</p>
        <p className="mt-1 text-[18px] font-semibold">{result.rewardText}</p>
        <p className="mt-2 text-[14px] opacity-85">
          {result.customer?.name} · card full at {result.goal}
        </p>
        <p className="mt-4 max-w-[32ch] text-[13px] opacity-90">
          Hand it over first, then confirm. Confirming starts a new card.
        </p>
        {rewardError && (
          <p role="alert" className="mt-2 max-w-[32ch] text-[13px] font-semibold">
            {rewardError}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <Button
            onClick={onConfirmReward}
            disabled={redeeming}
            data-testid="btn-reward-confirm"
          >
            <Check size={16} aria-hidden="true" />
            {redeeming ? "Confirming…" : rewardError ? "Try again" : "Reward given"}
          </Button>
          <Button
            variant="secondary"
            onClick={onDismiss}
            disabled={redeeming}
            data-testid="btn-reward-later"
          >
            Not now
          </Button>
        </div>
      </Shade>
    );
  }

  // STAMPED
  return (
    <Shade tone="good" onDismiss={onDismiss}>
      <Check size={44} strokeWidth={3} aria-hidden="true" />
      <p className="mt-2 text-[26px] font-extrabold leading-tight">
        {result.customer?.name}
      </p>
      <p className="mt-1 text-[34px] font-extrabold tnum leading-none">
        {result.stamps}
        <span className="text-[20px] font-semibold opacity-70"> / {result.goal}</span>
      </p>
      <p className="mt-2 text-[14px] opacity-85">
        {result.goal - result.stamps === 0
          ? "Card full — reward next visit"
          : `${result.goal - result.stamps} to go`}
      </p>
      {result.replayed && (
        <p className="mt-2 text-[12px] opacity-75">Same scan — not counted twice.</p>
      )}
    </Shade>
  );
}

function Shade({
  tone,
  children,
  onDismiss,
}: {
  tone: "good" | "bad" | "neutral" | "reward";
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  const tones = {
    good: "bg-primary text-primary-foreground",
    bad: "bg-destructive text-destructive-foreground",
    neutral: "bg-foreground text-background",
    reward: "bg-accent-fill text-foreground",
  } as const;

  return (
    <div
      role="status"
      aria-live="assertive"
      onClick={onDismiss}
      className={cn(
        "absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center",
        tones[tone],
        onDismiss && "cursor-pointer",
      )}
      data-testid="scan-result"
    >
      {children}
    </div>
  );
}

function NotStaff({ uid, onRefresh }: { uid: string | null; onRefresh: () => Promise<void> }) {
  return (
    <div className="mx-auto max-w-[480px] px-4 py-16 sm:py-24">
      <div className="card-surface shadow-raised p-6">
        <span
          aria-hidden="true"
          className="grid h-11 w-11 place-items-center rounded-full bg-primary-soft text-primary"
        >
          <Camera size={19} />
        </span>
        <h1 className="font-display mt-4 text-[24px] font-extrabold leading-tight">
          Not registered to a business
        </h1>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-2">
          This account can’t issue stamps yet. An owner adds staff by email — or,
          for the first owner of a shop, run the bootstrap script.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-[8px] border border-rule bg-surface-2 p-3 text-[12px] leading-relaxed">
          pnpm --filter @workspace/scripts run grant-staff \
            &lt;email&gt; &lt;merchantId&gt; owner
        </pre>
        <p className="mt-3 text-[12px] text-muted-foreground">
          Signed in as <code className="font-mono">{uid ?? "—"}</code>. Custom claims only
          appear on a fresh token, so refresh after being added.
        </p>
        <div className="mt-4 flex gap-2">
          <Button size="sm" onClick={() => void onRefresh()}>
            Refresh access
          </Button>
          <Link href="/" className={buttonClass("secondary", "sm")}>
            Back to the app
          </Link>
        </div>
      </div>
    </div>
  );
}
