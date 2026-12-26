/**
 * Lands a rhozeland.com handoff on the same person's RhozeOS account,
 * then opens the draft so they can publish it.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { exportHandoff, openPublishDraft, readStashedSnapshot, sameAccount, stashSnapshot } from "@/lib/rhozeland-publish";

export default function HandoffPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    let live = true;
    (async () => {
      try {
        const token = params.get("token") || "";
        let snapshot = readStashedSnapshot();
        if (token) {
          snapshot = await exportHandoff(token);
          stashSnapshot(snapshot);
          history.replaceState(null, "", "/handoff");
        }
        if (!snapshot) throw new Error("Open this project from rhozeland.com so your account can come with it.");
        if (!user) {
          navigate(`/auth?redirect=${encodeURIComponent("/handoff")}`, { replace: true });
          return;
        }
        if (!sameAccount(snapshot, user.email)) {
          const email = snapshot.account?.email || "the same email";
          throw new Error(`Sign in to RhozeOS with ${email} to publish this project on your account.`);
        }
        const id = await openPublishDraft(user.id, snapshot);
        if (live) navigate(`/pitch/${id}?publish=1`, { replace: true });
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : "The handoff did not finish.");
      }
    })();
    return () => { live = false; };
  }, [loading, user, params, navigate]);

  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/50">From rhozeland.com</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Publish on your account</h1>
      {error ? <p className="mt-4 text-sm" role="alert">{error}</p> : <p className="mt-4 text-sm font-light">Opening the draft for the account that sent this project.</p>}
    </main>
  );
}
