import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/lib/theme";
import { Navbar } from "@/components/layout/navbar";
import { TabBar } from "@/components/layout/tab-bar";
import { Footer } from "@/components/layout/footer";

import Home from "@/pages/home";
import Explore from "@/pages/explore";
import CompanyPage from "@/pages/company";
import JoinPage from "@/pages/join";
import CardPage from "@/pages/card";
import CodePage from "@/pages/code";
import Profile from "@/pages/profile";
import Admin from "@/pages/admin";
import StaffScan from "@/pages/staff-scan";
import Poster from "@/pages/poster";
import Dashboard from "@/pages/dashboard";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/explore" component={Explore} />
      <Route path="/company/:id" component={CompanyPage} />
      <Route path="/j/:slug">{() => <JoinPage />}</Route>
      {/* NFC tags printed before the join QR existed still land on the join page. */}
      <Route path="/nfc/:slug">{() => <JoinPage viaNfc />}</Route>
      <Route path="/code" component={CodePage} />
      <Route path="/card/:merchantId">{() => <CardPage />}</Route>
      <Route path="/profile" component={Profile} />
      <Route path="/admin" component={Admin} />
      <Route path="/m/scan" component={StaffScan} />
      <Route path="/m/dashboard" component={Dashboard} />
      <Route path="/m/poster/:merchantId">{() => <Poster />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

/**
 * Staff surfaces run without the customer chrome. A till scanner with a
 * "My cards" tab in thumb reach is an invitation to leave the queue screen
 * mid-transaction, and the shop's branding should not compete with ours.
 */
function Shell() {
  const [location] = useLocation();
  const isStaff = location.startsWith("/m/");

  if (isStaff) {
    return (
      <main id="main" tabIndex={-1} className="min-h-[100dvh]">
        <Router />
      </main>
    );
  }

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      {/* Bottom padding clears the phone tab bar. */}
      <main id="main" tabIndex={-1} className="pb-16 sm:pb-0">
        <Router />
      </main>
      <Footer />
      <TabBar />
    </>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
      {/* Honours prefers-reduced-motion for every framer-motion animation. */}
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Shell />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
