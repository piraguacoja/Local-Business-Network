import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, RefreshCw, Stamp } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/lib/auth-context";
import { useMyCards } from "@/lib/data/hooks";
import { rotateIdentityCode } from "@/lib/data/functions";
import { useWakeLock } from "@/lib/use-wake-lock";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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

  const [rotating, setRotating] = useState(false);
  const [rotated, setRotated] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  // The new code arrives through the profile listener, so the QR above swaps
  // itself the moment the server commits.
  const rotate = async () => {
    setRotating(true);
    setRotateError(null);
    try {
      await rotateIdentityCode();
      setRotated(true);
      window.setTimeout(() => setRotated(false), 6000);
    } catch (err) {
      setRotateError((err as { message?: string }).message ?? "That didn’t work. Try again.");
    } finally {
      setRotating(false);
    }
  };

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

      {rotated && (
        <p
          role="status"
          className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-[13px] font-semibold text-primary"
          data-testid="code-rotated"
        >
          <Check size={14} strokeWidth={3} aria-hidden="true" />
          New code ready. The old one no longer works.
        </p>
      )}
      {rotateError && (
        <p role="alert" className="mt-3 text-center text-[13px] font-semibold text-destructive">
          {rotateError}
        </p>
      )}

      <AlertDialog onOpenChange={(open) => !open && setRotateError(null)}>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="mx-auto mt-4"
            disabled={rotating}
            data-testid="btn-rotate-code"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {rotating ? "Getting a new code…" : "Get a new code"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Get a new code?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left text-[14px] leading-[1.55]">
                <p>
                  Do this if someone has a photo or screenshot of your code — say you posted it
                  online — and you would rather it stopped working.
                </p>
                <div>
                  <p className="font-semibold text-foreground">What changes</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    <li>You get a fresh code straight away, on this screen.</li>
                    <li>The old one stops working immediately — nobody can use it again.</li>
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-foreground">What stays exactly as it is</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    <li>Every stamp you have collected.</li>
                    <li>Your cards at every shop, and any reward that is ready.</li>
                    <li>Your account, your name and your sign-in.</li>
                  </ul>
                </div>
                <p className="text-muted-foreground">
                  Your stamps live on your account, not on the code, so nothing is lost. You can
                  only do this once a minute.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my code</AlertDialogCancel>
            <Button onClick={() => void rotate()} disabled={rotating} data-testid="btn-rotate-confirm">
              Get a new code
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
