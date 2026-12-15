/**
 * Private project studio. Token details stay on this page.
 * Fans still back the pitch in Canadian dollars.
 */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { getPitch } from "@/lib/pitch-db";
import { useCreatorTokenMetrics, fmtCount } from "@/hooks/useCreatorTokenMetrics";

const ROLES = ["owner", "manager", "editor", "viewer"] as const;

const KNOWN_MINT: Record<string, string> = {
  "rhozeland-house": "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump",
  "solstalgia-mall": "BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump",
  "server-incognito": "FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump",
};

type Member = { id: string; display_name: string; email: string | null; role: string };

const ProjectStudioPage = () => {
  const { projectId = "" } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const pitch = useQuery({ queryKey: ["project-studio", projectId], queryFn: () => getPitch(projectId), enabled: !!projectId });
  const members = useQuery({
    queryKey: ["project-members", pitch.data?.id],
    enabled: !!pitch.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("pitch_members").select("id, display_name, email, role").eq("pitch_id", pitch.data!.id);
      if (error) throw new Error(error.message);
      return (data ?? []) as Member[];
    },
  });
  const mintRow = useQuery({
    queryKey: ["project-mint", pitch.data?.id],
    enabled: !!pitch.data?.id,
    queryFn: async () => {
      const { data } = await supabase.from("pitches").select("token_mint").eq("id", pitch.data!.id).maybeSingle();
      const saved = typeof (data as { token_mint?: string } | null)?.token_mint === "string" ? (data as { token_mint: string }).token_mint : "";
      return saved || KNOWN_MINT[pitch.data?.slug ?? ""] || "";
    },
  });
  const metrics = useCreatorTokenMetrics(mintRow.data || null);
  const [mint, setMint] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("editor");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");

  const row = pitch.data;
  const shareUrl = row ? `${window.location.origin}/pitch/${row.slug || row.id}` : "";
  const announcement = row
    ? `${row.title} is open for backing in Canadian dollars on RhozeOS. ${shareUrl}`
    : "";

  const saveMint = async () => {
    if (!row) return;
    const next = mint.trim();
    const { error } = await supabase.from("pitches").update({ token_mint: next, tokenize_interest: !!next } as { tokenize_interest: boolean }).eq("id", row.id);
    setNote(error ? error.message : "Token saved for this project.");
    await queryClient.invalidateQueries({ queryKey: ["project-mint", row.id] });
  };

  const invite = async () => {
    if (!row || !email.trim()) return;
    const { error } = await supabase.from("pitch_members").insert({
      pitch_id: row.id,
      email: email.trim().toLowerCase(),
      display_name: email.trim().toLowerCase(),
      role,
      split_percent: 0,
    });
    setNote(error ? error.message : "Invite saved.");
    if (!error) setEmail("");
    await queryClient.invalidateQueries({ queryKey: ["project-members", row.id] });
  };

  const copy = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  };

  if (pitch.isPending) return <p className="text-sm">Loading the project studio.</p>;
  if (!row) return <p className="text-sm">That project is not in RhozeOS.</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-8 text-[#231F20]">
      <div>
        <Link to={`/pitch/${row.id}`} className="text-sm text-[#231F20]/60 underline">Back to the pitch</Link>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Project studio</p>
        <h1 className="mt-2 font-display text-4xl font-medium">{row.title}</h1>
        <p className="mt-2 max-w-xl text-sm font-light text-[#231F20]/70">
          Private to the people who run this project. Backing on the pitch stays in Canadian dollars.
        </p>
        {!user && <p className="mt-3 text-sm">Sign in to save a token or invite someone.</p>}
      </div>

      <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
        <h2 className="font-display text-2xl">Token</h2>
        <p className="mt-2 text-sm font-light text-[#231F20]/70">Optional. Paste the mint if this project has a token. Leave it empty to keep the pitch as a normal CAD raise.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Input value={mint || mintRow.data || ""} onChange={(event) => setMint(event.target.value)} placeholder="Mint address" className="rounded-2xl" />
          <Button type="button" className="rounded-full" disabled={!user} onClick={() => { void saveMint(); }}>Save token</Button>
        </div>
        {mintRow.data && (
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs uppercase tracking-wide text-[#231F20]/50">Mint</dt><dd className="mt-1 break-all">{mintRow.data}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-[#231F20]/50">Holders</dt><dd className="mt-1">{metrics.isPending ? "Checking." : fmtCount(metrics.data?.holderCount ?? null).replace("—", "Not available")}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-[#231F20]/50">Market value</dt><dd className="mt-1">{metrics.data?.marketCapUsd == null ? "Not available" : `$${Math.round(metrics.data.marketCapUsd).toLocaleString("en-CA")}`}</dd></div>
          </dl>
        )}
      </section>

      <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
        <h2 className="font-display text-2xl">Share kit</h2>
        <p className="mt-3 text-sm font-light">{announcement}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("link", shareUrl); }}>{copied === "link" ? "Copied" : "Copy pitch link"}</Button>
          <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("draft", announcement); }}>{copied === "draft" ? "Copied" : "Copy announcement"}</Button>
        </div>
      </section>

      <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
        <h2 className="font-display text-2xl">Collaborators</h2>
        <p className="mt-2 text-sm font-light text-[#231F20]/70">Owners and managers can invite people by email. Editors can work on the project. Viewers can look.</p>
        <ul className="mt-4 space-y-2 text-sm">
          {(members.data ?? []).map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F6F7] px-3 py-2">
              <span>{member.display_name}{member.email ? ` · ${member.email}` : ""}</span>
              <span className="text-xs uppercase tracking-wide text-[#231F20]/55">{member.role}</span>
            </li>
          ))}
          {members.isError && <li className="text-[#231F20]/60">The member list is not available yet. Run the members migration, then sign in as an owner.</li>}
          {members.isSuccess && members.data?.length === 0 && <li className="text-[#231F20]/60">No collaborators yet.</li>}
        </ul>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@email.com" className="rounded-2xl" />
          <select value={role} onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])} className="h-10 rounded-2xl border border-input bg-background px-3 text-sm">
            {ROLES.filter((item) => item !== "owner").map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <Button type="button" className="rounded-full" disabled={!user} onClick={() => { void invite(); }}>Invite</Button>
        </div>
      </section>
      {note && <p className="text-sm">{note}</p>}
    </div>
  );
};

export default ProjectStudioPage;
