import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { SolanaWalletProvider } from "@/contexts/SolanaWalletContext";
// v10.2 — simulated launchpad wallet bridge removed; tokens are now read-only discovery
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthGateProvider } from "@/components/AuthGateDialog";
import AppLayout from "@/components/AppLayout";
import FlowAuthGuard from "@/components/FlowAuthGuard";
import AuthPage from "@/pages/AuthPage";
import LandingPage from "@/pages/LandingPage";
import AccessGatePage from "@/pages/AccessGatePage";

import ProjectsPage from "@/pages/ProjectsPage";
import StudioPage from "@/pages/StudioPage";
import ProjectDetailPage from "@/pages/ProjectDetailPage";
import BackerDeskPage from "@/pages/BackerDeskPage";
import PitchCardPage from "@/pages/PitchCardPage";
import CollabDeskPage from "@/pages/CollabDeskPage";
import ProjectCanvasPage from "@/pages/ProjectCanvasPage";
import CalendarPage from "@/pages/CalendarPage";
import LaunchHelperPage from "@/pages/LaunchHelperPage";
import CampaignProofPage from "@/pages/CampaignProofPage";
import CommunityBoard from "@/components/initiatives/CommunityBoard";
// FlowModePage is the public Verified-IP browser.

import CreatorsHubPage from "@/pages/CreatorsHubPage";
import ListingDetailPage from "@/pages/ListingDetailPage";
import SmartboardDetailPage from "@/pages/SmartboardDetailPage";
import SmartboardPresentationPage from "@/pages/SmartboardPresentationPage";
import ProfileDetailPage from "@/pages/ProfileDetailPage";

import MessagesPage from "@/pages/MessagesPage";
import MyWorkPage from "@/pages/MyWorkPage";
import SettingsPage from "@/pages/SettingsPage";
import ServicesPage from "@/pages/ServicesPage";
import CreditShopPage from "@/pages/CreditShopPage";
// DropRoomsPage retained as a file but no longer routed at /drop-rooms (redirects to /projects).
import { LegacyAliasRedirect } from "@/components/LegacyAliasRedirect";
import { NAV_ALIASES } from "@/config/navigation";
import DropRoomDetailPage from "@/pages/DropRoomDetailPage";
import AdminPage from "@/pages/AdminPage";
import CuratorPage from "@/pages/CuratorPage";
import ConciergePage from "@/pages/ConciergePage";
import StudiosPage from "@/pages/StudiosPage";
import StudioDetailPage from "@/pages/StudioDetailPage";
import StudioApplicationPage from "@/pages/StudioApplicationPage";
import StudioManagePage from "@/pages/StudioManagePage";
import ExploreStudiosPage from "@/pages/ExploreStudiosPage";
import ExploreCreatorsPage from "@/pages/ExploreCreatorsPage";
import RoleSelectPage from "@/pages/RoleSelectPage";
import FanOnboardingPage from "@/pages/FanOnboardingPage";
import MusicianOnboardingPage from "@/pages/MusicianOnboardingPage";
import PortfolioPage from "@/pages/PortfolioPage"; // v10.4: restored as a top-level sidebar destination.
import MarketplacePage from "@/pages/MarketplacePage";

import HomePage from "@/pages/HomePage";
import HomeFeedPage from "@/pages/HomeFeedPage";
import DiscoverPage from "@/pages/DiscoverPage";
// ChartsPage retired — /charts redirects to /home.
import TreasuryPage from "@/pages/TreasuryPage";
import CardPage from "@/pages/CardPage";

import InfrastructurePage from "@/pages/InfrastructurePage";

