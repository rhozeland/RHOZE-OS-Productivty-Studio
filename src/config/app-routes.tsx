import { lazy, Suspense, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { LegacyAliasRedirect } from "@/components/LegacyAliasRedirect";
import LegacyEventRedirect from "@/components/LegacyEventRedirect";
import ProtectedRoute from "@/components/ProtectedRoute";
import { NAV_ALIASES } from "@/config/navigation";
import HomeFeedPage from "@/pages/HomeFeedPage";
import PersonalFeedPage from "@/pages/PersonalFeedPage";
import SceneRoomPage from "@/pages/SceneRoomPage";
import VaultRoomPage from "@/pages/VaultRoomPage";
import TreasuryPage from "@/pages/TreasuryPage";
import EventCreatePage from "@/pages/EventCreatePage";
import EventDetailPage from "@/pages/EventDetailPage";
import EventManagePage from "@/pages/EventManagePage";
import TicketCheckoutReturnPage from "@/pages/TicketCheckoutReturnPage";
import TicketDetailPage from "@/pages/TicketDetailPage";
import { ProfileRedirect } from "@/components/ProfileRedirect";
import StudioDetailPage from "@/pages/StudioDetailPage";
import ExploreStudiosPage from "@/pages/ExploreStudiosPage";
import StudioApplicationPage from "@/pages/StudioApplicationPage";
import StudioManagePage from "@/pages/StudioManagePage";
import ServicesPage from "@/pages/ServicesPage";
import StudioPage from "@/pages/StudioPage";
import BackerDeskPage from "@/pages/BackerDeskPage";
import DirectoryPage from "@/pages/DirectoryPage";
import ProjectShowcasePage from "@/pages/ProjectShowcasePage";
import PitchCardPage from "@/pages/PitchCardPage";
import ProjectStudioPage from "@/pages/ProjectStudioPage";
import PitchGuidePage from "@/pages/PitchGuidePage";
import PitchPage from "@/pages/PitchPage";
import HandoffPage from "@/pages/HandoffPage";
import MyPledgesPage from "@/pages/MyPledgesPage";
import PledgeReceiptPage from "@/pages/PledgeReceiptPage";
import TermsPage from "@/pages/TermsPage";
import BackerAgreementPage from "@/pages/BackerAgreementPage";
import SponsorAgreementPage from "@/pages/SponsorAgreementPage";
import PrivacyPage from "@/pages/PrivacyPage";
import RefundsPage from "@/pages/RefundsPage";
import FlowLegacyRedirect from "@/pages/FlowLegacyRedirect";
import WorkRedirect from "@/pages/WorkRedirect";
import SmartboardDetailPage from "@/pages/SmartboardDetailPage";
import LaunchHelperPage from "@/pages/LaunchHelperPage";
import CollabDeskPage from "@/pages/CollabDeskPage";
import CollabMarketPage from "@/pages/CollabMarketPage";
import ProjectCanvasPage from "@/pages/ProjectCanvasPage";
import ReleasePage from "@/pages/ReleasePage";
import ArSplitterGuidePage from "@/pages/ArSplitterGuidePage";
import CalendarPage from "@/pages/CalendarPage";
import CreditShopPage from "@/pages/CreditShopPage";
import SwapHistoryPage from "@/pages/SwapHistoryPage";
import DropRoomDetailPage from "@/pages/DropRoomDetailPage";
import ListingDetailPage from "@/pages/ListingDetailPage";
import MarketplacePage from "@/pages/MarketplacePage";
import ProfileDetailPage from "@/pages/ProfileDetailPage";
import MessagesPage from "@/pages/MessagesPage";
import MyWorkPage from "@/pages/MyWorkPage";
import SettingsPage from "@/pages/SettingsPage";
import AccountPage from "@/pages/AccountPage";
import PortfolioPage from "@/pages/PortfolioPage";
import AdminPage from "@/pages/AdminPage";
import CuratorPage from "@/pages/CuratorPage";
import ConciergePage from "@/pages/ConciergePage";
import WhyLaunchCoinPage from "@/pages/WhyLaunchCoinPage";
import CommunityRedirect from "@/pages/CommunityRedirect";
import SubscriptionsPage from "@/pages/SubscriptionsPage";
import VerificationPage from "@/pages/VerificationPage";
import WorkspaceProjectsPage from "@/pages/WorkspaceProjectsPage";
import WorkspaceProjectEditorPage from "@/pages/WorkspaceProjectEditorPage";

export interface AppRoute {
  path: string;
  element: ReactNode;
}

// Route configuration intentionally exports JSX data for App.tsx to render.
// eslint-disable-next-line react-refresh/only-export-components
export const APP_ROUTES: AppRoute[] = [
  { path: "/dashboard", element: <Navigate to="/home" replace /> },
  { path: "/home", element: <HomeFeedPage /> },
  { path: "/scene", element: <SceneRoomPage /> },
  { path: "/market", element: <Navigate to="/discover" replace /> },
  { path: "/connect/match", element: <Navigate to="/discover" replace /> },
  { path: "/vault", element: <ProtectedRoute><VaultRoomPage /></ProtectedRoute> },
  { path: "/discover", element: <Navigate to="/home" replace /> },
  { path: "/charts", element: <Navigate to="/home" replace /> },
  { path: "/treasury", element: <TreasuryPage /> },
  { path: "/stream", element: <Navigate to="/discover" replace /> },
  { path: "/hub", element: <Navigate to="/discover" replace /> },
  { path: "/spaces", element: <Navigate to="/discover" replace /> },
  { path: "/events", element: <Navigate to="/discover" replace /> },
  { path: "/events/new", element: <Navigate to="/spaces/events/new" replace /> },
  { path: "/events/:id", element: <LegacyEventRedirect /> },
  { path: "/events/:id/manage", element: <LegacyEventRedirect manage /> },
  { path: "/spaces/events/new", element: <ProtectedRoute><EventCreatePage /></ProtectedRoute> },
  { path: "/spaces/events/:id", element: <EventDetailPage /> },
  { path: "/spaces/events/:id/manage", element: <ProtectedRoute><EventManagePage /></ProtectedRoute> },
  { path: "/tickets/return", element: <TicketCheckoutReturnPage /> },
  { path: "/tickets/:id", element: <ProtectedRoute><TicketDetailPage /></ProtectedRoute> },
  { path: "/people", element: <Navigate to="/discover" replace /> },
  { path: "/profile", element: <ProfileRedirect /> },
  { path: "/studios", element: <Navigate to="/discover?kind=space" replace /> },
  { path: "/studios/:id", element: <StudioDetailPage /> },
  { path: "/studios/apply", element: <StudioApplicationPage /> },
  { path: "/studios/:id/manage", element: <StudioManagePage /> },
  { path: "/services", element: <ServicesPage /> },
  { path: "/projects", element: <Navigate to="/pitch?view=grid" replace /> },
  { path: "/workspace/:id/edit", element: <WorkspaceProjectEditorPage /> },
  { path: "/workspace", element: <Navigate to="/pitch?view=grid" replace /> },
  { path: "/my-projects", element: <StudioPage /> },
  { path: "/studio", element: <StudioPage /> },
  // Old project create page now starts a pitch.
  { path: "/projects-legacy", element: <Navigate to="/pitch/new" replace /> },
  { path: "/projects/new", element: <Navigate to="/pitch/new" replace /> },
  { path: "/projects/:id", element: <WorkspaceProjectEditorPage /> },
  // Rhozeland distribution. rhozeland.com sends a project_id to these two URLs.
  { path: "/pitch/new", element: <PitchGuidePage /> },
  { path: "/pitch/pledges", element: <MyPledgesPage /> },
  { path: "/pitch/pledges/:pledgeId", element: <PledgeReceiptPage /> },
  { path: "/terms", element: <TermsPage /> },
  { path: "/agreements/backer", element: <BackerAgreementPage /> },
  { path: "/agreements/sponsor", element: <SponsorAgreementPage /> },
  { path: "/privacy", element: <PrivacyPage /> },
  { path: "/refunds", element: <RefundsPage /> },
  // Pitch opens in Flow Mode. The grid is a view on the same page.
  { path: "/handoff", element: <HandoffPage /> },
  { path: "/pitch", element: <PitchPage /> },
  { path: "/pitch/:projectId/studio", element: <ProjectStudioPage /> },
  // Dev server only. A production build drops this branch, so the fixture route is not registered.
  ...(import.meta.env.DEV ? [importedDraftFixtureRoute()] : []),
  { path: "/pitch/:projectId", element: <PitchCardPage /> },
  { path: "/collab", element: <CollabMarketPage /> },
  { path: "/collab/:projectId", element: <ProtectedRoute><CollabDeskPage /></ProtectedRoute> },
  { path: "/launch-helper", element: <LaunchHelperPage /> },
  { path: "/launch-helper/:projectId", element: <LaunchHelperPage /> },
  { path: "/project/:slug", element: <ProjectShowcasePage /> },
  { path: "/directory", element: <Navigate to="/pitch?view=grid" replace /> },
  { path: "/backer", element: <Navigate to="/pitch?view=grid" replace /> },
  { path: "/backer/:projectId", element: <BackerDeskPage /> },
  { path: "/projects/:id/canvas", element: <ProjectCanvasPage /> },
  { path: "/release/:slug", element: <ReleasePage /> },
  { path: "/ar-splitter", element: <ArSplitterGuidePage /> },
  { path: "/squads-splitter", element: <Navigate to="/ar-splitter" replace /> },
  { path: "/works", element: <Navigate to="/settings#provenance" replace /> },
  { path: "/works/:id", element: <WorkRedirect /> },
  { path: "/calendar", element: <CalendarPage /> },
  { path: "/bookings", element: <CalendarPage /> },
  { path: "/credits", element: <Navigate to="/account/rewards" replace /> },
  { path: "/purchases", element: <Navigate to="/account/rewards" replace /> },
  { path: "/rewards", element: <Navigate to="/account/rewards" replace /> },
  { path: "/swaps", element: <SwapHistoryPage /> },
  // Personalized updates and works. Old /flow links still resolve through FlowLegacyRedirect.
  { path: "/feed", element: <Navigate to="/home" replace /> },
  { path: "/flow", element: <FlowLegacyRedirect /> },
  { path: "/flow/*", element: <FlowLegacyRedirect /> },
  { path: "/launchpad", element: <Navigate to="/discover" replace /> },
  { path: "/launchpad/:id", element: <Navigate to="/discover" replace /> },
  { path: "/coin/:slug", element: <Navigate to="/discover" replace /> },
  // Boards stay inside a project workspace. The index is not in main nav.
  { path: "/smartboards", element: <Navigate to="/home" replace /> },
  { path: "/smartboards/:id", element: <ProtectedRoute><SmartboardDetailPage /></ProtectedRoute> },
  { path: "/drop-rooms", element: <Navigate to="/projects" replace /> },
  { path: "/drop-rooms/:id", element: <DropRoomDetailPage /> },
  { path: "/creators", element: <Navigate to="/discover" replace /> },
  { path: "/creators/:id", element: <ListingDetailPage /> },
  { path: "/marketplace", element: <Navigate to="/pitch?view=grid" replace /> },
  { path: "/marketplace/:id", element: <ListingDetailPage /> },
  { path: "/listings/:id", element: <ListingDetailPage /> },
  { path: "/seller", element: <Navigate to="/settings" replace /> },
  { path: "/inquiries", element: <Navigate to="/messages" replace /> },
  { path: "/profiles", element: <Navigate to="/discover" replace /> },
  { path: "/profiles/:id", element: <ProfileDetailPage /> },
  ...NAV_ALIASES.map(({ from }) => ({
    path: `${from}/*`,
    element: <LegacyAliasRedirect />,
  })),
  { path: "/messages", element: <MessagesPage /> },
  { path: "/my-work", element: <MyWorkPage /> },
  { path: "/network", element: <Navigate to="/messages" replace /> },
  { path: "/subscriptions", element: <SubscriptionsPage /> },
  { path: "/settings", element: <AccountPage /> },
  { path: "/settings/manage", element: <SettingsPage /> },
  { path: "/account/rewards", element: <AccountPage /> },
  { path: "/portfolio", element: <PortfolioPage /> },
  { path: "/fan/rewards", element: <Navigate to="/account/rewards" replace /> },
  { path: "/settings/verification", element: <VerificationPage /> },
  { path: "/admin", element: <AdminPage /> },
  { path: "/curator", element: <CuratorPage /> },
  { path: "/concierge", element: <Navigate to="/label-services" replace /> },
  { path: "/label-services", element: <ConciergePage /> },
  { path: "/why-coin", element: <WhyLaunchCoinPage /> },
  { path: "/community", element: <CommunityRedirect /> },
  { path: "/community/transparency", element: <CommunityRedirect /> },
  { path: "/launch-coin", element: <Navigate to="/why-coin" replace /> },
];

export const APP_ROUTE_PATHS = APP_ROUTES.map(({ path }) => path);

/** Local stand-in for the private imported draft. Loaded only while the dev server is running. */
function importedDraftFixtureRoute(): AppRoute {
  const ImportedDraftFixturePage = lazy(() => import("@/pages/ImportedDraftFixturePage"));
  return {
    path: "/pitch/imported-draft-fixture",
    element: <Suspense fallback={null}><ImportedDraftFixturePage /></Suspense>,
  };
}
