/**
 * Private project page. Fans still back the pitch in Canadian dollars.
 * A new coin is not created here: the in-repo coin tools read a coin or save a mint.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useStudioGate } from "@/hooks/useStudioGate";
import { supabase } from "@/integrations/supabase/client";
import { getPitch, type PitchRow } from "@/lib/pitch-db";
import { useCreatorTokenMetrics } from "@/hooks/useCreatorTokenMetrics";
import { readPublicToken } from "@/lib/token-public";
import { RaiseDesk } from "@/components/pitch/RaiseDesk";
import { StudioMarket } from "@/components/pitch/StudioMarket";
import { AllocationDesk } from "@/components/pitch/AllocationDesk";
import { IncomeDesk } from "@/components/pitch/IncomeDesk";
import { MilestoneDesk } from "@/components/pitch/MilestoneDesk";
import { TeamBackerList } from "@/components/pitch/TeamBackerList";
import { solscanTokenUrl } from "@/lib/solana-explorer";
import {
  canOpenStudio,
  formatHolders,
  formatMarketValue,
  pitchQrUrl,
  pitchShareUrl,
  publicTokenTicker,
} from "@/lib/pitch-studio";
import {
  pitchBackingOpen,
  shareKitAnnouncement,
  shareKitBackingLine,
  shareKitQrAlt,
  studioHeaderBackingLine,
} from "@/lib/pitch-seller";
import { isLocalStudioPreview } from "@/lib/pitch-team-backers";
import {
  backQrFilename,
  backQrPngDataUrl,
  backQrPreviewDataUrl,
  backQrSvgMarkup,
  downloadHref,
  downloadTextFile,
} from "@/lib/pitch-qr";

const ROLES = ["owner", "manager", "editor", "viewer"] as const;

const KNOWN_MINT: Record<string, string> = {
  "rhozeland-house": "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump",
  "solstalgia-mall": "BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump",
  "server-incognito": "FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump",
};

type Member = { id: string; user_id: string | null; display_name: string; email: string | null; role: string };

const ProjectStudioPage = () => <ProjectStudioDesk />;

const ProjectStudioDesk = () => {
  const { projectId = "" } = useParams();
  const [search] = useSearchParams();
  const demo = search.get("demo") === "1";
  const localPreview = isLocalStudioPreview(window.location.hostname, search.get("preview"));
  const previewMock = !localPreview ? null : search.get("preview") === "empty" ? "empty" : "filled";
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const pitch = useQuery({ queryKey: ["project-studio", projectId], queryFn: () => getPitch(projectId), enabled: !!projectId });
  const members = useQuery({
    queryKey: ["project-members", pitch.data?.id],
    enabled: !!pitch.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("pitch_members").select("id, user_id, display_name, email, role").eq("pitch_id", pitch.data!.id);
      if (error) throw new Error(error.message);
      return (data ?? []) as Member[];
    },
  });
  const mintRow = useQuery({
    queryKey: ["project-mint", pitch.data?.id],
    enabled: !!pitch.data?.id,
    queryFn: async () => {
      const { data } = await supabase.from("pitches").select("token_mint").eq("id", pitch.data!.id).maybeSingle();
      const saved = data?.token_mint ?? "";
      return saved || KNOWN_MINT[pitch.data?.slug ?? ""] || "";
    },
  });
  const metrics = useCreatorTokenMetrics(mintRow.data || null);
  // The house metrics call often has a price and nothing else. Fill the gaps from the public token read.
  const needsPublic = !!mintRow.data && !metrics.isPending && (metrics.data?.holderCount == null || metrics.data?.marketCapUsd == null);
  const publicRead = useQuery({
    queryKey: ["token-public", mintRow.data],
    enabled: needsPublic,
    staleTime: 60_000,
    queryFn: () => readPublicToken(mintRow.data || ""),
  });
  const [mint, setMint] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("editor");
  const [note, setNote] = useState("");
  const row = pitch.data;
  const myRole = (members.data ?? []).find((member) => member.user_id && member.user_id === user?.id)?.role ?? null;
  const isCreator = !!user && user.id === row?.creator_id;
  const canEdit = !demo && canOpenStudio(myRole, isCreator);
  const localOwner = search.get("as") === "owner" && ["127.0.0.1", "localhost"].includes(window.location.hostname);
  const ownerDesk = localOwner || (!demo && (isCreator || myRole === "owner"));
  const canInvite = isCreator || myRole === "owner" || myRole === "manager";
  const ticker = row ? publicTokenTicker(row.slug, metrics.data?.symbol ?? publicRead.data?.symbol) : null;
  const holders = metrics.data?.holderCount ?? publicRead.data?.holders ?? null;
  const marketUsd = metrics.data?.marketCapUsd ?? publicRead.data?.marketUsd ?? null;
  const statsWaiting = !!mintRow.data && (metrics.isPending || (needsPublic && publicRead.isFetching && publicRead.data == null));
  const explorer = mintRow.data ? solscanTokenUrl(mintRow.data) : "";

  const saveMint = async () => {
    if (!row || !canEdit) return;
    const next = mint.trim();
    const { error } = await supabase.from("pitches").update({ token_mint: next || null, tokenize_interest: !!next }).eq("id", row.id);
    setNote(error ? error.message : "Token saved for this project.");
    await queryClient.invalidateQueries({ queryKey: ["project-mint", row.id] });
  };

  const invite = async () => {
    if (!row || !canInvite || !email.trim()) return;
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

  const blocked = useStudioGate({
    loading: pitch.isPending || members.isPending,
    row,
    signedIn: !!user,
    role: myRole,
    isCreator,
    closed: (signedIn, pitchId) => <StudioClosed signedIn={signedIn} pitchId={pitchId} />,
    localPreview,
  });
  if (blocked) return blocked;

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-16 text-[#231F20]">
      <Link to={`/pitch/${row.id}`} className="text-sm text-[#231F20]/60 underline">Back to the pitch</Link>

      {/* Cover leads the page the same way a pitch card leads with its photo. */}
      <header className="relative overflow-hidden rounded-[28px] bg-[#231F20] shadow-[0_18px_40px_-28px_rgba(35,31,32,0.45)]">
        {row.cover ? (
          <img src={row.cover} alt="" className="h-64 w-full object-cover sm:h-80" />
        ) : (
          <div className="rhoze-cover-wash h-64 w-full sm:h-80" />
        )}
        {/* Stronger scrim so the white cover lines stay above 4.5:1 on pale photos. */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/70">Project</p>
          <h1 className="mt-2 font-display text-4xl font-medium leading-tight sm:text-5xl">{row.title}</h1>
          <p className="mt-2 max-w-xl text-sm font-light text-white/80">
            {studioHeaderBackingLine(pitchBackingOpen(row))}
          </p>
        </div>
      </header>

      {demo && <p className="text-sm font-light text-[#231F20]/60">Read-only preview for the walkthrough. Editing stays with the people who run the project.</p>}
      {localPreview && <p className="text-sm font-light text-[#231F20]/60">{previewMock === "empty" ? "Local preview of the empty backer list. Live Manage stays closed unless you run the project." : "Local preview with sample backers. Live Manage stays closed unless you run the project."}</p>}
      <RaiseDesk pitchId={row.id} canEdit={canEdit} />
      <TeamBackerList pitchId={row.id} mock={previewMock} />
      <AllocationDesk slug={row.slug} goal={row.goal_cad} pitchId={row.id} owner={ownerDesk} />
      {ownerDesk && <IncomeDesk slug={row.slug} pitchId={row.id} />}
      {ownerDesk && <MilestoneDesk pitchId={row.id} />}
      {ownerDesk && <QuestionInbox pitchId={row.id} />}
      <StudioMarket slug={row.slug} />

      {!demo && <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
        <h2 className="font-display text-2xl">Token</h2>
        {mintRow.data ? (
          <div className="mt-4">
            <p className="font-display text-3xl">{ticker ? `$${ticker}` : row.title}</p>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#231F20]/50">Holders</dt>
                <dd className="mt-1 font-display text-2xl tabular-nums">{statsWaiting ? "Checking." : formatHolders(holders)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#231F20]/50">Market value</dt>
                <dd className="mt-1 font-display text-2xl tabular-nums">{statsWaiting ? "Checking." : formatMarketValue(marketUsd)}</dd>
              </div>
            </dl>
            <a href={explorer} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs text-[#231F20]/45 underline-offset-4 hover:underline">Explorer</a>
          </div>
        ) : (
          <p className="mt-2 text-sm font-light text-[#231F20]/70">No coin is linked yet.</p>
        )}
        <p className="mt-4 text-sm font-light text-[#231F20]/70">
          A new coin is not created from this page. Paste the mint when the coin already exists.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input value={mint || mintRow.data || ""} onChange={(event) => setMint(event.target.value)} placeholder="Mint address" className="rounded-2xl" />
          <Button type="button" className="rounded-full" disabled={!canEdit} onClick={() => { void saveMint(); }}>Save token</Button>
        </div>
        {!user && <p className="mt-3 text-sm">Sign in as an owner, manager, or editor to save a token or invite someone.</p>}
      </section>}

      <ShareKit row={row} onNote={setNote} />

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
          {members.isError && <li className="text-[#231F20]/60">The member list is not available yet.</li>}
          {members.isSuccess && members.data?.length === 0 && <li className="text-[#231F20]/60">No collaborators yet.</li>}
        </ul>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@email.com" className="rounded-2xl" />
          <select value={role} onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])} className="h-10 rounded-2xl border border-input bg-background px-3 text-sm">
            {ROLES.filter((item) => item !== "owner").map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <Button type="button" className="rounded-full" disabled={!canInvite} onClick={() => { void invite(); }}>Invite</Button>
        </div>
      </section>
      {note && <p className="text-sm">{note}</p>}
    </div>
  );
};

