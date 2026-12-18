import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./_core/hooks/useAuth";
import { getLoginUrl } from "./const";
import { useEffect } from "react";

// Public pages
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import BusinessDirectory from "./pages/BusinessDirectory";

// Onboarding
import Onboarding from "./pages/Onboarding";
import ForBusinesses from "./pages/ForBusinesses";

// Consumer pages
import ConsumerDashboard from "./pages/consumer/Dashboard";
import ConsumerCard from "./pages/consumer/LoyaltyCard";
import ConsumerDiscover from "./pages/consumer/Discover";
import ConsumerRedemptions from "./pages/consumer/Redemptions";
import ConsumerTransactions from "./pages/consumer/Transactions";

// Merchant pages
import MerchantRegister from "./pages/merchant/Register";
import MerchantDashboard from "./pages/merchant/Dashboard";

// Legal
import { PrivacyPage, TermsPage } from "./pages/Legal";

// Admin pages
import AdminDashboard from "./pages/admin/Dashboard";
import AdminMerchants from "./pages/admin/Businesses";

// ─── Route Guards ─────────────────────────────────────────────────────────────
// Client guards are for navigation only; every procedure is enforced server-side.
type Requirement = "consumer" | "merchant" | "admin" | "signedIn";

function ProtectedRoute({
  component: Component,
  require,
}: {
  component: React.ComponentType;
  require: Requirement;
}) {
  const { user, loading } = useAuth();
  const [, navigate] = useLocation();

  const allowed =
    !!user &&
    (require === "signedIn" ||
      (require === "consumer" && !!user.consumer) ||
      (require === "merchant" && user.merchants.length > 0) ||
      (require === "admin" && user.isAdmin));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      window.location.href = getLoginUrl();
      return;
    }
    if (!allowed) navigate("/onboarding");
  }, [loading, user, allowed, navigate]);

  if (loading || !allowed) return null;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      {/* Public */}
      <Route path="/" component={Home} />
      <Route path="/login" component={Login} />
      <Route path="/directory" component={BusinessDirectory} />

      {/* Onboarding — create a local member profile or apply as a business */}
      <Route path="/onboarding" component={Onboarding} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/privacy" component={PrivacyPage} />

      {/* Public business info page */}
      <Route path="/for-businesses" component={ForBusinesses} />

      {/* Consumer — only accessible to consumers */}
      <Route path="/dashboard">
        {() => <ProtectedRoute component={ConsumerDashboard} require="consumer" />}
      </Route>
      <Route path="/card/:merchantId">
        {() => <ProtectedRoute component={ConsumerCard} require="consumer" />}
      </Route>
      <Route path="/discover">
        {() => <ProtectedRoute component={ConsumerDiscover} require="consumer" />}
      </Route>
      <Route path="/redemptions">
        {() => <ProtectedRoute component={ConsumerRedemptions} require="consumer" />}
      </Route>
      <Route path="/transactions">
        {() => <ProtectedRoute component={ConsumerTransactions} require="consumer" />}
      </Route>

      {/* Merchant — independent business onboarding and portal */}
      <Route path="/merchant/register">
        {() => <ProtectedRoute component={MerchantRegister} require="signedIn" />}
      </Route>
      <Route path="/merchant">
        {() => <ProtectedRoute component={MerchantDashboard} require="merchant" />}
      </Route>

      {/* Admin — only accessible to admin */}
      <Route path="/admin">
        {() => <ProtectedRoute component={AdminDashboard} require="admin" />}
      </Route>
      <Route path="/admin/businesses">
        {() => <ProtectedRoute component={AdminMerchants} require="admin" />}
      </Route>

      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
