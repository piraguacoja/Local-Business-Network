import { Link } from "wouter";
import { ArrowLeft, Stamp } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/lib/auth-context";
import { useMyCards } from "@/lib/data/hooks";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Button, EmptyState, buttonClass } from "@/components/app/kit";

/* =============================================================================
   "My QR card" — the one screen a customer opens at the counter.

   Everything here serves being scanned: the code is as large as the phone
   allows, black on white whatever the theme (a scanner reads contrast, not
   branding), the screen is kept awake, and there is nothing else to read.
   One code works at every shop — the shop is identified by who scans it.
   ========================================================================== */

/** The token, grouped so it can be read aloud if a camera won't cooperate. */
const grouped = (token: string) =>
  token.replace(/-/g, "").toUpperCase().match(/.{1,4}/g)?.join(" ") ?? token;

export default function CodePage() {
  const { uid, profile, currentUser, openLogin, isLoadingUser } = useAuth();
  const { data: cards } = useMyCards(uid);
  useWakeLock(!!profile?.identityToken);

  if (isLoadingUser) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16" aria-busy="true">
        <div className="h-80 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading your card…</span>
      </div>
    );
  }

  if (!currentUser || !profile?.identityToken) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16">
        <EmptyState
          icon={<Stamp size={18} aria-hidden="true" />}
          title="Your card lives here"
          titleAs="h1"
          body="Register with Google or your email — no password — and your code is ready to scan."
          action={<Button onClick={() => openLogin()}>Sign in or register</Button>}
        />
      </div>
    );
  }

  const stamps = cards.reduce((n, c) => n + c.stamps, 0);

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] max-w-[520px] flex-col px-4 pb-8 pt-4">
      <Link href="/" className={buttonClass("ghost", "sm", "-ml-2 self-start")}>
        <ArrowLeft size={15} aria-hidden="true" />
        Home
      </Link>

      <h1 className="font-display mt-2 text-center text-[22px] font-extrabold leading-tight">
        Show this at the counter
      </h1>
      <p className="mt-1 text-center text-[14px] text-ink-2">
        Staff scan it and your stamp lands straight away.
      </p>

      {/* The code, as big as the screen allows. White plate in both themes. */}
      <div className="mt-5 flex justify-center">
        <div className="w-full max-w-[380px] rounded-[18px] bg-white p-5 shadow-card ring-1 ring-rule">
          <QRCodeSVG
            value={`localnfc:${profile.identityToken}`}
            size={320}
            level="M"
            marginSize={0}
            bgColor="#FFFFFF"
            fgColor="#000000"
            title={`${currentUser.displayName}'s LocalNFC code`}
            className="h-auto w-full"
            data-testid="identity-qr"
          />
        </div>
      </div>

      <p className="mt-4 text-center text-[17px] font-bold">{currentUser.displayName}</p>
      <p className="mt-1 text-center text-[12px] text-muted-foreground">
        Can’t scan?{" "}
        <span className="font-mono text-foreground tnum" data-testid="identity-text">
          {grouped(profile.identityToken)}
        </span>
      </p>

      <p className="mt-5 text-center text-[13px] text-ink-2">
        One code, every shop on the network
        {cards.length > 0 &&
          ` · ${stamps} stamp${stamps === 1 ? "" : "s"} on ${cards.length} card${cards.length === 1 ? "" : "s"}`}
        .
      </p>

      <Link href="/profile" className={buttonClass("secondary", "md", "mt-4 w-full")}>
        My cards
      </Link>

      <p className="mt-4 text-center text-[12px] text-muted-foreground">
        Safe to show anyone — it can add stamps, never spend them.
      </p>
    </div>
  );
}
