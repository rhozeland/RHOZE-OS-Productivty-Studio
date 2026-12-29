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
import { RzApp } from "@/components/rz/RzApp";
import { RzNav } from "@/components/rz/RzNav";

type ReceiveResult = { ok?: boolean; pitch_id?: string; title?: string; summary?: string; cover?: string | null; message?: string; error?: string };

export default function HandoffPage() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const demo = params.get("demo") === "1";
  const token = params.get("token") ?? "";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<ReceiveResult | null>(demo ? { title: HANDOFF_DEMO.title, summary: HANDOFF_DEMO.summary, cover: HANDOFF_DEMO.cover } : null);
  const [title, setTitle] = useState(HANDOFF_DEMO.title);
  const [summary, setSummary] = useState(HANDOFF_DEMO.summary);
  const [story, setStory] = useState("");

  useEffect(() => {
    if (demo || loading) return;
    if (!token) {
      setError("Open this project from rhozeland.com so your account can come with it.");
      return;
    }
    if (!user) return;
    let live = true;
    setBusy(true);
    invokeEdge<ReceiveResult>("receive-rhozeland-handoff", { token })
      .then((result) => {
        if (!live) return;
        setDraft(result);
        setTitle(result.title ?? "");
        setSummary(result.summary ?? "");
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : "The handoff did not finish.");
      })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [demo, loading, token, user]);

  const publish = async () => {
    if (demo) return;
    if (!draft?.pitch_id) return;
    setBusy(true);
    try {
      const result = await invokeEdge<{ pitch_path?: string }>("publish-rhozeland-handoff", {
        pitch_id: draft.pitch_id,
        title,
        summary,
        story,
      });
      navigate(result.pitch_path ?? `/pitch/${draft.pitch_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The pitch did not publish.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <RzApp>
      <RzNav signedIn={!!user} />
      <main className="wrap page-pad">
        <p className="eyebrow">From rhozeland.com</p>
        <h1 className="h1" style={{ marginTop: 16 }}>Bring this project to Rhoze</h1>
        {demo && <p className="muted" style={{ marginTop: 12 }}>Preview. Nothing is saved or published.</p>}
        {!demo && !user && !loading && (
          <div className="token-card" style={{ marginTop: 24 }}>
            <p>Sign in with the same email you use on rhozeland.com. This link stays unused until then.</p>
            <Link className="btn btn-ink" style={{ marginTop: 16 }} to={`/auth?redirect=${encodeURIComponent(`/handoff?token=${token}`)}`}>Sign in</Link>
          </div>
        )}
        {error && <p role="alert" style={{ marginTop: 16 }}>{error}</p>}
        {busy && <p className="muted" style={{ marginTop: 16 }}>Checking the link.</p>}
        {draft && (user || demo) && (
          <div className="token-grid" style={{ marginTop: 32 }}>
            <div className="token-card">
              {draft.cover && <img src={draft.cover} alt="" style={{ width: "100%", borderRadius: 20, marginBottom: 16 }} />}
              <h2 className="h3">{draft.title}</h2>
              <p className="muted" style={{ marginTop: 8 }}>{draft.summary}</p>
              {demo && (
                <ul style={{ marginTop: 16 }}>
                  {HANDOFF_DEMO.files.map((file) => <li key={file.name}>{file.name} · {file.kind}</li>)}
                </ul>
              )}
            </div>
            <div className="token-card">
              <h2 className="h3">Finish your pitch</h2>
              <label className="small" htmlFor="handoff-title">Title</label>
              <input id="handoff-title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ display: "block", width: "100%", height: 48, margin: "8px 0 16px", borderRadius: 12, border: "1px solid rgb(35 31 32/.22)", padding: "0 12px" }} />
              <label className="small" htmlFor="handoff-summary">Summary</label>
              <textarea id="handoff-summary" value={summary} onChange={(e) => setSummary(e.target.value)} style={{ display: "block", width: "100%", minHeight: 96, margin: "8px 0 16px", borderRadius: 12, border: "1px solid rgb(35 31 32/.22)", padding: 12 }} />
              <p className="small muted">Backing opens soon. This imported pitch does not take payment.</p>
              {!demo && <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void publish()} style={{ marginTop: 16 }}>Publish</button>}
            </div>
          </div>
        )}
      </main>
    </RzApp>
  );
}
