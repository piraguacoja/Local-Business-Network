import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  EmailAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailLink,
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
const PENDING_NAME = 'lnfc_pending_name';

/* =============================================================================
   Auth model.

   Everyone is signed in from the first paint — anonymously. That is what makes
   "stamp first, identify later" possible: a card can exist before a name does.
   Claiming the account sends an email link and upgrades the SAME uid through
   linkWithCredential, so stamps collected anonymously carry over rather than
   needing to be merged.

   `currentUser` is the *claimed* profile, so every existing signed-in / signed-
   out branch in the UI keeps its meaning.
   ========================================================================== */

interface AuthContextValue {
  /** Present from the first paint. Anonymous until claimed. */
  uid: string | null;
  /** The customer document, claimed or not. */
  profile: CustomerProfile | null;
  /** The profile once it has a name on it, else null. */
  currentUser: CustomerProfile | null;
  isLoadingUser: boolean;
  login: (name: string, email: string) => Promise<void>;
  logout: () => Promise<void>;
  openLogin: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  uid: null,
  profile: null,
  currentUser: null,
  isLoadingUser: true,
  login: async () => {},
  logout: async () => {},
  openLogin: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

/** Creates the customer document, and claims one random identity token for it. */
async function ensureCustomerDoc(uid: string): Promise<void> {
  const ref = doc(db, 'customers', uid);
  if ((await getDoc(ref)).exists()) return;

  const identityToken = crypto.randomUUID();
  await setDoc(ref, {
    displayName: null,
    email: null,
    avatar: '',
    identityToken,
    isAnonymous: true,
    followedMerchants: [],
    joinedVia: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // The token → uid map the staff scanner resolves. Server-read only.
  await setDoc(doc(db, 'identityIndex', identityToken), {
    uid,
    createdAt: serverTimestamp(),
  }).catch(() => {
    /* A second tab raced us to it; the customer document is what matters. */
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const completing = useRef(false);

  const [showLogin, setShowLogin] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const { data: profile, loading: profileLoading } = useCustomer(uid);

  /* Completes a sign-in link, preserving the anonymous uid where possible. */
  const completeEmailLink = useCallback(async (user: FirebaseUser) => {
    const href = window.location.href;
    const storedEmail = localStorage.getItem(PENDING_EMAIL);
    if (!storedEmail) return;

    const credential = EmailAuthProvider.credentialWithLink(storedEmail, href);
    let finalUid = user.uid;

    try {
      // The good path: the anonymous account becomes a permanent one in place.
      const result = await linkWithCredential(user, credential);
      finalUid = result.user.uid;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use' ||
        code === 'auth/provider-already-linked'
      ) {
        // They already have an account on this email — sign into it instead.
        const result = await signInWithEmailLink(auth, storedEmail, href);
        finalUid = result.user.uid;
      } else {
        throw err;
      }
    }

    await ensureCustomerDoc(finalUid);
    const pendingName = localStorage.getItem(PENDING_NAME);
    await updateProfile(finalUid, {
      displayName: pendingName || storedEmail.split('@')[0],
      email: storedEmail,
    });

    localStorage.removeItem(PENDING_EMAIL);
    localStorage.removeItem(PENDING_NAME);
    // Drop the credential out of the address bar.
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error('Anonymous sign-in failed', err);
          setAuthReady(true);
        }
        return; // this handler fires again with the new user
      }

      try {
        await ensureCustomerDoc(user.uid);
        if (isSignInWithEmailLink(auth, window.location.href) && !completing.current) {
          completing.current = true;
          await completeEmailLink(user);
        }
      } catch (err) {
        console.error('Session setup failed', err);
      }

      setUid(auth.currentUser?.uid ?? user.uid);
      setAuthReady(true);
    });
  }, [completeEmailLink]);

  const login = useCallback(async (userName: string, userEmail: string) => {
    const cleanEmail = userEmail.trim().toLowerCase();
    localStorage.setItem(PENDING_EMAIL, cleanEmail);
    localStorage.setItem(PENDING_NAME, userName.trim());

    await sendSignInLinkToEmail(auth, cleanEmail, {
      url: `${window.location.origin}${window.location.pathname}`,
      handleCodeInApp: true,
    });
    setLinkSent(true);

    // Local convenience only: the emulator never sends mail, so surface the
    // link it generated instead of making you dig through its logs.
    if (usingEmulator) {
      try {
        const res = await fetch(
          'http://127.0.0.1:9099/emulator/v1/projects/demo-localnfc/oobCodes',
        );
        const body = (await res.json()) as {
          oobCodes?: { email: string; oobLink: string }[];
        };
        const match = [...(body.oobCodes ?? [])]
          .reverse()
          .find((c) => c.email === cleanEmail);
        if (match) setDevLink(match.oobLink);
      } catch {
        /* emulator not reachable — the console log still has it */
      }
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUid(null);
    // onAuthStateChanged issues a fresh anonymous session immediately.
  }, []);

  const openLogin = useCallback(() => {
    setShowLogin(true);
    setLinkSent(false);
    setDevLink(null);
    setFormError('');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Enter your name so shops know who is at the counter.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setFormError('That email address does not look right.');
      return;
    }
    try {
      await login(name, email);
    } catch (err) {
      console.error(err);
      setFormError('We could not send the link. Check the address and try again.');
    }
  };

  const currentUser = profile?.displayName ? profile : null;

  return (
    <AuthContext.Provider
      value={{
        uid,
        profile,
        currentUser,
        isLoadingUser: !authReady || (!!uid && profileLoading),
        login,
        logout,
        openLogin,
      }}
    >
      {children}

      <Dialog open={showLogin} onOpenChange={setShowLogin}>
        <DialogContent className="sm:max-w-[400px] card-surface shadow-raised p-6">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle
              className="font-display text-[24px] font-extrabold leading-tight"
              data-testid="login-dialog-title"
            >
              {linkSent ? 'Check your email' : 'Keep your stamps'}
            </DialogTitle>
            <DialogDescription className="text-[14px] leading-[1.55] text-ink-2">
              {linkSent
                ? `We sent a sign-in link to ${email}. Open it on this phone and your card is saved.`
                : 'No password. Your stamps already exist on this device — add an email so they survive a new phone.'}
            </DialogDescription>
          </DialogHeader>

          {linkSent ? (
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
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => setLinkSent(false)}
              >
                Use a different email
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
              {formError && (
                <p role="alert" className="text-[13px] font-semibold text-destructive">
                  {formError}
                </p>
              )}
              <Button type="submit" className="w-full" data-testid="button-login-submit">
                Send sign-in link
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AuthContext.Provider>
  );
}
