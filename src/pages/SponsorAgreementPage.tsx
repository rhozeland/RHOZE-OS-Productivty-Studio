/** The brand promise. A request does not charge a card. */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";

const SponsorAgreementPage = () => (
  <LegalPage title="Brand sponsorship agreement">
    <LegalSection title="What a brand agrees to">
      <p>A sponsorship request does not charge a card. When it is accepted, Square emails an invoice for the package amount. Deliverables are the ones written on the package. A brand package is not equity and it is not a security.</p>
    </LegalSection>
    <p className="text-xs text-muted-foreground">Standard terms pending a lawyer's review.</p>
  </LegalPage>
);

export default SponsorAgreementPage;
