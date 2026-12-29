/** The fan promise, in plain words. New pledges accept version v3. */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { AGREEMENT_V3, AGREEMENT_VERSION } from "@/lib/pitch-status";

const BackerAgreementPage = () => (
  <LegalPage title="Backer agreement">
    <LegalSection title={`Version ${AGREEMENT_VERSION}`}>
      <p className="whitespace-pre-wrap">{AGREEMENT_V3}</p>
    </LegalSection>
  </LegalPage>
);

export default BackerAgreementPage;
