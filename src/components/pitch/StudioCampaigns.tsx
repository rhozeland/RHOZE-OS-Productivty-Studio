import { Link } from "react-router-dom";
import CoverCard from "@/components/CoverCard";
import { FollowPill } from "@/components/motion/Tactile";
import { RHOZELAND_CAMPAIGNS } from "@/lib/public-showcase";

const proofFor = (href: string | null) => (href ? { href, label: "On-chain · Solscan ↗" } : null);

const StudioCampaigns = () => (
  <section className="mt-8" aria-label="Creative house projects">
    <h2 className="font-display text-2xl">From the creative house</h2>
    <p className="mt-2 max-w-2xl text-sm font-light leading-relaxed text-muted-foreground">
      Projects made with Rhozeland, open here as pitches. Photography carries the card. On-chain proof is a link, not the headline. The creative house itself is not on this board.
    </p>
    <ul className="rz-room-grid mt-5">
      {RHOZELAND_CAMPAIGNS.map((campaign, index) => (
        <li key={campaign.id} id={campaign.id}>
          <CoverCard
            id={campaign.id}
            to={campaign.href}
            cover={campaign.image}
            label={`Open ${campaign.title}`}
            index={index}
            proof={proofFor(campaign.solscan)}
          >
            <h2 className="text-2xl leading-tight">{campaign.title}</h2>
            <p className="rz-cover-sub mt-2 text-sm">{campaign.summary}</p>
            <PitchReady show={!campaign.solscan} />
            <div className="mt-3">
              <FollowPill id={`showcase-${campaign.id}`} followsYou={campaign.id === "cozal"} />
            </div>
          </CoverCard>
        </li>
      ))}
    </ul>
  </section>
);

const PitchReady = ({ show }: { show: boolean }) => (
  show ? <span className="rz-cover-chip mt-3 inline-flex">Pitch ready</span> : null
);

export const PitchRoomIntro = () => (
  <>
    <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Part 2 of Rhozeland</p>
    <h1 className="mt-2 font-display text-4xl">Pitch Room</h1>
    <p className="mt-3 max-w-2xl text-base font-light leading-relaxed text-muted-foreground">
      RhozeOS is the live project OS for creators and brands in Toronto and the GTA. Pitch an idea, raise traditional backing, and attach optional Solana proof.
      This prototype is on DevNet, pre-audit. The creative house and portfolio stay at <a href="https://www.rhozeland.com" className="underline underline-offset-4">rhozeland.com</a>.
    </p>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <span className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-xs font-medium text-[#231F20]">Solana · DevNet Pre-Audit</span>
      <Link to="/pitch/new" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white">Start a Pitch</Link>
    </div>
  </>
);

export default StudioCampaigns;
