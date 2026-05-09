import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  type User,
  useGetUsersMe,
  usePostAuthLogin,
  usePostAuthLogout,
  getGetUsersMeQueryKey,
  setAuthTokenGetter,
} from '@workspace/api-client-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

const TOKEN_KEY = 'lnfc_token';

interface AuthContextValue {
  currentUser: User | null;
  token: string | null;
  isLoadingUser: boolean;
  login: (name: string, email: string) => Promise<void>;
  logout: () => Promise<void>;
  openLogin: () => void;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  currentUser: null,
  token: null,
  isLoadingUser: false,
  login: async () => {},
  logout: async () => {},
  openLogin: () => {},
  refreshUser: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  // Initialize token and set auth getter synchronously before first render
  const [token, setToken] = useState<string | null>(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (stored) setAuthTokenGetter(() => stored);
    return stored;
  });

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');

  // Keep the auth token getter in sync whenever token changes
  useEffect(() => {
    setAuthTokenGetter(token ? () => token : null);
  }, [token]);

  // Restore user from API when token exists
  const { data: userFromApi, isLoading: queryIsLoading } = useGetUsersMe({
    query: { enabled: !!token, retry: false, queryKey: getGetUsersMeQueryKey() },
  });

  useEffect(() => {
    if (userFromApi) setCurrentUser(userFromApi);
  }, [userFromApi]);

  // isLoadingUser: true only while we have a token but haven't resolved the user yet
  const isLoadingUser = !!token && queryIsLoading && !currentUser;

  const { mutateAsync: loginApi } = usePostAuthLogin();
  const { mutateAsync: logoutApi } = usePostAuthLogout();

  const login = useCallback(
    async (userName: string, userEmail: string) => {
      const response = await loginApi({
        data: { name: userName.trim(), email: userEmail.trim().toLowerCase() },
      });
      const newToken = response.token;
      localStorage.setItem(TOKEN_KEY, newToken);
      setToken(newToken);
      setAuthTokenGetter(() => newToken);
      setCurrentUser(response.user);
      setShowLogin(false);
      setName('');
      setEmail('');
      setFormError('');
    },
    [loginApi],
  );

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } catch {
      // ignore server errors — clear local state regardless
    }
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setAuthTokenGetter(null);
    setCurrentUser(null);
    queryClient.clear();
  }, [logoutApi, queryClient]);

  const openLogin = useCallback(() => setShowLogin(true), []);

  const refreshUser = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetUsersMeQueryKey() });
  }, [queryClient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) { setFormError('Please enter your name.'); return; }
    if (!email.trim() || !email.includes('@')) { setFormError('Please enter a valid email.'); return; }
    try {
      await login(name, email);
    } catch {
      setFormError('Login failed. Please try again.');
    }
  };

  return (
    <AuthContext.Provider value={{ currentUser, token, isLoadingUser, login, logout, openLogin, refreshUser }}>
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
            {formError && <p className="text-[14px] text-red-500 tracking-[-0.224px]">{formError}</p>}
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
