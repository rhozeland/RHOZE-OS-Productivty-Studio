/**
 * Lands a rhozeland.com signed link.
 * A signed-out visitor is asked to sign in. The token is not spent until then.
 * ?demo=1 walks the screens with a sample project and writes nothing.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { invokeEdge } from "@/lib/backer-api";
import { HANDOFF_DEMO } from "@/lib/handoff-demo";
import { handoffHeading, handoffReviewLinks } from "@/lib/handoff-review";
import { RzApp } from "@/components/rz/RzApp";
import { RzNav } from "@/components/rz/RzNav";

type ReceiveResult = {
  ok?: boolean;
  pitch_id?: string;
  reused?: boolean;
  title?: string;
  summary?: string;
  cover?: string | null;
  video?: string | null;
  milestones?: { title?: string }[];
  roles?: { display_name?: string; role?: string }[];
  files?: { name?: string; kind?: string }[];
  message?: string;
  error?: string;
};

export default function HandoffPage() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const demo = params.get("demo") === "1";
  const token = params.get("token") ?? "";
  const session = useHandoffSession({ demo, token, userId: user?.id, loading });
  return (
    <RzApp>
      <RzNav signedIn={!!user} />
      <main className="wrap page-pad">
        <p className="eyebrow">From rhozeland.com</p>
        <h1 className="h1" style={{ marginTop: 16 }}>{handoffHeading(session.draft?.reused)}</h1>
        {demo && <p className="muted" style={{ marginTop: 12 }}>Preview. Nothing is saved or published.</p>}
        <HandoffGate show={!demo && !user && !loading} token={token} />
        {session.error && <p role="alert" style={{ marginTop: 16 }}>{session.error}</p>}
        {session.busy && <p className="muted" style={{ marginTop: 16 }}>Checking the link.</p>}
        {session.draft && (user || demo) && <HandoffReview demo={demo} session={session} />}
      </main>
    </RzApp>
  );
}

function useHandoffSession({ demo, token, userId, loading }: { demo: boolean; token: string; userId?: string; loading: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<ReceiveResult | null>(demo ? demoDraft() : null);
  const [title, setTitle] = useState(HANDOFF_DEMO.title);
  const [summary, setSummary] = useState(HANDOFF_DEMO.summary);
  const [story, setStory] = useState("");

  useEffect(() => {
    if (demo || loading) return;
    if (!token) { setError("Open this project from rhozeland.com so your account can come with it."); return; }
    if (!userId) return;
    return receiveHandoff(token, { setBusy, setDraft, setTitle, setSummary, setError });
  }, [demo, loading, token, userId]);

  return { error, busy, draft, title, summary, story, setTitle, setSummary, setStory, setError, setBusy };
}

function demoDraft(): ReceiveResult {
  return { title: HANDOFF_DEMO.title, summary: HANDOFF_DEMO.summary, cover: HANDOFF_DEMO.cover };
}

function receiveHandoff(token: string, set: {
  setBusy: (value: boolean) => void;
  setDraft: (value: ReceiveResult) => void;
  setTitle: (value: string) => void;
  setSummary: (value: string) => void;
  setError: (value: string) => void;
}) {
  let live = true;
  set.setBusy(true);
  invokeEdge<ReceiveResult>("receive-rhozeland-handoff", { token })
    .then((result) => {
      if (!live) return;
      set.setDraft(result);
      set.setTitle(result.title ?? "");
      set.setSummary(result.summary ?? "");
    })
    .catch((err: unknown) => {
      if (live) set.setError(err instanceof Error ? err.message : "The handoff did not finish.");
    })
    .finally(() => { if (live) set.setBusy(false); });
  return () => { live = false; };
}

function HandoffGate({ show, token }: { show: boolean; token: string }) {
  if (!show) return null;
  return (
    <div className="token-card" style={{ marginTop: 24 }}>
      <p>Sign in with the same email you use on rhozeland.com. This link stays unused until then.</p>
      <Link className="btn btn-ink" style={{ marginTop: 16 }} to={`/auth?redirect=${encodeURIComponent(`/handoff?token=${token}`)}`}>Sign in</Link>
    </div>
  );
}

function HandoffReview({ demo, session }: { demo: boolean; session: ReturnType<typeof useHandoffSession> }) {
  const draft = session.draft!;
  return (
    <div className="token-grid" style={{ marginTop: 32 }}>
      <ArrivedCard draft={draft} demo={demo} />
      <FinishCard demo={demo} session={session} />
    </div>
  );
}

function ArrivedMedia({ draft }: { draft: ReceiveResult }) {
  const frame = { width: "100%", borderRadius: 20, marginBottom: 16 } as const;
  if (draft.video) return <video src={draft.video} poster={draft.cover ?? undefined} controls style={frame} />;
  if (draft.cover) return <img src={draft.cover} alt="" style={frame} />;
  return null;
}

function ArrivedList({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <ul style={{ marginTop: 16 }}>{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

function ArrivedCard({ draft, demo }: { draft: ReceiveResult; demo: boolean }) {
  const miles = demo ? [] : (draft.milestones ?? []).map((item) => item.title ?? "Milestone");
  const roles = (draft.roles ?? []).map((item) => `${item.display_name} · ${item.role}`);
  const files = (demo ? HANDOFF_DEMO.files : draft.files ?? []).map((file) => `${file.name} · ${file.kind}`);
  return (
    <div className="token-card">
      <ArrivedMedia draft={draft} />
      <h2 className="h3">{draft.title}</h2>
      {/* Show the creator's original description until they edit the summary field. */}
      <p className="muted" style={{ marginTop: 8 }}>{draft.summary}</p>
      <ArrivedList items={miles} />
      <ArrivedList items={roles} />
      <ArrivedList items={files} />
    </div>
  );
}

