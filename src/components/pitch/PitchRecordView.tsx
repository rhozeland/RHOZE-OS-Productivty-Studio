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
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { PitchProgress } from "@/components/pitch/PitchFacts";
import SupportPanel from "@/components/pitch/SupportPanel";
import type { WalletPhase } from "@/lib/support-panel";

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
    <BackerShell wide>
      {/* "Sample" is the customer word for a house demo pitch. */}
      <p className="rz-desk-meta">{pitch.is_demo ? "Sample" : "Pitch"} · {daysLeftLabel(pitch.deadline)}</p>
      <div className="mt-6 grid items-end gap-8 md:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="text-sm font-light text-muted-foreground">{pitch.creator_name || "Rhozeland"}</p>
          <h1 className="mt-3 max-w-xl font-display text-5xl font-medium leading-[0.95] tracking-[-0.04em] md:text-6xl">{pitch.title}</h1>
          <p className="mt-5 max-w-md text-base font-light leading-relaxed text-muted-foreground">{pitch.summary}</p>
        </div>
        {pitch.cover && <img src={pitch.cover} alt="" className="aspect-[4/5] w-full rounded-[28px] object-cover md:aspect-[5/4]" />}
      </div>
      <section className="rz-desk-section mt-8">
        <p className="font-display text-4xl tabular-nums">{formatCad(pitch.goal_cad)}</p>
        <div className="mt-4"><PitchProgress raised={raised} goal={pitch.goal_cad} /></div>
        <p className="mt-3 text-sm text-muted-foreground">If the goal isn't met, you're fully refunded.</p>
        <PledgeReturnNote />
        <div className="mt-6"><MilestoneBar milestones={phaseItems} /></div>
        <div className="mt-6 flex flex-wrap gap-2">
          {!own && <Button type="button" className="rounded-full" onClick={() => setPledgeOpen(true)}>Back this</Button>}
          <Button type="button" variant="outline" className="rounded-full" onClick={() => setSupportOpen(true)}>Support</Button>
          {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-[#231F20]/70 underline-offset-4 hover:underline" />}
        </div>
      </section>

      <Tabs defaultValue="overview" className="mt-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="feed">Project Feed</TabsTrigger>
          {own && <TabsTrigger value="backers">Backing</TabsTrigger>}
        </TabsList>
        <TabsContent value="overview" className="space-y-4 pt-4">
          <PitchOverview pitch={pitch} members={memberRows} />
          <section>
            <h2 className="font-display text-2xl">Roadmap</h2>
            <ul className="mt-2 space-y-2">
              {milestoneRows.map((item) => (
                <li key={item.id} className="rounded-2xl border px-4 py-3 text-sm">
                  <p className="font-medium">{item.phase}: {item.title}</p>
                  <p className="text-muted-foreground">{item.status}{item.target_date ? ` · ${item.target_date}` : ""}</p>
                  {own && item.status !== "verified" && item.status !== "delivered" && (
                    <Button type="button" size="sm" className="mt-2 rounded-full" onClick={() => deliver.mutate(item.id)}>Mark delivered</Button>
                  )}
                  {!own && item.status === "delivered" && (
                    <form className="mt-2 space-y-2" onSubmit={(event) => { event.preventDefault(); verify.mutate(item.id); }}>
                      <Input value={proof} onChange={(event) => setProof(event.target.value)} placeholder="Proof link" className="rounded-2xl" />
                      <Button type="submit" size="sm" className="rounded-full">Verify</Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="font-display text-2xl">Completion receipts</h2>
            <ul className="mt-2 space-y-3">
              {receiptRows.map((receipt) => {
                const milestone = milestoneRows.find((item) => item.id === receipt.milestone_id);
                const lines = payoutSplit(
                  receipt.amount_cad,
                  memberRows.map((member) => ({ name: member.display_name, role: member.role, splitPercent: member.split_percent })),
                  receipt.cad_sol_rate,
                );
                return (
                  <li key={receipt.id} className="rounded-[24px] bg-white/70 px-5 py-5 text-sm ring-1 ring-white">
                    <p className="font-medium">{milestone?.title || "Milestone"} · {formatCad(receipt.amount_cad)}</p>
                    <p className="text-muted-foreground">{receipt.proof}</p>
                    <ul className="mt-2 space-y-1">
                      {lines.map((line) => (
                        <li key={line.name}>
                          <span className="tabular-nums">{line.name}: {formatCad(line.cad)}</span>
                          {line.sol != null && <span className="mt-0.5 block text-xs text-muted-foreground">{formatSol(line.sol)}</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        </TabsContent>
        <TabsContent value="feed" className="space-y-3 pt-4">
          {own && (
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (updateBody.trim()) publishUpdate.mutate(); }}>
              <Textarea value={updateBody} onChange={(event) => setUpdateBody(event.target.value)} placeholder="Post an update to backers" className="rounded-2xl" />
              <Button type="submit" className="rounded-full" disabled={publishUpdate.isPending}>Post update</Button>
              {publishUpdate.isError && <p className="text-sm text-destructive">{publishUpdate.error instanceof Error ? publishUpdate.error.message : "The update did not post."}</p>}
            </form>
          )}
          {(updates.data ?? []).map((update) => (
            <article key={update.id} className="rounded-2xl border px-4 py-3 text-sm">
              <p>{update.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">{new Date(update.created_at).toLocaleDateString("en-CA")}</p>
            </article>
          ))}
          {(updates.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">No updates yet.</p>}
        </TabsContent>
        {own && (
          <TabsContent value="backers" className="pt-4">
            <h2 className="font-display text-2xl">Pledges</h2>
            <ul className="mt-2 space-y-2">
              {(pledges.data ?? []).map((pledge) => (
                <li key={pledge.id} className="flex justify-between rounded-2xl border px-4 py-3 text-sm tabular-nums">
                  <span>{formatCad(pledge.amount_cad)} · {pledge.status}</span>
                  <span className="text-muted-foreground">{pledge.reward_tier || "No tier"}</span>
                </li>
              ))}
            </ul>
            {pledges.data?.length === 0 && <p className="text-sm text-muted-foreground">No pledges yet.</p>}
            <BackingLists pitchId={pitch.id} />
          </TabsContent>
        )}
      </Tabs>

      <PledgeSheet
        open={pledgeOpen}
        onOpenChange={setPledgeOpen}
        projectId={pitch.id}
        title={pitch.title}
        tiers={pitch.rewards}
        onRecorded={() => { void queryClient.invalidateQueries({ queryKey: ["pitch-raised", pitch.id] }); }}
      />
      <SupportPanel
        open={supportOpen}
        onOpenChange={setSupportOpen}
        hasCoin={pitch.tokenize_interest}
        wallet={connected ? walletPhase : "disconnected"}
        holdsCoin={!!holder.data?.via_coin || !!holder.data?.unlocked}
        following={!!following.data}
        onFollow={() => {
          if (!requireAuth("Sign in to follow this pitch.")) return;
          void followPitch(user!.id, pitch.id).then(() => queryClient.invalidateQueries({ queryKey: ["pitch-follow", pitch.id] }));
        }}
        onBack={() => { setSupportOpen(false); setPledgeOpen(true); }}
        onConnect={() => {
          try {
            setVisible(true);
            setWalletPhase("connected");
          } catch {
            setWalletPhase("error");
          }
        }}
        onSwitchWallet={() => setVisible(true)}
      />
    </BackerShell>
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
