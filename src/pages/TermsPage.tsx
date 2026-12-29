/**
 * Public terms. The fan section is the same promise as agreement v3.
 */
import { Link } from "react-router-dom";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { AGREEMENT_V3 } from "@/lib/pitch-status";
import { PRODUCT_NAME } from "@/lib/product-name";

const TermsPage = () => (
  <LegalPage title="Terms">
    <LegalSection title="Who sells">
      <p>
        {PRODUCT_NAME} is operated by Rhozeland Manifesto Design Inc. in Toronto, Ontario. On a pitch that can take money, Rhozeland is the seller. Contact support@rhozeland.com.
      </p>
    </LegalSection>
    <LegalSection title="Backing a project">
      <p className="whitespace-pre-wrap">{AGREEMENT_V3}</p>
      <p><Link className="underline underline-offset-4" to="/agreements/backer">Read the backer agreement</Link></p>
    </LegalSection>
    <LegalSection title="Brand packages">
      <p>
        A sponsorship request does not charge a card. When the creator accepts, Square emails an invoice from Rhozeland for the full package amount, due up front. The price is in Canadian dollars. Where HST applies, it is included.
      </p>
      <p>Deliverables are the ones written on the package. A brand package is not ownership, equity, a revenue share, or copyright.</p>
      <p><Link className="underline underline-offset-4" to="/agreements/sponsor">Read the sponsorship agreement</Link></p>
    </LegalSection>
    <LegalSection title="Other pitches">
      <p>A pitch that Rhozeland is not selling can still be browsed and followed. Backing opens when an admin turns sales on for that pitch.</p>
    </LegalSection>
    <LegalSection title="Law">
      <p>These terms are governed by the laws of Ontario and the federal laws of Canada that apply there.</p>
    </LegalSection>
  </LegalPage>
);

export default TermsPage;
