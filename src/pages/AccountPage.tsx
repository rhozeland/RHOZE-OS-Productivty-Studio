/**
 * Account screen from the prototype: connected Rhozeland card, projects, files, rewards.
 * No token balances. Signed-out visitors go to sign-in.
 */
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { RzApp } from "@/components/rz/RzApp";
import { RzNav } from "@/components/rz/RzNav";
import { PRODUCT_NAME } from "@/lib/product-name";

type PitchCard = { id: string; title: string; cover: string | null; status: string; slug: string | null; imported_from: string | null };

/** Settings "Transferred projects" lists only pitches that came from rhozeland.com. */
export function transferredFromRhozeland(rows: PitchCard[]): PitchCard[] {
  // Owned house demos stay off this list. They were never transferred.
  return rows.filter((row) => row.imported_from === "rhozeland");
}
type FileRow = { id: string; name: string; kind: string; storage_path: string | null; pitch_id: string; pitch_title?: string };
type PointRow = { points: number; kind: string; created_at: string };

function db() {
  return supabase as unknown as { from: (table: string) => any };
}

function useAccountData(userId: string | undefined) {
  const enabled = !!userId;
  const pitches = useQuery({
    queryKey: ["account-pitches", userId],
    enabled,
    queryFn: async () => {
      // pitches.cover is the real column. cover_url does not exist and made this list look empty.
      const { data, error } = await db().from("pitches").select("id, title, cover, status, slug, imported_from").eq("creator_id", userId).order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      // House demos and other owned pitches stay off the transferred list.
      return transferredFromRhozeland((data ?? []) as PitchCard[]);
    },
  });
  const files = useQuery({
    queryKey: ["account-files", userId],
    enabled,
    queryFn: async () => {
      const { data, error } = await db().from("pitch_import_files").select("id, name, kind, storage_path, pitch_id").eq("user_id", userId);
      if (error) throw new Error(error.message);
      const files = (data ?? []) as FileRow[];
      const ids = [...new Set(files.map((file) => file.pitch_id))];
      if (!ids.length) return files;
      const pitches = await db().from("pitches").select("id, title").in("id", ids);
      const titles = new Map<string, string>((pitches.data ?? []).map((row: { id: string; title: string }) => [row.id, row.title]));
      return files.map((file) => ({ ...file, pitch_title: titles.get(file.pitch_id) ?? file.pitch_id }));
    },
  });
  const points = useQuery({
    queryKey: ["account-points", userId],
    enabled,
    queryFn: async () => {
      const { data } = await db().from("rhozeland_points_ledger").select("points, kind, created_at").eq("user_id", userId).order("created_at", { ascending: false });
      const rows = (data ?? []) as PointRow[];
      return { total: rows.reduce((sum, row) => sum + Number(row.points || 0), 0), rows };
    },
  });
  const walletHistory = useQuery({
    queryKey: ["account-wallet-history", userId],
    enabled,
    queryFn: async () => {
      const { data } = await db().from("crypto_claims").select("id, status, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
      return (data ?? []) as { id: string; status: string; created_at: string }[];
    },
  });
  const link = useQuery({
    queryKey: ["account-link", userId],
    enabled,
    queryFn: async () => {
      const { data } = await db().from("rhozeland_account_links").select("rhozeland_user_id").eq("user_id", userId).maybeSingle();
      return data as { rhozeland_user_id: string } | null;
    },
  });
  return { pitches, files, points, walletHistory, link };
}

export default function AccountPage() {
  const { user, loading } = useAuth();
  const data = useAccountData(user?.id);
  useEffect(() => { document.title = "Your account · Rhoze"; }, []);
  if (loading) return null;
  if (!user) return <Navigate to="/auth?redirect=/settings" replace />;
  return <AccountScreen data={data} />;
}

function AccountScreen({ data }: { data: ReturnType<typeof useAccountData> }) {
  const [manage, setManage] = useState(false);
  const [preview, setPreview] = useState<{ src: string; cap: string } | null>(null);
  return (
    <RzApp>
      <RzNav signedIn account />
      <main className="wrap">
        <AccountHead connected={!!data.link.data} manage={manage} onManage={() => setManage((v) => !v)} />
        <nav className="subnav l" style={{ ["--i" as string]: 2 }} aria-label="Account sections">
          <a href="#projects" aria-current="true">Projects</a>
          <a href="#files">Files</a>
          <a href="#rewards">Rewards</a>
        </nav>
        <AccountProjects projects={data.pitches.data ?? []} preview={preview} onPreview={setPreview} />
        <AccountFiles files={data.files.data ?? []} />
        <AccountRewards
          connected={!!data.link.data}
          total={data.points.data?.total ?? 0}
          rows={data.points.data?.rows ?? []}
          wallet={data.walletHistory.data ?? []}
        />
      </main>
      <AccountFooter />
    </RzApp>
  );
}

function AccountHead({ connected, manage, onManage }: { connected: boolean; manage: boolean; onManage: () => void }) {
  return (
    <section className="acc-head">
      <div className="acc-id l" style={{ ["--i" as string]: 0 }}>
        <p className="eyebrow">Your account</p>
        <h1 className="h1">Projects<br className="ph" /> and rewards</h1>
      </div>
      <div className="conn l" style={{ ["--i" as string]: 1 }}>
        <div className="conn-logos" aria-hidden="true">
          <span className="lg"><img src="/rz/rhozeland-mark-mono.png" alt="" /></span>
          <span className="lg-link"><i /></span>
          <span className="lg"><img src="/rz/rhozeland-mark-mono.png" alt="" /></span>
        </div>
        <div className="conn-text">
          <p className="conn-title">
            {connected && <span className="conn-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>}
            {connected ? "Connected to rhozeland.com" : "Not connected to rhozeland.com"}
          </p>
          <p className="small muted">{connected ? "Your Rhozeland projects and files show up here." : "Start from rhozeland.com to bring a finished project over."}</p>
        </div>
        <button className="quiet conn-manage" type="button" aria-expanded={manage} aria-controls="conn-more" onClick={onManage}>Manage connection</button>
        <div className="conn-more" id="conn-more" hidden={!manage}>
          <p className="small">Projects and files shared with this account appear here.</p>
          <a className="btn btn-outline btn-sm" href="https://rhozeland.com">Open Rhozeland account ↗</a>
        </div>
      </div>
    </section>
  );
}

function AccountProjects({ projects, preview, onPreview }: {
  projects: PitchCard[];
  preview: { src: string; cap: string } | null;
  onPreview: (next: { src: string; cap: string } | null) => void;
}) {
  return (
    <section className="acc-sec" id="projects">
      <div className="sec-title r"><h2 className="h2">Transferred projects</h2><p className="small muted">Transferred from rhozeland.com</p></div>
      {projects.length === 0 ? <p className="muted" style={{ marginTop: 24 }}>No transferred projects yet.</p> : (
        <div className="proj-grid">
          {projects.map((project, i) => <ProjectCard key={project.id} project={project} index={i} onPreview={onPreview} />)}
        </div>
      )}
      {preview && (
        <figure className="preview" id="preview">
          <div className="media"><img src={preview.src} alt="" /></div>
          <figcaption><span className="small muted pv-cap">{preview.cap}</span><button className="quiet" type="button" onClick={() => onPreview(null)}>Close</button></figcaption>
        </figure>
      )}
    </section>
  );
}

function ProjectCard({ project, index, onPreview }: { project: PitchCard; index: number; onPreview: (next: { src: string; cap: string }) => void }) {
  const live = project.status === "live";
  return (
    <article className="proj r" style={{ ["--i" as string]: index }}>
      <button className="proj-media media slot-btn" type="button" onClick={() => project.cover && onPreview({ src: project.cover, cap: project.title })}>
        {project.cover ? <img src={project.cover} alt="" /> : null}
      </button>
      <div className="proj-meta"><h3 className="h3">{project.title}</h3><p className="small muted">{project.status}</p></div>
      <div className="proj-foot">
        <span className={`status${live ? " status-done" : ""}`}><i />{live ? "Live" : "In review"}</span>
        <Link className="quiet" to={`/pitch/${project.slug || project.id}`}>Open ↗</Link>
      </div>
    </article>
  );
}

function FileOpen({ path }: { path: string }) {
  const [href, setHref] = useState("");
  useEffect(() => {
    let live = true;
    // Copied files live in a private bucket, so the owner needs a short signed link.
    void supabase.storage.from("rhozeland-imports").createSignedUrl(path, 600).then(({ data }) => {
      if (live && data?.signedUrl) setHref(data.signedUrl);
    });
    return () => { live = false; };
  }, [path]);
  if (!href) return <span className="small muted">Preparing file</span>;
  return <a className="quiet" href={href}>Open ↗</a>;
}

function AccountFiles({ files }: { files: FileRow[] }) {
  return (
    <section className="acc-sec" id="files">
      <div className="sec-title r"><h2 className="h2">Transferred files</h2><p className="small muted">Transferred from rhozeland.com</p></div>
      <div className="files r" role="table" aria-label="Transferred files">
        <div className="frow fhead small muted" role="row"><span>Name</span><span>Project</span><span>Type</span><span className="fa">Access</span></div>
        {files.length === 0 && <p className="muted" style={{ padding: "24px 0" }}>No transferred files yet.</p>}
        {files.map((file) => (
          <div className="frow" role="row" key={file.id}>
            <span className="fname">{file.name}</span>
            <span className="muted">{file.pitch_title || file.pitch_id}</span>
            <span className="muted">{file.kind}</span>
            <span className="fa">{file.storage_path ? <FileOpen path={file.storage_path} /> : <span className="small muted">Open on rhozeland.com</span>}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function AccountRewards({ connected, total, rows, wallet }: {
  connected: boolean;
  total: number;
  rows: PointRow[];
  wallet: { id: string; status: string }[];
}) {
  return (
    <section className="acc-sec rewards" id="rewards">
      <div className="sec-title r"><h2 className="h2">Rewards</h2><p className="muted">Rhoze points have no cash value. Earn them by taking part.</p></div>
      <div className="rw-grid">
        <div className="rw-points r">
          <p className="label muted">Rhoze points</p>
          <p className="rw-empty">{total > 0 ? `${total} points` : "No points yet"}</p>
          <p className="small muted">Points appear here once you earn them. They cannot be withdrawn or spent.</p>
          {connected && <p className="small muted">From rhozeland.com</p>}
        </div>
        <div className="rw-perks r" style={{ ["--i" as string]: 1 }}>
          <h3 className="h3">Your perks</h3>
          <div className="perk-empty"><p className="muted">Your earned perks will appear here.</p></div>
        </div>
      </div>
      <EarnRows />
      <h3 className="h3 rw-sub r">Points history</h3>
      <PointsHistory rows={rows} wallet={wallet} />
      <p className="small muted" style={{ marginTop: 24 }}><Link className="quiet" to="/settings/manage">Account settings</Link></p>
    </section>
  );
}

function EarnRows() {
  return (
    <>
      <h3 className="h3 rw-sub r">Ways to earn</h3>
      <div className="earn">
        <div className="earn-row r"><span className="earn-n">01</span><b>Publish a finished project</b><span className="muted">Bring a delivered rhozeland.com project to Rhoze.</span><a className="btn btn-outline btn-sm" href="https://rhozeland.com">Open Rhozeland</a></div>
        <div className="earn-row r" style={{ ["--i" as string]: 1 }}><span className="earn-n">02</span><b>Attend an event</b><span className="muted">Check in at a Rhozeland event.</span><Link className="btn btn-outline btn-sm" to="/home#event">Event waitlist</Link></div>
        <div className="earn-row r" style={{ ["--i" as string]: 2 }}><span className="earn-n">03</span><b>Follow the work</b><span className="muted">Follow a project and read updates. Points are not paid for backing.</span><Link className="btn btn-outline btn-sm" to="/pitch?view=grid">Browse projects</Link></div>
      </div>
    </>
  );
}

function PointsHistory({ rows, wallet }: { rows: PointRow[]; wallet: { id: string; status: string }[] }) {
  const empty = rows.length === 0 && wallet.length === 0;
  return (
    <div className="hist r">
      {empty && <p className="muted">Your activity will appear here.</p>}
      {rows.map((row) => <p key={`${row.created_at}-${row.kind}`}>{row.kind} · {row.points} points</p>)}
      {wallet.map((row) => <p key={row.id} className="small muted">Past wallet request · {row.status} · kept in history</p>)}
    </div>
  );
}

function AccountFooter() {
  return (
    <footer className="footer"><div className="wrap">
      <Link className="brand" to="/home"><img src="/rz/rhozeland-mark-mono.png" alt="" /><span>{PRODUCT_NAME}</span></Link>
      <div className="links"><Link to="/pitch?view=grid">Projects</Link><Link to="/settings">Account</Link><a href="https://rhozeland.com">Rhozeland</a></div>
    </div></footer>
  );
}
