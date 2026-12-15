/**
 * Backer terms. The fan section is the same promise as agreement v2.
 */
import { Link } from "react-router-dom";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { AGREEMENT_V2, INVESTOR_INTEREST_COPY } from "@/lib/pitch-status";

const TermsPage = () => (
  <LegalPage title="Terms">
    <LegalSection title="Backing a project">
      <p className="whitespace-pre-wrap">{AGREEMENT_V2}</p>
      <p>If the goal isn't met, you're fully refunded.</p>
      <p><Link className="underline underline-offset-4" to="/agreements/backer">Read the backer agreement</Link></p>
    </LegalSection>
    <LegalSection title="Brand packages">
      <p>
        A sponsorship request does not charge a card. When the creator accepts, Square emails an invoice to the brand for the full package amount, due upfront.
      </p>
      <p>Deliverables are the ones written on the package. A brand package is not equity and it is not a security.</p>
      <p><Link className="underline underline-offset-4" to="/agreements/sponsor">Read the sponsorship agreement</Link></p>
    </LegalSection>
    <LegalSection title="Investor interest">
      <p>{INVESTOR_INTEREST_COPY}</p>
    </LegalSection>
    <LegalSection title="Who runs RhozeOS">
      <p>
        RhozeOS is operated by Rhozeland Manifesto Design Inc. in Toronto, Ontario. Rhozeland is a creative house. It is not a bank and it does not sell shares in a project through this page.
      </p>
    </LegalSection>
  </LegalPage>
);

export default TermsPage;
