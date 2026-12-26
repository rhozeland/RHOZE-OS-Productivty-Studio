/**
 * A real pitch: goal, phases, feed, and the supporter panel.
 * Creators see backers and can post an update or mark a phase delivered.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import BackerShell from "@/components/backer/BackerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { useSolCadQuote } from "@/hooks/useCoinGecko";
import { formatCad, formatSol } from "@/lib/backer-format";
import { invokeEdge } from "@/lib/backer-api";
import {
  followPitch,
  publishPitch,
  isFollowing,
  listMembers,
  listMilestones,
  listInvestorInterest,
  listPitchPledges,
  listReceipts,
  listSponsorRequests,
  invoiceBrandRequest,
  listUpdates,
  setSponsorStatus,
  markMilestoneDelivered,
  postUpdate,
  verifyMilestone,
  type PitchRow,
} from "@/lib/pitch-db";
import { daysLeftLabel } from "@/lib/pitch-status";
import { payoutSplit } from "@/lib/pitch-milestones";
import { canOpenStudio } from "@/lib/pitch-studio";
import { MilestoneBar } from "@/components/pitch/MilestoneBar";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { DealRoom } from "@/components/pitch/DealRoom";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { PitchProgress } from "@/components/pitch/PitchFacts";
import SupportPanel from "@/components/pitch/SupportPanel";
import type { WalletPhase } from "@/lib/support-panel";

function DraftPublish({ pitchId }: { pitchId: string }) {
  const queryClient = useQueryClient();
  const publish = useMutation({
    mutationFn: () => publishPitch(pitchId),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["pitch-record", pitchId] }); },
  });
  return (
    <div className="mb-6 rounded-[24px] bg-white px-5 py-4 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-sm font-medium">This draft came from your rhozeland.com account.</p>
      <p className="mt-1 text-sm font-light text-[#231F20]/70">Review it, then publish when it is ready. Nothing is public until you publish.</p>
      <Button type="button" className="mt-3 rounded-full" disabled={publish.isPending} onClick={() => publish.mutate()}>
        {publish.isPending ? "Publishing" : "Publish pitch"}
      </Button>
      {publish.isError && <p className="mt-2 text-sm" role="alert">The pitch did not publish. Try again.</p>}
    </div>
  );
}

const PitchRecordView = ({ pitch, raised, openPledge = false }: { pitch: PitchRow; raised: number; openPledge?: boolean }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const quote = useSolCadQuote();
  const { connected, publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const [pledgeOpen, setPledgeOpen] = useState(openPledge);
  const [supportOpen, setSupportOpen] = useState(false);
  const [walletPhase, setWalletPhase] = useState<WalletPhase>(connected ? "connected" : "disconnected");
  const [updateBody, setUpdateBody] = useState("");
  const [proof, setProof] = useState("");
  const own = !!user && user.id === pitch.creator_id;

  const milestones = useQuery({ queryKey: ["pitch-milestones", pitch.id], queryFn: () => listMilestones(pitch.id) });
  const members = useQuery({ queryKey: ["pitch-members", pitch.id], queryFn: () => listMembers(pitch.id) });
  const updates = useQuery({ queryKey: ["pitch-updates", pitch.id], queryFn: () => listUpdates(pitch.id) });
  const receipts = useQuery({ queryKey: ["pitch-receipts", pitch.id], queryFn: () => listReceipts(pitch.id) });
  const pledges = useQuery({ queryKey: ["pitch-pledges", pitch.id], queryFn: () => listPitchPledges(pitch.id), enabled: own });
  const following = useQuery({ queryKey: ["pitch-follow", pitch.id, user?.id], queryFn: () => isFollowing(pitch.id), enabled: !!user });
  const holder = useQuery({
    queryKey: ["pitch-holder", pitch.id, publicKey?.toBase58()],
    enabled: !!publicKey && pitch.tokenize_interest,
    queryFn: () => invokeEdge<{ via_coin?: boolean; unlocked?: boolean }>("holder-gate", {
      project_id: pitch.id,
      wallet: publicKey?.toBase58(),
    }),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["pitch-milestones", pitch.id] });
    void queryClient.invalidateQueries({ queryKey: ["pitch-updates", pitch.id] });
    void queryClient.invalidateQueries({ queryKey: ["pitch-receipts", pitch.id] });
  };

  const deliver = useMutation({
    mutationFn: (id: string) => markMilestoneDelivered(id),
    onSuccess: refresh,
  });
  const verify = useMutation({
    mutationFn: (id: string) => verifyMilestone(id, proof, quote.data ?? null),
    onSuccess: refresh,
  });
  const publishUpdate = useMutation({
    mutationFn: () => postUpdate(pitch.id, user!.id, updateBody),
    onSuccess: () => {
      setUpdateBody("");
      refresh();
    },
  });

  const milestoneRows = milestones.data ?? [];
  const memberRows = members.data ?? [];
  const myRole = memberRows.find((member) => member.user_id && member.user_id === user?.id)?.role ?? null;
  const canManage = canOpenStudio(myRole, own);
  const receiptRows = receipts.data ?? [];
  const phaseItems = milestoneRows.map((item) => ({
    phase: item.phase,
    title: item.title,
    status: item.status,
    amountCad: item.amount_cad,
    percentOfGoal: item.percent_of_goal,
    sortOrder: item.sort_order,
  }));

  return (
    <div className="pb-8">
      {pitch.status === "draft" && own && <DraftPublish pitchId={pitch.id} />}
      <DealRoom pitch={pitch} raised={raised} canManage={canManage} onBack={() => setPledgeOpen(true)} />
      <PledgeSheet open={pledgeOpen} onOpenChange={setPledgeOpen} projectId={pitch.id} title={pitch.title} tiers={pitch.rewards} />
    </div>
  );
};


function PitchOverview({ pitch, members }: { pitch: PitchRow; members: { id: string; display_name: string; role: string; split_percent: number }[] }) {
  return (
    <>
      {pitch.story ? <section><h2 className="font-display text-2xl">Story</h2><p className="mt-2 text-sm">{pitch.story}</p></section> : null}
      {pitch.cultural_context ? <section><h2 className="font-display text-2xl">Cultural context</h2><p className="mt-2 text-sm">{pitch.cultural_context}</p></section> : null}
      {pitch.contribution ? <section><h2 className="font-display text-2xl">Rhozeland's contribution</h2><p className="mt-2 text-sm">{pitch.contribution}</p></section> : null}
      <section>
        <h2 className="font-display text-2xl">What backers get</h2>
        <ul className="mt-2 space-y-2">
          {pitch.rewards.map((reward) => (
            <li key={reward.name} className="rounded-2xl border px-4 py-3 text-sm">
              <p className="font-medium">{reward.name}</p>
              <p className="text-muted-foreground">From {formatCad(reward.min_cad)}. {reward.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="font-display text-2xl">Team</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {members.map((member) => (
            <li key={member.id}>{member.display_name} · {member.role} · {member.split_percent}%</li>
          ))}
        </ul>
      </section>
    </>
  );
}

function PledgeReturnNote() {
  const [search] = useSearchParams();
  if (search.get("pledged") !== "1") return null;
  return (
    <p role="status" className="mt-3 rounded-2xl bg-muted px-4 py-3 text-sm">
      You're back from checkout. This shows as paid when Square confirms the charge. If the goal isn't met, you're fully refunded.
    </p>
  );
}

function BackingLists({ pitchId }: { pitchId: string }) {
  const queryClient = useQueryClient();
  const requests = useQuery({ queryKey: ["sponsor-requests", pitchId], queryFn: () => listSponsorRequests(pitchId) });
  const interest = useQuery({ queryKey: ["investor-interest", pitchId], queryFn: () => listInvestorInterest(pitchId) });
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "accepted" | "declined" }) => (
      status === "accepted" ? invoiceBrandRequest(id) : setSponsorStatus(id, status)
    ),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["sponsor-requests", pitchId] }); },
  });
  return (
    <div className="mt-6 space-y-6">
      <section>
        <h2 className="font-display text-2xl">Sponsorship requests</h2>
        <ul className="mt-2 space-y-2">
          {(requests.data ?? []).map((request) => (
            <li key={request.id} className="rounded-2xl border px-4 py-3 text-sm">
              <p className="font-medium">{request.company_name}</p>
              <p className="text-muted-foreground">{request.contact_email} · {request.status}</p>
              {request.note && <p className="mt-1 font-light">{request.note}</p>}
              {request.status === "requested" && (
                <div className="mt-2 flex gap-2">
                  <Button type="button" className="rounded-full" onClick={() => decide.mutate({ id: request.id, status: "accepted" })}>Accept</Button>
                  <Button type="button" variant="outline" className="rounded-full" onClick={() => decide.mutate({ id: request.id, status: "declined" })}>Decline</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {requests.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No sponsorship requests yet.</p>}
        {decide.isError && <p className="mt-2 text-sm text-destructive">{decide.error instanceof Error ? decide.error.message : "That request could not be updated."}</p>}
      </section>
      <section>
        <h2 className="font-display text-2xl">Investor interest</h2>
        <ul className="mt-2 space-y-2">
          {(interest.data ?? []).map((row) => (
            <li key={row.id} className="rounded-2xl border px-4 py-3 text-sm">
              <p className="font-medium">{row.name}</p>
              <p className="text-muted-foreground">{row.email} · {row.amount_range} · {row.accredited === "not_sure" ? "Not sure" : row.accredited}</p>
              {row.note && <p className="mt-1 font-light">{row.note}</p>}
            </li>
          ))}
        </ul>
        {interest.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No investor interest yet.</p>}
      </section>
    </div>
  );
}

export default PitchRecordView;