// WorksPage is no longer routed here — it's mounted inside SettingsPage
// (Provenance section). /works redirects to /settings#provenance below.
// /spaces and /events browse pages retired (v9.8) — both redirect into the
// Connect room (/market) so Spaces and Events live as tabs there. Detail and
// create routes (/spaces/events/:id, /spaces/events/new) stay live.
// PeoplePage retained but unrouted — /people redirects to /discover.
// HubPage retired in v8 — /stream + /hub redirect to /discover.
import EventCreatePage from "@/pages/EventCreatePage";
import EventDetailPage from "@/pages/EventDetailPage";
// EventsExplorePage retired (v8.5) — events now live inside Conversations → Events tab
import EventManagePage from "@/pages/EventManagePage";
import TicketDetailPage from "@/pages/TicketDetailPage";
import TicketCheckoutReturnPage from "@/pages/TicketCheckoutReturnPage";
import { ProfileRedirect } from "@/components/ProfileRedirect";
import FlowModePage from "@/pages/FlowModePage";
// v10.2 — LaunchRedirect / LaunchDetailPage removed from the router; deep links redirect to Discover.
// /rewards now redirects to /credits?tab=how — explainer lives inside Creator Pass
import SwapHistoryPage from "@/pages/SwapHistoryPage";
import UnsubscribePage from "@/pages/UnsubscribePage";
import VerificationPage from "@/pages/VerificationPage";
import SceneRoomPage from "@/pages/SceneRoomPage";

import VaultRoomPage from "@/pages/VaultRoomPage";
// v11 — ConnectMatchPage retired; /connect/match now redirects to /market.
import NotFound from "./pages/NotFound";
import CheckoutReturn from "@/pages/CheckoutReturn";
import SubscriptionsPage from "@/pages/SubscriptionsPage";
import ReleasePage from "@/pages/ReleasePage";
import WhyLaunchCoinPage from "@/pages/WhyLaunchCoinPage";
import ArSplitterGuidePage from "@/pages/ArSplitterGuidePage";
import { useParams, Navigate as NavigateAlias } from "react-router-dom";
import { EventNotFound } from "@/components/events/EventNotFound";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LegacyEventRedirect = ({ manage = false }: { manage?: boolean }) => {
  const { id } = useParams();
  // Bail out early if the URL param isn't a valid UUID — otherwise we'd
  // redirect into /spaces/events/:id and trigger a doomed Supabase
  // lookup. Show a friendly not-found state instead.
  if (!id || !UUID_RE.test(id)) {
    return (
      <EventNotFound
        title="Invalid event link"
        message="That URL doesn't point to a real event ID."
        badId={id}
      />
    );
  }
  return <NavigateAlias to={`/spaces/events/${id}${manage ? "/manage" : ""}`} replace />;
};

const queryClient = new QueryClient();

/**
 * Registry of all top-level route path patterns (as passed to <Route path=...>).
 * Used by the dev-only nav-link sanity check in AppLayout to warn when a
 * configured header link has no matching route.
 *
 * Keep this list in sync with the <Route> elements below. Dynamic segments
 * use the standard `:param` syntax.
 */
export const REGISTERED_ROUTE_PATHS: string[] = [
  "/auth",
  "/onboarding",
  "/onboarding/fan",
  "/onboarding/musician",
  "/landing",
  "/infrastructure",
  "/works",
  "/explore/studios",
  "/explore/studios/:id",
  "/explore/creators",
  "/explore/creators/:id",
  "/",
  "/dashboard",
  "/scene",
  "/market",
  "/vault",
  "/discover",
  
  "/treasury",

  "/stream",
  "/hub",
  "/profile",
  "/spaces",
  "/events",
  "/spaces/events/:id",
  "/spaces/events/new",
  "/spaces/events/:id/manage",
  "/studios",
  "/studios/:id",
  "/studios/apply",
  "/studios/:id/manage",
  "/services",
  "/projects",
  "/projects/:id",
  "/backer",
  "/backer/:projectId",
  "/pitch/:projectId",
  "/collab/:projectId",
  "/calendar",
  "/launch-helper",
  "/campaigns/:id",
  "/bookings",
  "/credits",
  "/purchases",
  "/rewards",
  "/swaps",
  "/unsubscribe",
  "/smartboards",
  "/smartboards/:id",
  "/flow",
  "/creators",
  "/creators/:id",
  "/marketplace",
  "/marketplace/:id",
  "/seller",
  "/inquiries",
  "/profiles",
  "/profiles/:id",
  "/drop-rooms",
  "/drop-rooms/:id",
  // Legacy alias wildcards are appended dynamically from NAV_ALIASES below.
  "/messages",
  "/network",
  "/settings",
  "/admin",
  "/portfolio",
  "/fan/rewards",
  "/boards/:id",
  "/tickets/:id",
  // Auto-register every legacy alias as `<from>/*` so the dev-only nav
  // sanity check sees them and the array stays the source of truth.
  ...NAV_ALIASES.map(({ from }) => `${from}/*`),
];

