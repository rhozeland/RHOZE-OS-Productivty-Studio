/**
 * RhozeOS money desk. The roster comes from a rhozeland.com handoff.
 * This page does not invite people or take applications.
 */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import BackerShell from "@/components/backer/BackerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";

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
  const [gate, setGate] = useState<string>("");
  const [coinOn, setCoinOn] = useState(false);
  const [coinMint, setCoinMint] = useState("");
  const [coinSymbol, setCoinSymbol] = useState("RHOZE");
  const [coinSupply, setCoinSupply] = useState("");

  const projectQuery = useQuery({
    queryKey: ["collab-project", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await db
        .from("projects")
        .select("id, title, user_id, collab_platform_fee_bps, backer_tokenized, linked_token_mint")
        .eq("id", projectId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const rosterQuery = useQuery({
    queryKey: ["collab-roster", projectId],
    enabled: !!projectId,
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
    enabled: !!projectId,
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
      if (coinOn && !coinMint.trim()) throw new Error("A project coin needs a DevNet mint");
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
      toast.success(coinOn ? "Project coin saved" : "Project coin switched off");
      queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] });
    },
    onError: (error: Error) => toast.error(error.message),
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
      toast.success("Splits saved");
      queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] });
    },
    onError: (error: Error) => toast.error(error.message),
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
      toast.success("Pass tier saved");
      queryClient.invalidateQueries({ queryKey: ["pass-tiers", projectId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const payout = useMutation({
    mutationFn: () => invokeEdge<any>("run-collab-payout", { project_id: projectId, dry_run: true }),
    onSuccess: (result) => toast.success(result.note ?? "Dry run ready"),
    onError: (error: Error) => toast.error(error.message),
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
      toast.success("Post saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const project = projectQuery.data;

  return (
    <BackerShell>
      <Link to={`/pitch/${projectId}`} className="text-sm text-neutral-600 underline">Pitch card</Link>
      <h1 className="mt-2 font-display text-4xl">Payouts</h1>
      <p className="mt-2 text-sm text-neutral-600">
        {project?.title ?? "Project"} · the team list comes from rhozeland.com.
      </p>
      <div className="mt-4"><BackerDisclaimer /></div>

      <section className="mt-5 rounded-3xl border border-white/80 bg-white p-4">
        <h2 className="text-sm font-semibold">Roster</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {(rosterQuery.data ?? []).map((member: any) => (
            <li key={member.id}>
              {member.display_name} · {member.role}
              {member.suggested_split_percent != null ? ` · ${member.suggested_split_percent}%` : ""}
            </li>
          ))}
          {rosterQuery.data?.length === 0 && <li className="text-neutral-500">No handoff roster yet.</li>}
        </ul>
      </section>

      <section className="mt-4 rounded-3xl border border-white/80 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold">Project coin</h2>
        <p className="text-xs text-neutral-500">Optional. DevNet only. Leave it off and the project has no coin.</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={coinOn} onChange={(event) => setCoinOn(event.target.checked)} />
          Tokenize this project
        </label>
        <Input value={coinMint} onChange={(event) => setCoinMint(event.target.value)} placeholder="DevNet mint" className="bg-white font-mono text-xs" />
        <Input value={coinSymbol} onChange={(event) => setCoinSymbol(event.target.value)} placeholder="Symbol" className="bg-white" />
        <Input value={coinSupply} onChange={(event) => setCoinSupply(event.target.value)} placeholder="Supply" className="bg-white" />
        <Button type="button" variant="outline" onClick={() => saveCoin.mutate()} disabled={saveCoin.isPending}>
          Save project coin
        </Button>
      </section>

      <section className="mt-4 rounded-3xl border border-white/80 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold">Splits</h2>
        <label className="block text-xs text-neutral-500" htmlFor="fee-bps">Platform fee, basis points (default 0)</label>
        <Input id="fee-bps" value={feeBps} onChange={(event) => setFeeBps(event.target.value)} className="bg-white" />
        <Button type="button" variant="outline" onClick={() => saveSplits.mutate()} disabled={saveSplits.isPending}>
          Save suggested splits
        </Button>
        <Button type="button" className="w-full" onClick={() => payout.mutate()} disabled={payout.isPending}>
          Dry-run payout
        </Button>
        {payout.data && (
          <pre className="overflow-x-auto rounded-2xl bg-neutral-50 p-3 text-xs">{JSON.stringify(payout.data.instructions, null, 2)}</pre>
        )}
      </section>

      <section className="mt-4 rounded-3xl border border-white/80 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold">Backer passes</h2>
        <Input value={tierName} onChange={(event) => setTierName(event.target.value)} className="bg-white" />
        <Input value={tierPrice} onChange={(event) => setTierPrice(event.target.value)} className="bg-white" />
        <Input value={tierPerks} onChange={(event) => setTierPerks(event.target.value)} className="bg-white" />
        <Button type="button" variant="outline" onClick={() => addTier.mutate()}>Add pass tier</Button>
        <ul className="text-sm">
          {(tiersQuery.data ?? []).map((tier: any) => (
            <li key={tier.id}>{tier.name} · {tier.price_sol} SOL · {tier.perks}</li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-3xl border border-white/80 bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold">Supporters-only post</h2>
        <Input value={postBody} onChange={(event) => setPostBody(event.target.value)} placeholder="Note for pass holders" className="bg-white" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={supportersOnly} onChange={(event) => setSupportersOnly(event.target.checked)} />
          Supporters only
        </label>
        <Button type="button" variant="outline" onClick={() => publishPost.mutate()} disabled={!postBody}>Save post</Button>
        <Input value={wallet} onChange={(event) => setWallet(event.target.value)} placeholder="DevNet wallet to check" className="bg-white font-mono text-xs" />
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              const result = await invokeEdge<any>("holder-gate", { project_id: projectId, wallet });
              setGate(result.unlocked ? "Unlocked" : "Locked");
            } catch (error) {
              setGate(error instanceof Error ? error.message : "Could not check");
            }
          }}
        >
          Check pass or coin
        </Button>
        {gate && <p className="text-sm">{gate}</p>}
      </section>
    </BackerShell>
  );
};

export default CollabDeskPage;

