import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

import { auth, db, usingEmulator } from '@/lib/firebase';
import { useCustomer } from '@/lib/data/hooks';
import { updateProfile } from '@/lib/data/mutations';
import type { CustomerProfile } from '@/lib/data/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button, TextField } from '@/components/app/kit';

const PENDING_EMAIL = 'lnfc_pending_email';

/** Query parameters Firebase adds to a sign-in link; stripped once it is used. */
const LINK_PARAMS = ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl', 'tenantId'];

/* =============================================================================
   Auth model.

   Customers are registered accounts: an email sign-in link (no password) or
   Google. There is no anonymous session — browsing the directory needs no
   account, and a card and a scan code exist only once someone has registered.

   The customer document is created on first sign-in. An account with no name
   yet (the email-link path) is asked for one before it counts as signed in:
   `currentUser` is the profile once it has a name, so every signed-in /
   signed-out branch in the UI tests exactly that.
   ========================================================================== */

interface AuthContextValue {
  /** Present once signed in, whether or not the profile has a name yet. */
  uid: string | null;
  /** The customer document. */
  profile: CustomerProfile | null;
  /** The profile once it has a name on it, else null. */
  currentUser: CustomerProfile | null;
  isLoadingUser: boolean;
  logout: () => Promise<void>;
  /** Opens sign-in. A string `reason` replaces the heading, e.g. "Join Café Nero". */
  openLogin: (reason?: unknown) => void;
}

