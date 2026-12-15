/**
 * RhozeOS money desk. The roster comes from a rhozeland.com handoff.
 * This page does not invite people or take applications.
 */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import { BackerDetails, BackerEmpty, BackerNotice, BackerNotFound, DeskSkeleton, SectionSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import BackerShell from "@/components/backer/BackerShell";
import LaunchCoinCard from "@/components/launch/LaunchCoinCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import { formatCad, formatSol } from "@/lib/backer-format";
import { DATA_UNAVAILABLE, RATE_SOURCE_LABEL, splitShare } from "@/lib/coingecko";
import { useSolCadQuote } from "@/hooks/useCoinGecko";

const db = supabase as unknown as {
  from: (table: string) => any;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
};

const CollabDeskPage = () => {
  const { projectId } = useParams();
  const queryClient = useQueryClient();
  const [feeBps, setFeeBps] = useState("0");
  const [tierName, setTierName] = useState("Backer");
  const [tierPrice, setTierPrice] = useState("0.1");
  const [tierPerks, setTierPerks] = useState("Supporters-only posts");
  const [postBody, setPostBody] = useState("");
  const [supportersOnly, setSupportersOnly] = useState(true);
  const [wallet, setWallet] = useState("");
  const [coinOn, setCoinOn] = useState(false);
  const [coinMint, setCoinMint] = useState("");
  const [coinSymbol, setCoinSymbol] = useState("RHOZE");
  const [coinSupply, setCoinSupply] = useState("");

  const projectQuery = useQuery({
    queryKey: ["collab-project", projectId],
    enabled: isProjectId(projectId),
    queryFn: async () => {
      const { data, error } = await db
        .from("projects")
        .select("id, title, user_id, pitch_ask_cad, collab_platform_fee_bps, backer_tokenized, linked_token_mint, linked_token_ticker")
        .eq("id", projectId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const rosterQuery = useQuery({
    queryKey: ["collab-roster", projectId],
    enabled: !!projectQuery.data,
    queryFn: async () => {
      const { data, error } = await db
        .from("project_members")
        .select("id, display_name, role, wallet, suggested_split_percent")
        .eq("project_id", projectId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const tiersQuery = useQuery({
    queryKey: ["pass-tiers", projectId],
    enabled: !!projectQuery.data,
    queryFn: async () => {
      const { data, error } = await db
        .from("backer_pass_tiers")
        .select("id, name, price_sol, perks, supply")
        .eq("project_id", projectId);
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveCoin = useMutation({
    mutationFn: async () => {
      if (coinOn && !coinMint.trim()) throw new Error("Tokenization needs a DevNet mint");
      if (!coinMint.trim()) {
        const { error } = await db.from("project_coins").update({ enabled: false }).eq("project_id", projectId);
        if (error) throw error;
      } else {
        const { error } = await db.from("project_coins").upsert({
          project_id: projectId,
          mint: coinMint.trim(),
          symbol: coinSymbol.trim() || "COIN",
          supply: coinSupply.trim() ? Number(coinSupply) : null,
          network: "devnet",
          enabled: coinOn,
        }, { onConflict: "project_id" });
        if (error) throw error;
      }
      const { error: projectError } = await db.from("projects").update({
        backer_tokenized: coinOn,
        linked_token_mint: coinOn ? coinMint.trim() : null,
        linked_token_ticker: coinOn ? coinSymbol.trim() : null,
      }).eq("id", projectId);
      if (projectError) throw projectError;
    },
    onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] });
    },
  });

  const saveSplits = useMutation({
    mutationFn: async () => {
      const rows = (rosterQuery.data ?? [])
        .filter((row: { suggested_split_percent: number | null }) => row.suggested_split_percent != null)
        .map((row: { id: string; suggested_split_percent: number }) => ({
          member_id: row.id,
          percent: Number(row.suggested_split_percent),
        }));
      const { error } = await db.rpc("set_collab_splits", {
        _project_id: projectId,
        _fee_bps: Number(feeBps) || 0,
        _splits: rows,
      });
      if (error) throw error;
    },
    onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] });
    },
  });

  const addTier = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Sign in to add a pass");
      const { error } = await db.from("backer_pass_tiers").insert({
        project_id: projectId,
        name: tierName,
        price_sol: Number(tierPrice),
        perks: tierPerks,
      });
      if (error) throw error;
    },
    onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ["pass-tiers", projectId] });
    },
  });

  const payout = useMutation({
    mutationFn: () => invokeEdge<any>("run-collab-payout", { project_id: projectId, dry_run: true }),
  });

  const publishPost = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Sign in to post");
      const { error } = await db.from("distribution_posts").insert({
        project_id: projectId,
        author_id: userData.user.id,
        body: postBody,
        supporters_only: supportersOnly,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setPostBody("");

    },
  });

  const holderGate = useMutation({
    mutationFn: () => invokeEdge<{ unlocked: boolean }>("holder-gate", { project_id: projectId, wallet }),
  });
  const rate = useSolCadQuote();
  const project = projectQuery.data;
  const goalCad = Number(project?.pitch_ask_cad);
  const fee = Number(feeBps);
  // Display only. The dry run still does not send a transfer.
  const shareLabel = (percent: number) => {
    if (!(goalCad > 0)) return null;
    if (rate.isPending) return "Checking the live SOL rate.";
    const share = splitShare(goalCad, Number.isFinite(fee) ? fee : 0, percent, rate.data?.solCad ?? null);
    if (!share) return DATA_UNAVAILABLE;
    const sol = share.sol != null ? formatSol(share.sol) : DATA_UNAVAILABLE;
    return `${formatCad(share.cad)} · ${sol}`;
  };
  if (!isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  if (isBusy(projectQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (projectQuery.error) return <BackerShell><BackerNotice message={plainError(projectQuery.error, "This project couldn’t load.")} onRetry={() => { void projectQuery.refetch(); }} retrying={projectQuery.isFetching} /></BackerShell>;
  if (!project) return <BackerShell><BackerNotFound /></BackerShell>;

  return (
    <BackerShell hasPrice={goalCad > 0 || (tiersQuery.data ?? []).some((tier: { price_sol: number }) => Number(tier.price_sol) > 0)}>
      <p className="rz-desk-meta">Collab · 03</p>
      <Link to={`/pitch/${projectId}`} className="text-sm text-muted-foreground underline">Pitch card</Link>
      <h1 className="mt-2 font-display text-4xl">Payouts</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {project?.title ?? "Project"} · the team list comes from rhozeland.com.
      </p>
      <div className="mt-4"><BackerDisclaimer /></div>

      {[
        { state: saveCoin, message: "Tokenization couldn’t save.", retry: () => saveCoin.mutate() },
        { state: saveSplits, message: "The shares couldn’t save.", retry: () => saveSplits.mutate() },
        { state: addTier, message: "The pass tier couldn’t save.", retry: () => addTier.mutate() },
        { state: payout, message: "The payout preview couldn’t load.", retry: () => payout.mutate() },
        { state: publishPost, message: "The post couldn’t save.", retry: () => publishPost.mutate() },
        { state: holderGate, message: "Access couldn’t be checked.", retry: () => holderGate.mutate() },
      ].map(({ state, message, retry }) => state.error ? <BackerNotice className="mt-4" key={message} message={plainError(state.error, message)} onRetry={retry} retrying={state.isPending} /> : null)}
      <section className="rz-desk-section backer-card mt-5 rounded-3xl border border-border/80 bg-card p-4">
        <h2 className="text-sm font-semibold">Roster</h2>
        {isBusy(rosterQuery) ? <SectionSkeleton /> : rosterQuery.error ? <BackerNotice message={plainError(rosterQuery.error, "The team list couldn’t load.")} onRetry={() => { void rosterQuery.refetch(); }} retrying={rosterQuery.isFetching} /> : <ul className="mt-2 space-y-2 text-sm">
          {(rosterQuery.data ?? []).map((member: any) => (
            <li key={member.id}>
              {member.display_name || "Collaborator"} · {member.role || "Contributor"}
              {member.suggested_split_percent != null && Number.isFinite(Number(member.suggested_split_percent)) ? ` · ${member.suggested_split_percent}%` : ""}
              {member.suggested_split_percent != null ? (() => {
                const money = shareLabel(Number(member.suggested_split_percent));
                return money ? ` · ${money}` : "";
              })() : ""}
            </li>
          ))}
          {rosterQuery.data?.length === 0 && <li><BackerEmpty message="No collaborators listed yet." actionLabel="View pitch" to={`/pitch/${projectId}`} /></li>}
        </ul>}
      </section>

      <BackerDetails className="mt-4">
        {project.linked_token_mint ? <p className="break-all text-sm text-muted-foreground">Linked token: {project.linked_token_mint}</p> : <BackerEmpty message="This project can run without a token." actionLabel="View pitch" to={`/pitch/${projectId}`} />}
        <h2 className="text-sm font-semibold">Tokenization (Optional)</h2>
        <p className="text-xs text-muted-foreground">DevNet only. Leave it off and the project stays untokenized.</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={coinOn} onChange={(event) => setCoinOn(event.target.checked)} />
          Tokenize this project
        </label>
        <Input value={coinMint} onChange={(event) => setCoinMint(event.target.value)} placeholder="DevNet mint" className="bg-card tabular-nums text-xs" />
        <Input value={coinSymbol} onChange={(event) => setCoinSymbol(event.target.value)} placeholder="Symbol" className="bg-card" />
        <Input value={coinSupply} onChange={(event) => setCoinSupply(event.target.value)} placeholder="Supply" className="bg-card" />
        <Button type="button" variant="outline" onClick={() => saveCoin.mutate()} disabled={saveCoin.isPending}>
          Save tokenization
        </Button>
      </BackerDetails>
      <LaunchCoinCard className="mt-4" projectId={projectId} mint={project.linked_token_mint} ticker={project.linked_token_ticker} />

      <section className="rz-desk-section backer-card mt-4 rounded-3xl border border-border/80 bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Splits</h2>
        <label className="block text-xs text-muted-foreground" htmlFor="fee-bps">Platform fee, basis points (default 0)</label>
        <Input id="fee-bps" value={feeBps} onChange={(event) => setFeeBps(event.target.value)} className="bg-card" />
        <Button type="button" variant="outline" onClick={() => saveSplits.mutate()} disabled={saveSplits.isPending}>
          Save suggested splits
        </Button>
        <Button type="button" className="w-full" onClick={() => payout.mutate()} disabled={payout.isPending}>
          Dry-run payout
        </Button>
        {payout.isPending && <SectionSkeleton />}
        {!payout.isPending && !payout.error && payout.data && (
          <ul aria-label="Payout preview" className="divide-y divide-border rounded-lg bg-background px-4">
            {(Array.isArray(payout.data.instructions) ? payout.data.instructions : []).map((item: { member_id: string; percent: number }) => {
              const member = rosterQuery.data?.find((row: { id: string }) => row.id === item.member_id);
              return <li key={item.member_id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div><p className="font-medium">{member?.display_name || "Collaborator"}</p><p className="text-muted-foreground">{member?.role || "Contributor"}</p></div>
                {Number.isFinite(Number(item.percent)) && <span className="shrink-0 text-right tabular-nums">{Number(item.percent)}%{(() => {
                  const money = shareLabel(Number(item.percent));
                  return money ? ` · ${money}` : "";
                })()}</span>}
              </li>;
            })}
            {payout.data.instructions?.length === 0 && <li className="py-4 text-sm text-muted-foreground">No payout shares yet.</li>}
          </ul>
        )}
        {goalCad > 0 && <p className="text-xs text-muted-foreground">{RATE_SOURCE_LABEL}</p>}
      </section>

      <section className="rz-desk-section backer-card mt-4 rounded-3xl border border-border/80 bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Backer passes</h2>
        <Input value={tierName} onChange={(event) => setTierName(event.target.value)} className="bg-card" />
        <Input value={tierPrice} onChange={(event) => setTierPrice(event.target.value)} className="bg-card" />
        <Input value={tierPerks} onChange={(event) => setTierPerks(event.target.value)} className="bg-card" />
        <Button type="button" variant="outline" onClick={() => addTier.mutate()}>Add pass tier</Button>
        {isBusy(tiersQuery) ? <SectionSkeleton /> : tiersQuery.error ? <BackerNotice message={plainError(tiersQuery.error, "Pass tiers couldn’t load.")} onRetry={() => { void tiersQuery.refetch(); }} retrying={tiersQuery.isFetching} /> : <ul className="text-sm">
          {(tiersQuery.data ?? []).map((tier: any) => (
            <li key={tier.id} className="py-2 tabular-nums">{tier.name || "Backer pass"}{Number.isFinite(Number(tier.price_sol)) && Number(tier.price_sol) > 0 ? ` · ${Number(tier.price_sol)} SOL` : ""}{tier.perks ? ` · ${tier.perks}` : ""}{Number(tier.price_sol) > 0 && <CoinGeckoCredit className="mt-1" />}</li>
          ))}
          {tiersQuery.data?.length === 0 && <li><BackerEmpty message="No backer passes yet." actionLabel="View pitch" to={`/pitch/${projectId}`} /></li>}
        </ul>}
      </section>

      <section className="rz-desk-section backer-card mt-4 rounded-3xl border border-border/80 bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Supporters-only post</h2>
        <Input value={postBody} onChange={(event) => setPostBody(event.target.value)} placeholder="Note for pass holders" className="bg-card" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={supportersOnly} onChange={(event) => setSupportersOnly(event.target.checked)} />
          Supporters only
        </label>
        <Button type="button" variant="outline" onClick={() => publishPost.mutate()} disabled={!postBody}>Save post</Button>
        <Input value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="DevNet wallet to check" className="bg-card tabular-nums text-xs" />
        <Button
          type="button"
          variant="outline"
          disabled={holderGate.isPending}
          onClick={() => holderGate.mutate()}
        >
          Check pass or token
        </Button>
        {holderGate.isPending && <SectionSkeleton lines={1} />}
        {!holderGate.error && holderGate.data && <p className="text-sm">{holderGate.data.unlocked ? "Unlocked" : "Locked"}</p>}
      </section>
    </BackerShell>
  );
};

export default CollabDeskPage;

