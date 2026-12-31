/** The brand promise. A request does not charge a card. */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { SPONSOR_AGREEMENT_V2 } from "@/lib/legal-copy";

const SponsorAgreementPage = () => (
  <LegalPage title="Brand sponsorship agreement">
    <LegalSection title="What a brand agrees to">
      <p className="whitespace-pre-wrap">{SPONSOR_AGREEMENT_V2}</p>
    </LegalSection>
  </LegalPage>
);

export default SponsorAgreementPage;
