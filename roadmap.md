# Personalized Feed
- [x] Replace global Feed with a chronological timeline of followed and supported creators’ works and shared project updates, including backer updates only for paid supported pitches.
- [x] Match transparent reference cards with subtle outlines and dimensional shadows; keep phone controls comfortable.
- [x] Ten Feed tests passed; checked guest sign-in, the real account's empty network, and simulated followed/support activity, filters, older posts, and error retry at phone/desktop sizes. No account data changed.

# Mobile layout polish
- [x] Compact plus-button pitch actions, comfortable mobile controls, visible directory filters, and pitch actions clear of the bottom navigation and waitlist shortcut.
- [x] Verified 320px, 393px, tablet and desktop: Flow/Grid, backing sheet, plus navigation, filters, popup bounds and signed-in header. 43 existing tests pass; project ownership and payment logic unchanged.

# First-visit waitlist welcome
- [x] Popup included across all pages for guests and signed-in visitors; verified first entry, 15-second reminder, reload, and manual reopening on home and fan onboarding. All 23 waitlist tests pass.
- [x] Add a one-time, dismissible guest popup with simple RhozeOS feature explanations.
- [x] Reuse the existing waitlist signup and preserve a success/error state inline.
- [x] Verify first-entry popup, dismissal, reload, and manual reopening on desktop and mobile; all 11 waitlist tests and the preview build pass.
- [x] Browsing reminder after 15 seconds (owner's choice): a smaller brand card, once per browser, never while the welcome is open and never after joining; 21 waitlist tests pass and the preview build is clean.

# Demo desk polish
- [x] Finish loading, inline retries, empty/not-found states, quiet token details, and readable payouts on the three project pages.
- [x] Apply the scoped RhozeOS visual language, stable project palette, pill navigation, and footer bridge.
- [x] Verify preview compilation and all 35 existing navigation tests; do not publish.
- [x] Startup error fixed: the preview loads again and /pitch/not-a-project shows the not-found card with no page errors.
- [x] Pitch Room at /pitch: two-sided toggle, Open to filters, 3-step strip, pitch-to-brand message, loading, retry and empty states.
- [ ] Signed-in "Pitch to this brand" send and the page against live data are unchecked: no test account was allowed and the backend did not answer from the build sandbox.
- [x] Final polish: Rhozeland logo in the desk pill, Pitch Room in the side menu and search, screenshot review fixes at 1440px and 390px.
- [x] /backer is open to guests and was checked signed-out.
- [x] Brand Guide 2025 overhaul: one typeface, exact palette, aqua canvas, glass cards, light default with a manual toggle.
- [x] Guest browsing on /backer, /flow, /smartboards with inline sign-in on write actions; guest price estimates.
- [x] Pitch Room cover cards, two cover images, SmartBoards index page, trimmed menu.
- [ ] Licensed Neue Haas files still to be dropped into public/fonts (waits on the owner); Inter shows until then.
- [ ] Signed-in paths (creating a SmartBoard, sending a pitch, settling a backing) unchecked: no test account allowed.
- [x] RhozeOS Launch Helper at /launch-helper and /launch-helper/:projectId, with the optional coin card on the Backer and Collab desks.
- [x] $RHOZE Loyalty Wallet card on /portfolio (Privy-ready, with the owner's public app id as the default).
- [ ] Signed-in checks of the Launch Helper link step and the wallet card: waits on an approved test sign-in.
- [x] Configure the supplied public Privy app id and current-origin Launch Helper links.
- [x] Follow-up compilation clean; 499 tests passed (105 skipped). Signed-out /portfolio card renders with no popup or page errors; two existing missing licensed-font requests still produce console 404s.
- [x] Final polish: dotted canvas with drifting glow, black tool pill, liquid-glass selection with handles and inspector, 1:1 dragging, six spring interactions; 505 tests pass.
- [ ] Signed-in canvas paths (dragging, resizing, inspector saves on the release canvas and project board, Projects grid/list) unchecked: no test account allowed.

# Four account types in onboarding
- [x] Account type picker offers Creator, Supporter / Fan, Brand / Organization and Investor in the existing card design.
- [x] Supporter steps: Interests → Supporter profile (bio, privacy) → Discover; wallet step removed from registration.
- [x] Brand steps: Organization setup → Verification → Public profile preview → Dashboard intro.
- [x] Investor steps: Profile → Verification → Preferences → Dashboard intro; commitments locked until verification is approved.
- [x] Answers save per step and resume; verification can only be sent for review by the account holder, never self-approved.
- [x] Checked on desktop and mobile with the owner's preview sign-in, without saving: picker, validation on Brand and Investor step 1, Supporter interests and profile.
- [ ] Saving a full Brand or Investor run, document upload and submit-for-review are unchecked in the browser: a throwaway test account was declined.
- [ ] No admin screen to approve or reject Brand / Investor verification yet (waits on the owner's go-ahead).
- [ ] Brand and Investor "dashboards" point at existing pages (Pitch Room, Backer directory, pledges, portfolio, messages); dedicated dashboards are not built.

# Workspace project page with edit access
- [x] Workspace lists only the signed-in owner's projects, with no sample or shared-project fallback. Verified all six owned cards and reload in the preview, simulated empty/error responses and retry, and all 13 Workspace tests.
- [x] Project opened from Workspace shows tabs, status steps, Next card and Roadmap phase cards in the app style.
- [x] Owner edits details, status and phases; checked in the preview with a temporary project (removed afterwards).
- [x] Owner can switch editing on or off per collaborator or brand (Team tab); the database enforces it.
- [ ] Unchecked in the browser: a collaborator or brand actually editing after being switched on, and the switch itself with a real team member (needs a second account).
- [ ] "New Project" in Workspace still cannot save: creating a project needs cover art, which this page does not collect yet.

# Workspace SmartBoard
- [x] Add a SmartBoard section linked to each saved project or pitch, private and editable by its creator.
- [x] Support pictures, videos, notes and inspiration links in a masonry gallery and draggable/resizable canvas.
- [x] Checked real project-board creation, uploads, video playback, title edits, dragged/resized persistence, zoom, non-owner rejection and 320px/393px layouts. Temporary check boards and files removed. Existing SmartBoards retained.
