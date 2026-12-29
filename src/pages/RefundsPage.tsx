/**
 * How a missed goal returns a card payment or a USDC payment.
 */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { PRODUCT_NAME } from "@/lib/product-name";

const RefundsPage = () => (
  <LegalPage title="Refunds">
    <LegalSection title="Who holds the payment">
      <p>Rhozeland Manifesto Design Inc. is the seller. Card payments go to Rhozeland through Square. USDC payments go to the Rhozeland treasury wallet on Solana.</p>
      <p>If the goal is met, Rhozeland pays the artist under its own agreement with that artist.</p>
    </LegalSection>
    <LegalSection title="If the goal is missed">
      <p>Your card is charged, or your USDC is sent, when you back a project.</p>
      <p>If the project does not reach its goal by the deadline, you get a full refund.</p>
      <p>A card refund goes back to the same card through Square.</p>
      <p>A USDC refund is owed to the wallet that paid. Rhozeland records that refund as owed, then an admin sends the USDC and stores the Solana transaction signature. The wallet that receives the refund pays any network fee on that return transfer only if the wallet itself sends a transaction. The refund transfer is sent by Rhozeland.</p>
    </LegalSection>
    <LegalSection title="Brand invoices">
      <p>Brand sponsorships are invoiced in full up front, in Canadian dollars. The invoice is emailed when the creator accepts the request. Nothing is invoiced before that.</p>
    </LegalSection>
    <LegalSection title="Need a hand">
      <p>Email support@rhozeland.com and include the project name. Rhozeland Manifesto Design Inc., Toronto, Ontario, operates {PRODUCT_NAME}.</p>
    </LegalSection>
  </LegalPage>
);

export default RefundsPage;
