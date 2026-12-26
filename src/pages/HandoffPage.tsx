/**
 * Lands a rhozeland.com handoff on the same person's RhozeOS account,
 * then opens the draft so they can publish it.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { beginHandoffArrival } from "@/lib/rhozeland-arrive";

function handoffToken(params: URLSearchParams) {
  const token = params.get("token");
  if (token) return token;
  return "";
}

function useHandoffArrival() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    return beginHandoffArrival({
      token: handoffToken(params),
      user,
      navigate,
      onError: setError,
    });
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
