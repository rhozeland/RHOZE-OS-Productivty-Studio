/**
 * A real pitch: goal, phases, feed, and the supporter panel.
 * Creators see backers and can post an update or mark a phase delivered.
 */
import { useEffect, useState } from "react";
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
  isFollowing,
  listMembers,
  listMilestones,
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
import { pitchTakesPayment } from "@/lib/pitch-seller";

/** Guests never see Manage. Owner controls stay with the signed-in owner or editor. */
function signedInCanManage(user: { id: string } | null, role: string | null | undefined, own: boolean) {
  return !!user && canOpenStudio(role, own);
}

const PitchRecordView = ({ pitch, raised, openPledge = false }: { pitch: PitchRow; raised: number; openPledge?: boolean }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const { connected, publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const [pledgeOpen, setPledgeOpen] = useState(openPledge);
  // The deal room does not need a SOL rate until Back this opens the sheet.
  const quote = useSolCadQuote(pledgeOpen);
  const [pledgeAmount, setPledgeAmount] = useState<number | undefined>(undefined);
  // Scan-to-back links arrive with ?back=1 after the pitch has loaded.
  useEffect(() => {
    if (openPledge) setPledgeOpen(true);
  }, [openPledge]);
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
  const holder = usePitchHolder(pitch.id, publicKey?.toBase58() ?? "", user?.id);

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

  const memberRows = members.data ?? [];
  const myRole = memberRows.find((member) => member.user_id && member.user_id === user?.id)?.role ?? null;
  const canManage = signedInCanManage(user, myRole, own);

  return (
    <PitchRecordBody
      pitch={pitch}
      raised={raised}
      canManage={canManage}
      backstageOpen={!!holder.data?.unlocked}
      pledgeOpen={pledgeOpen}
      pledgeAmount={pledgeAmount}
      onBack={(minCad) => openPitchPledge(pitch, minCad, setPledgeAmount, setPledgeOpen)}
      onPledgeOpen={(next) => closePitchPledge(next, setPledgeOpen, setPledgeAmount)}
    />
  );
};

function openPitchPledge(pitch: PitchRow, minCad: number | undefined, setAmount: (amount: number | undefined) => void, setOpen: (open: boolean) => void) {
  if (!pitchTakesPayment(pitch)) return;
  setAmount(minCad);
  setOpen(true);
}

function closePitchPledge(next: boolean, setOpen: (open: boolean) => void, setAmount: (amount: number | undefined) => void) {
  setOpen(next);
  if (!next) setAmount(undefined);
}

function PitchRecordBody({ pitch, raised, canManage, backstageOpen, pledgeOpen, pledgeAmount, onBack, onPledgeOpen }: {
  pitch: PitchRow;
  raised: number;
  canManage: boolean;
  backstageOpen: boolean;
  pledgeOpen: boolean;
  pledgeAmount: number | undefined;
  onBack: (minCad?: number) => void;
  onPledgeOpen: (open: boolean) => void;
}) {
  return (
    <div className="pb-8">
      <DealRoom pitch={pitch} raised={raised} canManage={canManage} onBack={onBack} backstageOpen={backstageOpen} />
      {pitchTakesPayment(pitch) && <PitchPledgeHost pitch={pitch} open={pledgeOpen} initialAmount={pledgeAmount} onOpenChange={onPledgeOpen} />}
    </div>
  );
}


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
      You're back from checkout. This shows as paid when Square confirms the charge. If the project does not reach its goal by the deadline, you get a full refund. A card refund goes back to the same card. A USDC refund is owed to the wallet that paid.
    </p>
  );
}

function BackingLists({ pitchId }: { pitchId: string }) {
  const queryClient = useQueryClient();
  const requests = useQuery({ queryKey: ["sponsor-requests", pitchId], queryFn: () => listSponsorRequests(pitchId) });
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
    </div>
  );
}

function usePitchHolder(pitchId: string, wallet: string, userId?: string) {
  return useQuery({
    queryKey: ["pitch-holder", pitchId, wallet, userId],
    // Cozal has no coin. A signed-in backer or a connected wallet can still hold a pass.
    enabled: !!userId || !!wallet,
    queryFn: () => invokeEdge<{ via_coin?: boolean; unlocked?: boolean }>("holder-gate", {
      project_id: pitchId,
      pitch_id: pitchId,
      wallet,
    }),
  });
}

function PitchPledgeHost({
  pitch, open, initialAmount, onOpenChange,
}: {
  pitch: PitchRow;
  open: boolean;
  initialAmount?: number;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  return (
    <PledgeSheet
      open={open}
      onOpenChange={onOpenChange}
      projectId={pitch.id}
      title={pitch.title}
      tiers={pitch.rewards}
      initialAmount={initialAmount}
      onRecorded={() => {
        void queryClient.invalidateQueries({ queryKey: ["pitch-progress", pitch.id] });
        void queryClient.invalidateQueries({ queryKey: ["pitch-public-backers", pitch.id] });
        void queryClient.invalidateQueries({ queryKey: ["pitch-holder", pitch.id] });
      }}
    />
  );
}

export default PitchRecordView;