/** Share card, QR, and copy buttons. Closed backing uses the neutral draft line. */
function ShareKit({ row, onNote }: { row: PitchRow; onNote: (note: string) => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState("");
  const [qrSrc, setQrSrc] = useState("");
  const shareUrl = pitchShareUrl(row.slug || row.id, window.location);
  const qrPayload = pitchQrUrl(shareUrl);
  const backingOpen = pitchBackingOpen(row);
  const announcement = shareKitAnnouncement(row.title, shareUrl, backingOpen);
  const slug = row.slug || row.id;

  useEffect(() => {
    let cancelled = false;
    void backQrPreviewDataUrl(qrPayload).then((src) => {
      if (!cancelled) setQrSrc(src);
    }).catch(() => {
      if (!cancelled) setQrSrc(`https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=12&data=${encodeURIComponent(qrPayload)}`);
    });
    return () => { cancelled = true; };
  }, [qrPayload]);

  const copy = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  };

  const downloadQrPng = async () => {
    try {
      const dataUrl = await backQrPngDataUrl(qrPayload);
      downloadHref(backQrFilename(slug, "png"), dataUrl);
      setCopied("qr-png");
    } catch {
      onNote("The QR PNG could not be saved.");
    }
  };

  const downloadQrSvg = async () => {
    try {
      const svg = await backQrSvgMarkup(qrPayload);
      downloadTextFile(backQrFilename(slug, "svg"), svg, "image/svg+xml");
      setCopied("qr-svg");
    } catch {
      onNote("The QR SVG could not be saved.");
    }
  };

  const downloadCard = async () => {
    if (!cardRef.current) return;
    try {
      const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2 });
      const link = document.createElement("a");
      link.download = `${row.slug || "pitch"}-share.png`;
      link.href = dataUrl;
      link.click();
      setCopied("image");
    } catch {
      onNote("The share image could not be saved. Copy the link instead.");
    }
  };

  return (
    <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
      <h2 className="font-display text-2xl">Share kit</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
        <div ref={cardRef} className="overflow-hidden rounded-[20px] bg-[#F4F6F7] text-[#231F20]">
          {row.cover && <img src={row.cover} alt="" className="aspect-[16/9] w-full object-cover" />}
          <div className="p-4">
            {/* Dark mode paints this chip ink. The title needs the ink class so it remaps to off-white. */}
            <p className="font-display text-2xl leading-tight text-[#231F20]">{row.title}</p>
            <p className="mt-1 text-sm font-light text-[#231F20]/70">{shareKitBackingLine(backingOpen)}</p>
            <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[#231F20]/45">rhozeland.app</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2">
          {qrSrc ? (
            <img
              src={qrSrc}
              alt={shareKitQrAlt(backingOpen)}
              className="h-36 w-36 rounded-2xl bg-white ring-1 ring-[#231F20]/10"
            />
          ) : (
            <div className="h-36 w-36 rounded-2xl bg-white ring-1 ring-[#231F20]/10" aria-hidden="true" />
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadQrPng(); }}>{copied === "qr-png" ? "Saved PNG" : "Download PNG"}</Button>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadQrSvg(); }}>{copied === "qr-svg" ? "Saved SVG" : "Download SVG"}</Button>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("link", shareUrl); }}>{copied === "link" ? "Copied" : "Copy link"}</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("draft", announcement); }}>{copied === "draft" ? "Copied" : "Copy announcement"}</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadCard(); }}>{copied === "image" ? "Saved" : "Download image"}</Button>
      </div>
    </section>
  );
}

