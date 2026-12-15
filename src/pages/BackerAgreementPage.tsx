/** The fan promise, in plain words. The live version can be edited on the project page. */
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { AGREEMENT_V2, AGREEMENT_VERSION } from "@/lib/pitch-status";

const BackerAgreementPage = () => (
  <LegalPage title="Backer agreement">
    <LegalSection title={`Version ${AGREEMENT_VERSION}`}>
      <p className="whitespace-pre-wrap">{AGREEMENT_V2}</p>
      <p>You pay in Canadian dollars. If the goal is missed, you are fully refunded. You receive the reward described on the pitch. This is not equity and it is not a promise of investment returns.</p>
    </LegalSection>
    <p className="text-xs text-muted-foreground">Standard terms pending a lawyer's review. A project can publish a newer version from its private page.</p>
  </LegalPage>
);

export default BackerAgreementPage;
