import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  Gift,
  RefreshCw,
  Stamp,
  Star,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useStaffClaim } from "@/lib/data/staff";
import {
  askRegulars,
  merchantDashboard,
  removeStaff,
  setStaffRole,
  type DashboardResult,
} from "@/lib/data/functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, EmptyState, SectionHeading, buttonClass, inputClass } from "@/components/app/kit";
import { DailyChart } from "@/components/app/daily-chart";
import { cn } from "@/lib/utils";

/* =============================================================================
   The owner's dashboard — /m/dashboard.

   Computed server-side by merchantDashboard from records no client can read,
   for the caller's own shop only. Not live: a dashboard that jitters while a
   queue is being served is worse than one that refreshes on request.
   ========================================================================== */

const pct = (x: number) => `${Math.round(x * 100)}%`;

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export default function Dashboard() {
  const { currentUser, openLogin, isLoadingUser } = useAuth();
  const { claim, loading: claimLoading, refresh: refreshClaim } = useStaffClaim();

  const [data, setData] = useState<DashboardResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await merchantDashboard());
    } catch (err) {
      setError((err as { message?: string }).message ?? "The dashboard didn’t load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (claim?.role === "owner") void load();
  }, [claim?.role, load]);

  if (isLoadingUser || claimLoading) {
    return <Skeleton />;
  }

  if (!currentUser) {
    return (
      <Centered>
        <EmptyState
          icon={<Users size={18} aria-hidden="true" />}
          title="Sign in to your shop"
          titleAs="h1"
          body="The dashboard is for shop owners."
          action={<Button onClick={() => openLogin()}>Sign in</Button>}
        />
      </Centered>
    );
  }

  if (claim?.role !== "owner") {
    return (
      <Centered>
        <EmptyState
          icon={<Users size={18} aria-hidden="true" />}
          title="Owners only"
          titleAs="h1"
          body={
            claim
              ? "Your account can scan at the till, but only the shop’s owner sees its numbers."
              : "This account isn’t registered to a shop."
          }
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => void refreshClaim()}>
                Refresh access
              </Button>
              <Link href="/m/scan" className={buttonClass("primary", "sm")}>
                Go to the till
              </Link>
            </div>
          }
        />
      </Centered>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] px-4 pb-16 pt-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href="/m/scan" className={buttonClass("ghost", "sm", "-ml-2")}>
            <ArrowLeft size={15} aria-hidden="true" />
            Till
          </Link>
          <h1 className="font-display mt-1 text-[28px] font-extrabold leading-tight">
            {data?.merchant.name ?? "Dashboard"}
          </h1>
          <p className="text-[13px] text-muted-foreground">Last 30 days · {data?.timezone ?? "…"}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" className={cn(loading && "animate-spin")} />
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </header>

      {error && (
        <p role="alert" className="mb-6 rounded-[var(--radius)] border border-destructive/40 bg-destructive/10 p-4 text-[14px] font-semibold text-destructive">
          {error}
        </p>
      )}

      {!data ? (
        <Skeleton inline />
      ) : (
        <div className="flex flex-col gap-10">
          {/* ------------------------------------------------------ headline */}
          <section aria-label="Headline numbers">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-rule bg-rule sm:grid-cols-4">
              <Tile label="Stamps today" value={data.totals.stampsToday} />
              <Tile label="This week" value={data.totals.stamps7d} />
              <Tile label="30 days" value={data.totals.stamps30d} />
              <Tile
                label="Rewards given"
                value={data.totals.rewards30d}
                hint="30 days"
              />
              <Tile
                label="New customers"
                value={data.totals.joins30d}
                hint={`${data.totals.newToNetwork30d} new to LocalNFC`}
              />
              <Tile
                label="Came back"
                value={pct(data.totals.repeatRate30d)}
                hint={`of ${data.totals.activeCustomers30d} stamped this month`}
              />
              <Tile label="Cardholders" value={data.totals.cardholders} hint="all time" />
              <Tile
                label="Undone stamps"
                value={data.totals.voided30d}
                hint="mistakes corrected"
              />
            </dl>
          </section>

          {/* ------------------------------------------------------ chart */}
          <DailyChart data={data.daily} title="Stamps per day" />

          <div className="grid gap-10 lg:grid-cols-2">
            {/* ---------------------------------------------------- joins */}
            <section>
              <SectionHeading title="Where new customers joined" />
              {data.joinsByTerminal.length === 0 ? (
                <p className="text-[14px] text-muted-foreground">
                  No sign-ups this month.{" "}
                  <Link href={`/m/poster/${data.merchant.id}`} className="font-semibold text-primary underline">
                    Print a counter poster
                  </Link>{" "}
                  to start.
                </p>
              ) : (
                <ul className="card-surface divide-y divide-rule">
                  {data.joinsByTerminal.map((t) => (
                    <BarRow
                      key={t.terminal}
                      label={t.terminal === "unknown" ? "Not recorded" : t.terminal}
                      value={t.joins}
                      max={data.joinsByTerminal[0]!.joins}
                    />
                  ))}
                </ul>
              )}
            </section>

            {/* ---------------------------------------------------- reviews */}
            <section>
              <SectionHeading title="Google reviews" />
              <div className="card-surface p-4">
                {!data.reviews.configured ? (
                  <p className="text-[14px] leading-[1.55] text-ink-2">
                    Add your Google Place ID and customers who come back are invited to review you —
                    never in exchange for anything, which is what keeps the reviews, and your
                    listing, safe. Ask the network operator to add it.
                  </p>
                ) : (
                  <>
                    <p className="text-[14px] leading-[1.55] text-ink-2">
                      <strong className="text-foreground tnum">{data.reviews.tapped}</strong> of{" "}
                      <strong className="text-foreground tnum">{data.reviews.asked}</strong> invited
                      customers opened your review page.
                    </p>
                    <div className="mt-3 h-2 rounded-full bg-surface-2" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${data.reviews.asked ? (data.reviews.tapped / data.reviews.asked) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <p className="mt-3 text-[13px] text-muted-foreground">
                      Asked after a second visit, a reward, or when your staff ask at the till —
                      once each, never in exchange for anything. Whether a review was written is
                      between the customer and Google.
                      {data.reviews.declined > 0 &&
                        ` ${data.reviews.declined} asked not to be invited again.`}
                    </p>
                    <AskRegulars />
                  </>
                )}
              </div>
            </section>

            {/* ---------------------------------------------------- network */}
            <section>
              <SectionHeading title="Your neighbours" />
              <div className="card-surface p-4">
                <p className="text-[14px] leading-[1.55] text-ink-2">
                  You brought <strong className="text-foreground tnum">{data.network.broughtIn}</strong>{" "}
                  {data.network.broughtIn === 1 ? "person" : "people"} onto LocalNFC.
                </p>
                <NetworkList
                  title="Sent you customers"
                  empty="No one has found you through another shop yet."
                  rows={data.network.cameFrom}
                  direction="in"
                />
                <NetworkList
                  title="Your customers also visit"
                  empty="The people you brought in haven’t tried another shop yet."
                  rows={data.network.wentOn}
                  direction="out"
                />
              </div>
            </section>
          </div>

          <div className="grid gap-10 lg:grid-cols-2">
            {/* ---------------------------------------------------- staff */}
            <StaffSection data={data} onChanged={load} />

            {/* ---------------------------------------------------- recent */}
            <section>
              <SectionHeading title="Recent activity" />
              {data.recent.length === 0 ? (
                <p className="text-[14px] text-muted-foreground">Nothing yet this month.</p>
              ) : (
                <ul className="card-surface divide-y divide-rule">
                  {data.recent.slice(0, 12).map((r, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-full",
                          r.kind === "reward" ? "bg-accent-fill text-foreground" : "bg-surface-2 text-ink-2",
                        )}
                      >
                        {r.kind === "reward" ? <Gift size={14} /> : r.kind === "join" ? <UserPlus size={14} /> : <Stamp size={14} />}
                      </span>
                      <span className={cn("min-w-0 flex-1 truncate", r.voided && "text-muted-foreground line-through")}>
                        <strong className="font-semibold">{r.customer}</strong>{" "}
                        {r.kind === "reward" ? "claimed a reward" : r.kind === "join" ? "joined" : "stamped"}
                        {r.staff && <span className="text-muted-foreground"> · {r.staff}</span>}
                        {r.voided && <span className="sr-only"> (undone)</span>}
                      </span>
                      <span className="shrink-0 text-[12px] text-muted-foreground tnum">{timeAgo(r.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Tile({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</dt>
      <dd className="font-display mt-1 text-[28px] font-extrabold leading-none tnum">{value}</dd>
      {hint && <dd className="mt-1 text-[12px] text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function BarRow({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <li className="px-4 py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-[14px]">
        <span className="font-semibold">{label}</span>
        <span className="tnum text-ink-2">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-surface-2" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(value / Math.max(max, 1)) * 100}%` }} />
      </div>
    </li>
  );
}

function NetworkList({
  title,
  empty,
  rows,
  direction,
}: {
  title: string;
  empty: string;
  rows: { merchantId: string; name: string; customers: number }[];
  direction: "in" | "out";
}) {
  return (
    <div className="mt-4 border-t border-rule pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-1.5 text-[13px] text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {rows.map((r) => (
            <li key={r.merchantId} className="flex items-center gap-2 text-[14px]">
              {direction === "in" ? (
                <>
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                  <ArrowRight size={14} aria-hidden="true" className="text-muted-foreground" />
                  <span className="text-ink-2 tnum">{r.customers} customer{r.customers === 1 ? "" : "s"}</span>
                </>
              ) : (
                <>
                  <span className="text-ink-2 tnum">{r.customers}</span>
                  <ArrowRight size={14} aria-hidden="true" className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StaffSection({ data, onChanged }: { data: DashboardResult; onChanged: () => Promise<void> }) {
  const { uid } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"staff" | "owner">("staff");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) {
      setMessage({ tone: "bad", text: "That email address doesn’t look right." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await setStaffRole(email.trim().toLowerCase(), role);
      setMessage({
        tone: "ok",
        text: `Added. They tap “Refresh access” on the till screen to start.`,
      });
      setEmail("");
      await onChanged();
    } catch (err) {
      setMessage({ tone: "bad", text: (err as { message?: string }).message ?? "Couldn’t add them." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (staffUid: string, name: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await removeStaff(staffUid);
      setMessage({ tone: "ok", text: `${name} can no longer use your till.` });
      await onChanged();
    } catch (err) {
      setMessage({ tone: "bad", text: (err as { message?: string }).message ?? "Couldn’t remove them." });
    } finally {
      setBusy(false);
    }
  };

  const active = data.staff.filter((s) => s.active);
  // Former staff fold into one line: their stamps still count, their names
  // needn't crowd out the people actually on shift.
  const former = data.staff.filter((s) => !s.active && s.stamps30d > 0);
  const formerStamps = former.reduce((n, s) => n + s.stamps30d, 0);

  return (
    <section>
      <SectionHeading title="Staff" count={active.length} />
      <ul className="card-surface divide-y divide-rule">
        {active.map((s) => (
          <li key={s.uid} className="flex items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">
                {s.name}
                {s.uid === uid && <span className="font-normal text-muted-foreground"> (you)</span>}
              </p>
              <p className="text-[12px] text-muted-foreground tnum">
                {s.role === "owner" ? "Owner" : "Staff"} · {s.stamps30d} stamps
                {s.voided30d > 0 && ` · ${s.voided30d} undone`}
              </p>
            </div>
            {s.uid !== uid && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" disabled={busy} aria-label={`Remove ${s.name}`}>
                    <UserMinus size={14} aria-hidden="true" />
                    Remove
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove {s.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      They’ll be signed out and can’t scan at your till any more. Stamps they already gave
                      stay on your customers’ cards.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void remove(s.uid, s.name)}>Remove</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </li>
        ))}
        {former.length > 0 && (
          <li className="px-4 py-2.5 text-[12px] text-muted-foreground tnum">
            {former.length} former staff · {formerStamps} stamps this month
          </li>
        )}
      </ul>

      <form onSubmit={add} className="mt-4 card-surface p-4">
        <label htmlFor="staff-email" className="block text-[13px] font-semibold">
          Add someone to your till
        </label>
        <p className="mb-2 mt-0.5 text-[12px] text-muted-foreground">
          They need to have signed in to LocalNFC once with this email.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            id="staff-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className={cn(inputClass, "min-w-[200px] flex-1")}
            autoComplete="off"
          />
          <label htmlFor="staff-role" className="sr-only">
            Role
          </label>
          <select
            id="staff-role"
            value={role}
            onChange={(e) => setRole(e.target.value as "staff" | "owner")}
            className={cn(inputClass, "w-auto")}
          >
            <option value="staff">Staff</option>
            <option value="owner">Owner</option>
          </select>
          <Button type="submit" disabled={busy}>
            <UserPlus size={15} aria-hidden="true" />
            Add
          </Button>
        </div>
        {message && (
          <p
            role={message.tone === "bad" ? "alert" : "status"}
            className={cn("mt-2 text-[13px] font-semibold", message.tone === "bad" ? "text-destructive" : "text-primary")}
          >
            {message.text}
          </p>
        )}
      </form>
    </section>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[480px] px-4 py-16 sm:py-24">{children}</div>;
}

function Skeleton({ inline = false }: { inline?: boolean }) {
  return (
    <div className={cn(!inline && "mx-auto max-w-[1040px] px-4 py-10 sm:px-6")} aria-busy="true">
      <div className="h-40 rounded-[var(--radius)] bg-surface-2" />
      <div className="mt-6 h-56 rounded-[var(--radius)] bg-surface-2" />
      <span className="sr-only">Loading the dashboard…</span>
    </div>
  );
}

/** Owner-initiated invitations, once a week, to everyone who keeps coming back. */
function AskRegulars() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await askRegulars();
      setResult(
        r.queued === 0
          ? `Nothing to send — all ${r.regulars} regulars have been asked recently, went already, or opted out.`
          : `Queued for ${r.queued} regular${r.queued === 1 ? "" : "s"}. They'll see it next time they open LocalNFC.` +
              (r.skipped > 0 ? ` ${r.skipped} skipped: asked recently, or opted out.` : ""),
      );
    } catch (err) {
      setError((err as { message?: string }).message ?? "That didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t border-rule pt-4">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="secondary" size="sm" disabled={busy} data-testid="btn-ask-regulars">
            <Star size={14} aria-hidden="true" />
            {busy ? "Sending…" : "Ask my regulars"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Ask your regulars for a review?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left text-[14px] leading-[1.55]">
                <p>
                  Everyone with three or more stamps here gets one invitation, in their own app,
                  the next time they open it. Up to 50 at a time.
                </p>
                <p>
                  Nothing is offered in exchange, and nobody who has already been asked recently —
                  or asked not to be — is asked again.
                </p>
                <p className="text-muted-foreground">
                  Once a week at most: reviews that arrive in a burst look fake to Google and get
                  filtered out.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => void run()} disabled={busy} data-testid="btn-ask-regulars-confirm">
              Send the invitations
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {result && (
        <p role="status" className="mt-2 text-[13px] font-semibold text-primary">
          {result}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
