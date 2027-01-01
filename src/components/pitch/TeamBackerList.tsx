/**
 * Who backed this project. Manage shows this to the owner, collaborators, and admins.
 */
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { listTeamBackers } from "@/lib/pitch-db";
import {
  MOCK_TEAM_BACKERS,
  TEAM_BACKERS_EMPTY,
  isLocalStudioPreview,
  localPreviewMock,
  localPreviewNote,
  teamBackerAmountLabel,
  teamBackerDateLabel,
  teamBackerProfileHref,
  teamBackerRewardLabel,
  teamBackerStatusLabel,
  type TeamBacker,
} from "@/lib/pitch-team-backers";

export function TeamBackerList({ pitchId }: { pitchId: string }) {
  const mock = usePreviewMock();
  const backers = useQuery({
    queryKey: ["team-backers", pitchId, mock ?? "live"],
    enabled: !!pitchId,
    queryFn: () => loadBackerRows(pitchId, mock),
  });

  return (
    <section className="rounded-[24px] bg-white p-5 text-[#231F20] shadow-sm ring-1 ring-[#231F20]/10">
      <PreviewNote mock={mock} />
      <h2 className="font-display text-2xl">Backers</h2>
      <p className="mt-2 text-sm font-light text-[#231F20]/70">
        People who backed this project. Amounts stay in Canadian dollars. Card payments go through Square. USDC payments settle the same CAD price.
      </p>
      <BackerStatus pending={backers.isPending} failed={backers.isError} empty={backers.isSuccess && (backers.data ?? []).length === 0} />
      <BackerRows rows={backers.data ?? []} />
    </section>
  );
}

function usePreviewMock(): "filled" | "empty" | null {
  const [search] = useSearchParams();
  const preview = search.get("preview");
  return localPreviewMock({
    localPreview: isLocalStudioPreview({ hostname: window.location.hostname, preview }),
    preview,
  });
}

async function loadBackerRows(pitchId: string, mock: "filled" | "empty" | null): Promise<TeamBacker[]> {
  if (mock === "empty") return [];
  if (mock === "filled") return MOCK_TEAM_BACKERS;
  return listTeamBackers(pitchId);
}

function PreviewNote({ mock }: { mock: "filled" | "empty" | null }) {
  if (!mock) return null;
  return <p className="mb-3 text-sm font-light text-[#231F20]/60">{localPreviewNote(mock)}</p>;
}

function BackerStatus({ pending, failed, empty }: { pending: boolean; failed: boolean; empty: boolean }) {
  if (pending) return <p className="mt-4 text-sm font-light text-[#231F20]/60">Loading backers.</p>;
  if (failed) return <p className="mt-4 text-sm font-light text-[#231F20]/60">The backer list is not available yet.</p>;
  if (empty) return <p className="mt-4 text-sm font-light text-[#231F20]/60">{TEAM_BACKERS_EMPTY}</p>;
  return null;
}

function BackerRows({ rows }: { rows: TeamBacker[] }) {
  if (rows.length === 0) return null;
  return (
    <ul className="mt-4 space-y-2">
      {rows.map((row) => <BackerLine key={row.row_id} row={row} />)}
    </ul>
  );
}

function BackerLine({ row }: { row: TeamBacker }) {
  const date = teamBackerDateLabel(row.backed_at);
  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-[#F4F6F7] px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <BackerIdentity row={row} />
      <div className="text-sm sm:text-right">
        <p className="font-medium tabular-nums text-[#231F20]">{teamBackerAmountLabel(row)}</p>
        <p className="mt-1 text-xs text-[#231F20]/60">
          {teamBackerRewardLabel(row)} · {teamBackerStatusLabel(row.status)}
          {date ? ` · ${date}` : ""}
        </p>
      </div>
    </li>
  );
}

function BackerIdentity({ row }: { row: TeamBacker }) {
  const href = teamBackerProfileHref(row);
  const initials = row.display_name.slice(0, 1).toUpperCase() || "B";
  const body = (
    <>
      <Avatar className="h-10 w-10">
        {row.avatar_url && <AvatarImage src={row.avatar_url} alt="" />}
        <AvatarFallback className="bg-white text-sm text-[#231F20]">{initials}</AvatarFallback>
      </Avatar>
      <span className="text-sm font-medium text-[#231F20]">{row.display_name}</span>
    </>
  );
  if (!href) return <div className="flex items-center gap-3">{body}</div>;
  return (
    <Link to={href} className="flex items-center gap-3 text-[#231F20] underline underline-offset-4">
      {body}
    </Link>
  );
}
