import { Link } from "react-router-dom";
import CoverCard from "@/components/CoverCard";
import { FollowPill } from "@/components/motion/Tactile";
import { RHOZELAND_CAMPAIGNS } from "@/lib/public-showcase";

const StudioCampaigns = () => (
  <section className="mt-8" aria-label="Creative house projects">
    <h2 className="font-display text-2xl">Open for backing</h2>
    {/* Plain customer line. The old sentence was an internal design note. */}
    <p className="mt-2 max-w-2xl text-sm font-light leading-relaxed text-muted-foreground">
      Projects made with Rhozeland, open for backing in Canadian dollars.
    </p>
    <ul className="rz-room-grid mt-5">
      {/* Ooak is not a house campaign. Skip it if a stale row is still in the list. */}
      {RHOZELAND_CAMPAIGNS.filter((campaign) => campaign.id !== "ooak").map((campaign, index) => (
        <li key={campaign.id} id={campaign.id}>
          <CoverCard
            id={campaign.id}
            to={campaign.href}
            cover={campaign.image}
            label={`Open ${campaign.title}`}
            index={index}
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
    <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Open for backing</p>
    <h1 className="mt-2 font-display text-4xl">Pitches</h1>
    <p className="mt-3 max-w-2xl text-base font-light leading-relaxed text-muted-foreground">
      Pitch an idea and raise backing in Canadian dollars. The portfolio is at <a href="https://www.rhozeland.com" className="underline underline-offset-4">rhozeland.com</a>.
    </p>
    <div className="mt-4">
      <Link to="/pitch/new" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white">Start a Pitch</Link>
    </div>
  </>
);

export default StudioCampaigns;
