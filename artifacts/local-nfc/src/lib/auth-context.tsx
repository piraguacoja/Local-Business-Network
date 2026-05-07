import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  User,
  createUser,
  getCurrentUserId,
  getUser,
  setCurrentUserId,
} from '@/lib/store';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

interface AuthContextValue {
  currentUser: User | null;
  login: (name: string, email: string) => void;
  logout: () => void;
  openLogin: () => void;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  currentUser: null,
  login: () => {},
  logout: () => {},
  openLogin: () => {},
  refreshUser: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const id = getCurrentUserId();
    if (id) {
      const user = getUser(id);
      setCurrentUser(user);
    }
  }, []);

  const login = useCallback((userName: string, userEmail: string) => {
    const user = createUser(userName.trim(), userEmail.trim().toLowerCase());
    setCurrentUserId(user.id);
    setCurrentUser(user);
    setShowLogin(false);
    setName('');
    setEmail('');
    setError('');
  }, []);

  const logout = useCallback(() => {
    setCurrentUserId(null);
    setCurrentUser(null);
  }, []);

  const openLogin = useCallback(() => setShowLogin(true), []);

  const refreshUser = useCallback(() => {
    const id = getCurrentUserId();
    if (id) setCurrentUser(getUser(id));
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Please enter your name.'); return; }
    if (!email.trim() || !email.includes('@')) { setError('Please enter a valid email.'); return; }
    login(name, email);
  };

  return (
    <AuthContext.Provider value={{ currentUser, login, logout, openLogin, refreshUser }}>
      {children}
      <Dialog open={showLogin} onOpenChange={setShowLogin}>
        <DialogContent className="sm:max-w-sm rounded-[18px] border border-[#e0e0e0] p-8">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-[28px] font-semibold tracking-[-0.374px] text-[#1d1d1f]" data-testid="login-dialog-title">
              Sign in
            </DialogTitle>
            <DialogDescription className="text-[17px] text-[#7a7a7a] tracking-[-0.374px] leading-[1.47]">
              Enter your name and email to continue.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <label className="text-[14px] font-semibold text-[#1d1d1f] tracking-[-0.224px]">Name</label>
              <input
                data-testid="input-login-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full h-11 rounded-full border border-[#e0e0e0] px-5 text-[17px] text-[#1d1d1f] tracking-[-0.374px] outline-none focus:border-[#0066cc] transition-colors bg-white"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[14px] font-semibold text-[#1d1d1f] tracking-[-0.224px]">Email</label>
              <input
                data-testid="input-login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 rounded-full border border-[#e0e0e0] px-5 text-[17px] text-[#1d1d1f] tracking-[-0.374px] outline-none focus:border-[#0066cc] transition-colors bg-white"
              />
            </div>
            {error && <p className="text-[14px] text-red-500 tracking-[-0.224px]">{error}</p>}
            <button
              data-testid="button-login-submit"
              type="submit"
              className="w-full rounded-full bg-[#0066cc] text-white text-[17px] tracking-[-0.374px] py-[11px] font-normal active:scale-95 transition-transform cursor-pointer mt-2"
            >
              Continue
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </AuthContext.Provider>
  );
}
