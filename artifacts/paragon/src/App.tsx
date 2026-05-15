import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from '@clerk/react';
import { Switch, Route, useLocation, Router as WouterRouter, Redirect, Link } from 'wouter';
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";

// Import pages
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Groups from "./pages/Groups";
import GroupDetail from "./pages/GroupDetail";
import Commissions from "./pages/Commissions";
import Quotes from "./pages/Quotes";
import QuoteDetail from "./pages/QuoteDetail";
import Carriers from "./pages/Carriers";
import BenefitGuides from "./pages/BenefitGuides";
import BenefitGuideDetail from "./pages/BenefitGuideDetail";
import RFP from "./pages/RFP";
import Renewals from "./pages/Renewals";
import AdminUsers from "./pages/AdminUsers";
import Settings from "./pages/Settings";
import Team from "./pages/Team";
import AIAssistant from "./pages/AIAssistant";
import Agencies from "./pages/Agencies";
import AppLayout from "./components/layout/AppLayout";

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

function SignInPage() {
  // To update login providers, app branding, or OAuth settings use the Auth
  // pane in the workspace toolbar. More information can be found in the Replit docs.
  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2rem' }}>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  // To update login providers, app branding, or OAuth settings use the Auth
  // pane in the workspace toolbar. More information can be found in the Replit docs.
  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2rem' }}>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);
  return null;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <Landing />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType<any> }) {
  return (
    <>
      <Show when="signed-in">
        <AppLayout>
          <Component />
        </AppLayout>
      </Show>
      <Show when="signed-out">
        <Redirect to="/" />
      </Show>
    </>
  );
}

function ProtectedRouteWithParams<T extends object>({ component: Component, params }: { component: React.ComponentType<{ params: T }>; params: T }) {
  return (
    <>
      <Show when="signed-in">
        <AppLayout>
          <Component params={params} />
        </AppLayout>
      </Show>
      <Show when="signed-out">
        <Redirect to="/" />
      </Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            
            <Route path="/dashboard"><ProtectedRoute component={Dashboard} /></Route>
            
            <Route path="/groups"><ProtectedRoute component={Groups} /></Route>
            <Route path="/groups/:id"><ProtectedRoute component={GroupDetail} /></Route>
            
            <Route path="/audit"><Redirect to="/groups" /></Route>
            <Route path="/audit/:id"><Redirect to="/groups" /></Route>

            <Route path="/sales"><Redirect to="/quotes" /></Route>
            <Route path="/sales/:id"><Redirect to="/quotes" /></Route>

            <Route path="/commissions"><ProtectedRoute component={Commissions} /></Route>

            <Route path="/quotes"><ProtectedRoute component={Quotes} /></Route>
            <Route path="/quotes/:id">
              {(params) => <ProtectedRouteWithParams component={QuoteDetail} params={params as { id: string }} />}
            </Route>

            <Route path="/carriers"><ProtectedRoute component={Carriers} /></Route>

            <Route path="/renewals"><ProtectedRoute component={Renewals} /></Route>

            <Route path="/rfp"><ProtectedRoute component={RFP} /></Route>

            <Route path="/rep"><Redirect to="/dashboard" /></Route>
            <Route path="/admin/users"><ProtectedRoute component={AdminUsers} /></Route>

            <Route path="/settings"><ProtectedRoute component={Settings} /></Route>
            <Route path="/help"><Redirect to="/settings" /></Route>
            <Route path="/team"><ProtectedRoute component={Team} /></Route>
            <Route path="/time"><Redirect to="/dashboard" /></Route>

            <Route path="/ai"><ProtectedRoute component={AIAssistant} /></Route>
            <Route path="/agencies"><ProtectedRoute component={Agencies} /></Route>

            <Route path="/benefit-guides"><ProtectedRoute component={BenefitGuides} /></Route>
            <Route path="/benefit-guides/:id">
              {(params) => <ProtectedRouteWithParams component={BenefitGuideDetail} params={params as { id: string }} />}
            </Route>

            <Route component={NotFound} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