function QuestionInbox({ pitchId }: { pitchId: string }) {
  const questions = useQuery({
    queryKey: ["pitch-questions", pitchId],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("pitch-question", { body: { action: "list", pitchId } });
      if (error || !data?.questions) return [];
      return data.questions as { id: string; asker_email: string; question: string; door: string }[];
    },
  });
  const rows = questions.data ?? [];
  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <h2 className="font-display text-2xl">Questions</h2>
      {rows.length === 0 && <p className="mt-3 text-sm font-light text-[#231F20]/60">No questions yet.</p>}
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl bg-[#F4F6F7] px-4 py-3 text-sm">
            <p>{row.question}</p>
            <p className="mt-1 text-xs text-[#231F20]/50">{row.asker_email} · {row.door}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Clean no-access state. The public pitch page stays open. */
function StudioClosed({ signedIn, pitchId }: { signedIn: boolean; pitchId: string }) {
  return (
    <div className="mx-auto max-w-lg py-16 text-center text-[#231F20]">
      <h1 className="font-display text-3xl">Manage is closed</h1>
      <p className="mt-3 text-sm font-light text-[#231F20]/70">
        {signedIn ? "Only the people who run this project can open Manage." : "Sign in with the account that runs this project."}
      </p>
      <Link to={`/pitch/${pitchId}`} className="mt-6 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">Back to the pitch</Link>
    </div>
  );
}

export default ProjectStudioPage;