/** Routes that strictly require authentication */
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
};

const PublicRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/home" replace />;
  return <>{children}</>;
};

const AuthGateWrapper = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  return (
    <AuthGateProvider isAuthenticated={!!user}>
      {children}
    </AuthGateProvider>
  );
};

/**
 * Private-build gate — DISABLED. The app now opens straight to Home for
 * everyone; the AccessGate page stays mounted at /gate for easy revert.
 */
const PrivateBuildGate = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

/**
 * Root entry — `/`
 * Everyone (authed + guests) lands on Home. Landing page retired.
 */
const RootEntry = () => {
  return <Navigate to="/home" replace />;
};


const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
    <SolanaWalletProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <AuthGateWrapper>
            <PrivateBuildGate>
            <Routes>
              {/* Private-build access gate — code entry + waitlist. */}
              <Route path="/gate" element={<AccessGatePage />} />

              {/* Auth page — redirect to dashboard if already logged in */}
              <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
              <Route path="/onboarding" element={<Navigate to="/welcome" replace />} />
              <Route path="/onboarding/fan" element={<ProtectedRoute><FanOnboardingPage /></ProtectedRoute>} />
              <Route path="/onboarding/musician" element={<ProtectedRoute><MusicianOnboardingPage /></ProtectedRoute>} />
              <Route path="/welcome" element={<ProtectedRoute><RoleSelectPage /></ProtectedRoute>} />

              {/* Legacy landing — kept mounted but no longer the front door. */}
              <Route path="/landing" element={<Navigate to="/" replace />} />

              {/* Public infrastructure thesis page (S33R-aligned framing) */}
              <Route path="/infrastructure" element={<InfrastructurePage />} />

              {/* Email unsubscribe — fully public, accessible from email links */}
              <Route path="/unsubscribe" element={<UnsubscribePage />} />

              {/* Stripe Embedded Checkout return URL — public so Stripe can redirect here */}
              <Route path="/checkout/return" element={<CheckoutReturn />} />

              {/* Explore pages — fully public */}
              <Route path="/explore/studios" element={<ExploreStudiosPage />} />
              <Route path="/explore/studios/:id" element={<ExploreStudiosPage />} />
              <Route path="/explore/creators" element={<ExploreCreatorsPage />} />
              <Route path="/explore/creators/:id" element={<ExploreCreatorsPage />} />

              {/* Public share-card page — surfaces creator's Backed by Rhozeland card */}
              <Route path="/card/:creatorId" element={<CardPage />} />


              {/* Public root — guests see HomePage, authed users redirect to /dashboard */}
              <Route path="/" element={<RootEntry />} />

              {/* Main app — browsable by everyone, auth-gated actions inside */}
              <Route element={<AppLayout />}>
                {/* v11: /dashboard removed — Home is the authed feed. */}
                <Route path="/dashboard" element={<Navigate to="/home" replace />} />
                <Route path="/home" element={<HomeFeedPage />} />
                {/* Three-Room front doors (Scene · Market · Vault) — additive,
                    organize existing routes without removing any. */}
                <Route path="/scene" element={<SceneRoomPage />} />
                <Route path="/market" element={<Navigate to="/discover" replace />} />
                <Route path="/connect/match" element={<Navigate to="/discover" replace />} />
                <Route path="/vault" element={<ProtectedRoute><VaultRoomPage /></ProtectedRoute>} />
                <Route path="/discover" element={<Navigate to="/home" replace />} />
                <Route path="/charts" element={<Navigate to="/home" replace />} />
                <Route path="/treasury" element={<TreasuryPage />} />

                {/* v8: Hub/Stream retired — Discover is the unified front
                    door. Mosaic + composer + flow toggle all live there.
                    Legacy roots redirect; sub-routes stay live. */}
                <Route path="/stream" element={<Navigate to="/discover" replace />} />
                <Route path="/hub" element={<Navigate to="/discover" replace />} />
                <Route path="/spaces" element={<Navigate to="/discover" replace />} />
                <Route path="/events" element={<Navigate to="/discover" replace />} />
                <Route path="/events/new" element={<Navigate to="/spaces/events/new" replace />} />
                <Route path="/events/:id" element={<LegacyEventRedirect />} />
                <Route path="/events/:id/manage" element={<LegacyEventRedirect manage />} />
                <Route path="/spaces/events/new" element={<ProtectedRoute><EventCreatePage /></ProtectedRoute>} />
                <Route path="/spaces/events/:id" element={<EventDetailPage />} />
                <Route path="/spaces/events/:id/manage" element={<ProtectedRoute><EventManagePage /></ProtectedRoute>} />
                <Route path="/tickets/return" element={<TicketCheckoutReturnPage />} />
                <Route path="/tickets/:id" element={<ProtectedRoute><TicketDetailPage /></ProtectedRoute>} />
                <Route path="/people" element={<Navigate to="/discover" replace />} />
                <Route path="/profile" element={<ProfileRedirect />} />
                <Route path="/studios" element={<Navigate to="/discover?kind=space" replace />} />
                <Route path="/studios/:id" element={<StudioDetailPage />} />
                <Route path="/studios/apply" element={<StudioApplicationPage />} />
                <Route path="/studios/:id/manage" element={<StudioManagePage />} />
                <Route path="/services" element={<ServicesPage />} />
                {/* v7: Projects collapses into Inbox (next pass adds
                    inline-expansion). Bare /projects redirects; the
                    detail page stays live so existing thread links and
                    deep-links from Tools tabs still resolve. */}
                <Route path="/projects" element={<CommunityBoard initialView="list" heading="Projects" lede="Rhozeland original projects and community work. Commercial client shoots stay on rhozeland.com." />} />
                <Route path="/my-projects" element={<StudioPage />} />
                <Route path="/studio" element={<StudioPage />} />
                <Route path="/projects-legacy" element={<ProjectsPage />} />
                <Route path="/projects/:id" element={<ProjectDetailPage />} />
                {/* Rhozeland distribution. rhozeland.com sends a project_id to these two URLs. */}
                <Route path="/pitch" element={<CommunityBoard initialView="grid" heading="Pitch" lede="Pitch a Rhozeland initiative. Open one to back it, or start in the launch helper." />} />
                <Route path="/pitch/:projectId" element={<PitchCardPage />} />
                <Route path="/collab/:projectId" element={<ProtectedRoute><CollabDeskPage /></ProtectedRoute>} />
                <Route path="/backer" element={<BackerDeskPage />} />
                <Route path="/backer/:projectId" element={<BackerDeskPage />} />
                <Route path="/projects/:id/canvas" element={<ProjectCanvasPage />} />
                {/* v11 Tier 3: public "build in public" release page. Owner
                    flips is_public on the project to surface this URL. */}
                <Route path="/release/:slug" element={<ReleasePage />} />
                {/* v11 Pillar 4: A&R splitter wallet setup guide (Roster tier). */}
                <Route path="/ar-splitter" element={<ArSplitterGuidePage />} />
                <Route path="/squads-splitter" element={<Navigate to="/ar-splitter" replace />} />
                {/* Works is now the personal vault under Settings → Provenance.
                    /works keeps working as a deep link via redirect. */}
                <Route path="/works" element={<Navigate to="/settings#provenance" replace />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/launch-helper" element={<LaunchHelperPage />} />
                <Route path="/campaigns/:id" element={<CampaignProofPage />} />
                <Route path="/bookings" element={<CalendarPage />} />
                <Route path="/credits" element={<CreditShopPage />} />
                <Route path="/purchases" element={<Navigate to="/credits?tab=activity" replace />} />
                {/* v8: rewards explainer folded back into Creator Pass
                    as a tab so back-nav lands you on Creator Pass instead
                    of Discover. /rewards stays as a deep-link redirect. */}
                <Route path="/rewards" element={<Navigate to="/credits?tab=how" replace />} />
                <Route path="/swaps" element={<SwapHistoryPage />} />
                {/* Flow Mode — first-class public browser for fingerprinted
                    creative IP. Smartboards / Drop Rooms index routes still
                    redirect into Projects; their detail routes stay live so
                    the Tools panel can deep-link individual items. */}
                <Route path="/flow" element={<FlowAuthGuard><FlowModePage /></FlowAuthGuard>} />
                {/* v10.2 — Rhozeland is no longer a launchpad. Tokens surface
                    as read-only discovery overlays on profiles + a Trending
                    Tokens lane on Discover. Legacy deep links land on Discover. */}
                <Route path="/launchpad" element={<Navigate to="/discover" replace />} />
                <Route path="/launchpad/:id" element={<Navigate to="/discover" replace />} />
                <Route path="/coin/:slug" element={<Navigate to="/discover" replace />} />
                
                <Route path="/smartboards" element={<CommunityBoard initialView="board" heading="SmartBoards" lede="Boards for Rhozeland initiatives. Empty demo boards are gone." />} />
                <Route path="/smartboards/:id" element={<SmartboardDetailPage />} />
                <Route path="/drop-rooms" element={<Navigate to="/projects" replace />} />
                <Route path="/drop-rooms/:id" element={<DropRoomDetailPage />} />
                {/* /creators index removed — redirect to Discover. Detail still resolves listings. */}
                <Route path="/creators" element={<Navigate to="/discover" replace />} />
                <Route path="/creators/:id" element={<ListingDetailPage />} />
                {/* Marketplace — unified mosaic with a Flow shortcut */}
                <Route path="/marketplace" element={<MarketplacePage />} />
                <Route path="/marketplace/:id" element={<ListingDetailPage />} />
                <Route path="/listings/:id" element={<ListingDetailPage />} />
                <Route path="/seller" element={<Navigate to="/settings" replace />} />
                <Route path="/inquiries" element={<Navigate to="/messages" replace />} />
                <Route path="/profiles" element={<Navigate to="/discover" replace />} />
                <Route path="/profiles/:id" element={<ProfileDetailPage />} />
                {/* Centralized legacy aliases — generated from NAV_ALIASES.
                    Add a new redirect by adding a `matchPaths` entry to a
                    NavItem in src/config/navigation.ts (no route edit needed
                    here unless you want a brand-new prefix). */}
                {NAV_ALIASES.map(({ from }) => (
                  <Route
                    key={from}
                    path={`${from}/*`}
                    element={<LegacyAliasRedirect />}
                  />
                ))}
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/my-work" element={<MyWorkPage />} />
                <Route path="/network" element={<Navigate to="/messages" replace />} />
                <Route path="/subscriptions" element={<SubscriptionsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                {/* v10.4: Portfolio restored as its own page (Passport + Verified IP + Earnings + Tokens). */}
                <Route path="/portfolio" element={<PortfolioPage />} />
                <Route path="/fan/rewards" element={<Navigate to="/credits" replace />} />
                <Route path="/settings/verification" element={<VerificationPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/curator" element={<CuratorPage />} />
                {/* v11 — Concierge rebranded to A&R / Label Services. Old URL redirects. */}
                <Route path="/concierge" element={<Navigate to="/label-services" replace />} />
                <Route path="/label-services" element={<ConciergePage />} />
                {/* v11 Pillar 3 — "why launch a coin?" education hub. */}
                <Route path="/why-coin" element={<WhyLaunchCoinPage />} />
                <Route path="/launch-coin" element={<Navigate to="/why-coin" replace />} />
              </Route>
              <Route path="/boards/:id" element={<SmartboardPresentationPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </PrivateBuildGate>
          </AuthGateWrapper>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
    </SolanaWalletProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
