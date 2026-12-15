/**
 * What RhozeOS keeps when someone backs a project.
 * Card numbers stay with Square.
 */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";

const PrivacyPage = () => (
  <LegalPage title="Privacy">
    <LegalSection title="What we keep">
      <p>When you make an account we keep the name and email you give us.</p>
      <p>
        When you back a project we keep the amount, the reward tier, the agreement you accepted, and the status of that pledge. Pending means checkout started. Paid means Square confirmed the charge. Refunded means the money went back to the card.
      </p>
      <p>
        When a brand asks to sponsor a project we keep the company name, the contact email, the package, and the note. If the creator accepts, we also keep the Square invoice id.
      </p>
      <p>Investor interest stores the name, email, amount range, and whether you said you are accredited. No card is taken on that form.</p>
    </LegalSection>
    <LegalSection title="Your card">
      <p>
        Square charges the card and emails brand invoices. RhozeOS does not store your card number. The public total on a pitch counts only pledges Square has marked paid.
      </p>
    </LegalSection>
    <LegalSection title="How we use it">
      <p>
        We use this information to open checkout, show a creator their backers, pay out milestone by milestone when a goal is met, and refund the card when a goal is missed. We do not sell personal information.
      </p>
    </LegalSection>
    <LegalSection title="Ask us">
      <p>
        Email support@rhozeland.com if you want a copy of what we hold about you, or if you want a correction. Rhozeland Manifesto Design Inc., Toronto, Ontario, operates RhozeOS.
      </p>
    </LegalSection>
  </LegalPage>
);

export default PrivacyPage;