const AuthContext = createContext<AuthContextValue>({
  uid: null,
  profile: null,
  currentUser: null,
  isLoadingUser: true,
  logout: async () => {},
  openLogin: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

/** Creates the customer document on first sign-in, with one random identity token. */
async function ensureCustomerDoc(user: FirebaseUser): Promise<void> {
  const ref = doc(db, 'customers', user.uid);
  if ((await getDoc(ref)).exists()) return;

  const identityToken = crypto.randomUUID();
  await setDoc(ref, {
    displayName: user.displayName?.trim() || null,
    email: user.email,
    avatar: user.photoURL ?? '',
    identityToken,
    isAnonymous: false,
    followedMerchants: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // The token → uid map the staff scanner resolves. Server-read only.
  await setDoc(doc(db, 'identityIndex', identityToken), {
    uid: user.uid,
    createdAt: serverTimestamp(),
  }).catch(() => {
    /* A second tab raced us to it; the customer document is what matters. */
  });
}

/** The current URL minus anything a sign-in link added to it. */
function cleanUrl(): string {
  const url = new URL(window.location.href);
  LINK_PARAMS.forEach((p) => url.searchParams.delete(p));
  return `${url.pathname}${url.search}${url.hash}`;
}

type Step = 'choose' | 'sent' | 'confirm-email' | 'name';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const completing = useRef(false);

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('choose');
  const [reason, setReason] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const { data: profile, loading: profileLoading } = useCustomer(uid);

  /* Finishes an email sign-in link, if this page load is one. */
  const completeEmailLink = useCallback(async (address: string) => {
    await signInWithEmailLink(auth, address, window.location.href);
    localStorage.removeItem(PENDING_EMAIL);
    window.history.replaceState({}, '', cleanUrl());
  }, []);

  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href) || completing.current) return;
    completing.current = true;
    const stored = localStorage.getItem(PENDING_EMAIL);
    if (stored) {
      completeEmailLink(stored).catch((err) => {
        console.error('Email link sign-in failed', err);
        setStep('choose');
        setFormError('That sign-in link has expired or was already used. Send a new one.');
        setOpen(true);
      });
    } else {
      // Opened on a different device from the one that asked for it. Firebase
      // needs the address again before it will honour the link.
      setStep('confirm-email');
      setOpen(true);
    }
  }, [completeEmailLink]);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (user?.isAnonymous) {
        // A session left over from the anonymous-first build. Customers are
        // registered accounts now; drop it and start signed out.
        await signOut(auth);
        return;
      }
      if (user) {
        try {
          await ensureCustomerDoc(user);
        } catch (err) {
          console.error('Profile setup failed', err);
        }
      }
      setUid(user?.uid ?? null);
      setAuthReady(true);
    });
  }, []);

  // A signed-in account with no name is not finished: ask for one.
  const needsName = !!uid && !profileLoading && !!profile && !profile.displayName;
  useEffect(() => {
    if (!needsName) return;
    setStep('name');
    setFormError('');
    setOpen(true);
  }, [needsName]);

  // Signing in by any route closes the dialog, unless a name is still needed.
  useEffect(() => {
    if (uid && profile?.displayName) setOpen(false);
  }, [uid, profile?.displayName]);

  const openLogin = useCallback(
    (why?: unknown) => {
      // Pages often pass this straight to onClick, which hands it an event.
      setReason(typeof why === 'string' ? why : null);
      setFormError('');
      setDevLink(null);
      setStep(needsName ? 'name' : 'choose');
      setOpen(true);
    },
    [needsName],
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const withGoogle = async () => {
    setFormError('');
    setBusy(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked') {
        // Some in-app browsers refuse popups; a full-page redirect still works.
        await signInWithRedirect(auth, provider);
        return;
      }
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        console.error(err);
        setFormError('Google sign-in didn’t work. Try again, or use your email.');
      }
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setFormError('That email address does not look right.');
      return;
    }
    setBusy(true);
    try {
      localStorage.setItem(PENDING_EMAIL, clean);
      // Come back to exactly this page — a join link keeps its shop and till.
      await sendSignInLinkToEmail(auth, clean, {
        url: `${window.location.origin}${cleanUrl()}`,
        handleCodeInApp: true,
      });
      setStep('sent');

      // Local convenience only: the emulator never sends mail, so surface the
      // link it generated instead of making you dig through its logs.
      if (usingEmulator) {
        try {
          const res = await fetch(
            'http://127.0.0.1:9099/emulator/v1/projects/demo-localnfc/oobCodes',
          );
          const body = (await res.json()) as { oobCodes?: { email: string; oobLink: string }[] };
          const match = [...(body.oobCodes ?? [])].reverse().find((c) => c.email === clean);
          if (match) setDevLink(match.oobLink);
        } catch {
          /* emulator not reachable — its log still has the link */
        }
      }
    } catch (err) {
      console.error(err);
      setFormError('We could not send the link. Check the address and try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirmEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      await completeEmailLink(email.trim().toLowerCase());
    } catch {
      setFormError('That isn’t the address the link was sent to.');
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setFormError('Enter your name so shops know who is at the counter.');
      return;
    }
    if (!uid) return;
    setBusy(true);
    try {
      await updateProfile(uid, { displayName: clean });
    } catch (err) {
      console.error(err);
      setFormError('That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const currentUser = profile?.displayName ? profile : null;

  const copy: Record<Step, { title: string; body: string }> = {
    choose: {
      title: reason ?? 'Sign in or register',
      body: 'One card for every shop on the network. No password — new here and this creates your account.',
    },
    sent: {
      title: 'Check your email',
      body: `We sent a sign-in link to ${email.trim()}. Open it on this phone to finish.`,
    },
    'confirm-email': {
      title: 'Confirm your email',
      body: 'This link was opened on a different device. Enter the address it was sent to.',
    },
    name: {
      title: 'What should shops call you?',
      body: 'Staff see this when they scan your card.',
    },
  };

  return (
    <AuthContext.Provider
      value={{
        uid,
        profile,
        currentUser,
        isLoadingUser: !authReady || (!!uid && profileLoading),
        logout,
        openLogin,
      }}
    >
      {children}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-2rem)] rounded-[var(--radius)] sm:max-w-[400px] card-surface shadow-raised p-6">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle
              className="font-display text-[24px] font-extrabold leading-tight"
              data-testid="login-dialog-title"
            >
              {copy[step].title}
            </DialogTitle>
            <DialogDescription className="text-[14px] leading-[1.55] text-ink-2">
              {copy[step].body}
            </DialogDescription>
          </DialogHeader>

          {step === 'choose' && (
            <div className="mt-5 space-y-4">
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => void withGoogle()}
                disabled={busy}
                data-testid="button-login-google"
              >
                <GoogleMark />
                Continue with Google
              </Button>

              <div className="flex items-center gap-3 text-[12px] text-muted-foreground" aria-hidden="true">
                <span className="h-px flex-1 bg-rule" />
                or
                <span className="h-px flex-1 bg-rule" />
              </div>

              <form onSubmit={sendLink} className="space-y-3">
                <TextField
                  id="login-email"
                  label="Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  data-testid="input-login-email"
                />
                <Button
                  type="submit"
                  className="w-full"
                  disabled={busy}
                  data-testid="button-login-submit"
                >
                  Email me a sign-in link
                </Button>
              </form>
            </div>
          )}

          {step === 'sent' && (
            <div className="mt-5 space-y-3">
              {devLink && (
                <a
                  href={devLink}
                  className="block rounded-[10px] border border-dashed border-rule-strong bg-surface-2 p-3 text-[13px] font-semibold text-primary break-all"
                  data-testid="dev-signin-link"
                >
                  Emulator: open sign-in link →
                </a>
              )}
              <Button variant="secondary" className="w-full" onClick={() => setStep('choose')}>
                Use a different email
              </Button>
            </div>
          )}

          {step === 'confirm-email' && (
            <form onSubmit={confirmEmail} className="mt-5 space-y-3">
              <TextField
                id="confirm-email"
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
              <Button type="submit" className="w-full" disabled={busy}>
                Finish signing in
              </Button>
            </form>
          )}

          {step === 'name' && (
            <form onSubmit={saveName} className="mt-5 space-y-3">
              <TextField
                id="login-name"
                label="Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                data-testid="input-login-name"
              />
              <Button type="submit" className="w-full" disabled={busy} data-testid="button-save-name">
                Continue
              </Button>
            </form>
          )}

          {formError && (
            <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
              {formError}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </AuthContext.Provider>
  );
}

/** Google's "G", drawn in the current text colour — no brand hex in app code. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.72 14.54 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51z" />
    </svg>
  );
}
