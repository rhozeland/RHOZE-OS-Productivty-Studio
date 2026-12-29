/**
 * Privacy notice for PIPEDA. Lists only services this app uses.
 * Privacy questions go to support@. No street address is invented here.
 */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { PRODUCT_NAME } from "@/lib/product-name";

const PrivacyPage = () => (
  <LegalPage title="Privacy">
    <LegalSection title="Who is accountable">
      <p>Rhozeland Manifesto Design Inc., Toronto, Ontario, is accountable for personal information in {PRODUCT_NAME}. Privacy questions go to support@rhozeland.com.</p>
    </LegalSection>
    <LegalSection title="What we keep">
      <p>When you make an account we keep the name and email you give us.</p>
      <p>When you back a project we keep the amount, the reward tier, the agreement you accepted, the payment status, and, for a USDC payment, the paying wallet and the Solana transaction signature.</p>
      <p>When a brand asks to sponsor a project we keep the company name, the contact email, the package, and the note. If the creator accepts, we also keep the Square invoice id.</p>
      <p>If you join a waitlist or the artist-coin interest list, we keep that email.</p>
    </LegalSection>
    <LegalSection title="Services we use">
      <p>Supabase stores accounts, pitches, and pledges, and runs the payment functions.</p>
      <p>Square charges cards and emails brand invoices. {PRODUCT_NAME} does not store your card number.</p>
      <p>CoinGecko supplies the live rate used to quote a USDC payment.</p>
      <p>Privy can create or connect a wallet used for a USDC payment.</p>
      <p>Resend sends a receipt email when that mail service is configured.</p>
      <p>Lovable handles Google sign-in.</p>
      <p>LiveKit carries Drop Room video when you join a room.</p>
      <p>Solana records a USDC transfer, and may record a Backer Pass memo, on a public chain.</p>
    </LegalSection>
    <LegalSection title="Where it is stored">
      <p>These services may store or process information outside Canada, including in the United States. Information stored outside Canada may be accessible to the courts and authorities of that country.</p>
    </LegalSection>
    <LegalSection title="What stays on Solana">
      <p>A Solana wallet address, a USDC transfer, and a pledge memo are public on the chain. They cannot be deleted from Solana. We can still delete or correct the matching record in {PRODUCT_NAME} where the law allows.</p>
    </LegalSection>
    <LegalSection title="How we use it">
      <p>We use this information to open checkout, confirm payment, show supporters, issue a receipt, refund a missed goal, and answer support requests. We do not sell personal information.</p>
    </LegalSection>
    <LegalSection title="How long we keep it">
      <p>We keep account and pledge records while the account is open, and after that for as long as we need them for tax, refunds, and legal claims. Waitlist emails stay until you ask us to remove them.</p>
    </LegalSection>
    <LegalSection title="Your choices">
      <p>Email support@rhozeland.com to ask for a copy of what we hold about you, to correct it, or to ask us to delete it. We may need to keep a payment record where the law requires it.</p>
      <p>You can withdraw consent for optional mail. A payment record still stays for the pledge you made.</p>
      <p>If you are not satisfied with our answer, you can complain to the Office of the Privacy Commissioner of Canada at priv.gc.ca.</p>
    </LegalSection>
  </LegalPage>
);

export default PrivacyPage;
