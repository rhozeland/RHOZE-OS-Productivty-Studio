/**
 * How a missed goal gets the card money back.
 */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";

const RefundsPage = () => (
  <LegalPage title="Refunds">
    <LegalSection title="If the goal is missed">
      <p>Your card is charged when you back a project.</p>
      <p>
        If the project does not reach its goal by the deadline, you get a full refund to your card. If the goal isn't met, you're fully refunded.
      </p>
      <p>The refund goes back to the same card. RhozeOS does not keep the money and does not send it to the creator.</p>
    </LegalSection>
    <LegalSection title="If the goal is met">
      <p>Funds are released to the creator milestone by milestone. Rewards are as described on the pitch.</p>
      <p>This is not equity and it is not a security.</p>
    </LegalSection>
    <LegalSection title="Brand invoices">
      <p>
        Brand sponsorships are invoiced in full upfront. The invoice is emailed when the creator accepts the request. Nothing is invoiced before that.
      </p>
    </LegalSection>
    <LegalSection title="Investor interest">
      <p>Registering interest does not take money, so there is nothing to refund.</p>
    </LegalSection>
    <LegalSection title="Need a hand">
      <p>Email support@rhozeland.com and include the project name. Rhozeland Manifesto Design Inc., Toronto, Ontario, operates RhozeOS.</p>
    </LegalSection>
  </LegalPage>
);

export default RefundsPage;