function FinishCard({ demo, session }: { demo: boolean; session: ReturnType<typeof useHandoffSession> }) {
  const pitchId = session.draft?.pitch_id ?? "";
  if (session.draft?.reused && pitchId) return <RefillCard pitchId={pitchId} />;
  return <FirstImportCard demo={demo} session={session} pitchId={pitchId} />;
}

function RefillCard({ pitchId }: { pitchId: string }) {
  const links = handoffReviewLinks(pitchId);
  return (
    <div className="token-card">
      <h2 className="h3">Draft updated</h2>
      <p className="small muted">The existing draft was refilled from rhozeland.com. It is still a draft. Backing stays closed until you set a goal and open it.</p>
      <Link className="btn btn-primary" style={{ marginTop: 16 }} to={links.draft}>Open draft</Link>
      <Link className="btn btn-outline" style={{ marginTop: 12 }} to={links.manage}>Review in Manage</Link>
    </div>
  );
}

function FirstImportCard({ demo, session, pitchId }: { demo: boolean; session: ReturnType<typeof useHandoffSession>; pitchId: string }) {
  const navigate = useNavigate();
  const publish = () => publishDraft({ demo, session, navigate });
  const links = pitchId ? handoffReviewLinks(pitchId) : null;
  return (
    <div className="token-card">
      <h2 className="h3">Finish your pitch</h2>
      <label className="small" htmlFor="handoff-title">Title</label>
      <input id="handoff-title" value={session.title} onChange={(e) => session.setTitle(e.target.value)} style={fieldStyle} />
      <label className="small" htmlFor="handoff-summary">Summary</label>
      <textarea id="handoff-summary" value={session.summary} onChange={(e) => session.setSummary(e.target.value)} style={{ ...fieldStyle, minHeight: 96, height: "auto", padding: 12 }} />
      <p className="small muted">Backing stays closed until you set a goal and open it. This imported pitch does not take payment.</p>
      {links && <Link className="btn btn-primary" style={{ marginTop: 16 }} to={links.draft}>Open draft</Link>}
      {!demo && <button className="btn btn-outline" type="button" disabled={session.busy} onClick={() => void publish()} style={{ marginTop: 12 }}>Publish showcase</button>}
    </div>
  );
}

const fieldStyle = { display: "block", width: "100%", height: 48, margin: "8px 0 16px", borderRadius: 12, border: "1px solid rgb(35 31 32/.22)", padding: "0 12px" } as const;

async function publishDraft({ demo, session, navigate }: {
  demo: boolean;
  session: ReturnType<typeof useHandoffSession>;
  navigate: (path: string) => void;
}) {
  if (demo || !session.draft?.pitch_id) return;
  session.setBusy(true);
  try {
    const result = await invokeEdge<{ pitch_path?: string }>("publish-rhozeland-handoff", {
      pitch_id: session.draft.pitch_id,
      title: session.title,
      summary: session.summary,
      story: session.story,
    });
    navigate(result.pitch_path ?? `/pitch/${session.draft.pitch_id}`);
  } catch (err) {
    session.setError(err instanceof Error ? err.message : "The pitch did not publish.");
  } finally {
    session.setBusy(false);
  }
}
