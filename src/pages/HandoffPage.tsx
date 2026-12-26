/**
 * Lands a rhozeland.com handoff on the same person's RhozeOS account,
 * then opens the draft so they can publish it.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { finishHandoff, prepareHandoff } from "@/lib/rhozeland-publish";

function handoffError(err: unknown) {
  return err instanceof Error ? err.message : "The handoff did not finish.";
}

function useHandoffArrival() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    let live = true;
    const token = params.get("token") || "";
    const fail = (err: unknown) => { if (live) setError(handoffError(err)); };
    if (!user) {
      prepareHandoff(token).then((snapshot) => {
        if (!live) return;
        if (!snapshot) setError("Open this project from rhozeland.com so your account can come with it.");
        else navigate(`/auth?redirect=${encodeURIComponent("/handoff")}`, { replace: true });
      }).catch(fail);
      return () => { live = false; };
    }
    finishHandoff(token, user.email, user.id).then((id) => {
      if (live) navigate(`/pitch/${id}?publish=1`, { replace: true });
    }).catch(fail);
    return () => { live = false; };
  }, [loading, user, params, navigate]);

  return error;
}

export default function HandoffPage() {
  const error = useHandoffArrival();
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/50">From rhozeland.com</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Publish on your account</h1>
      {error ? <p className="mt-4 text-sm" role="alert">{error}</p> : <p className="mt-4 text-sm font-light">Opening the draft for the account that sent this project.</p>}
    </main>
  );
}
