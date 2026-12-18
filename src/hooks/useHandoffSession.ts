/**
 * Loads a Distribute link, or the demo packet, and keeps the publish form in sync.
 * Each effect does one job so the page component stays a layout.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { DEMO_SNAPSHOT, handoffErrorCopy } from "@/lib/handoff-demo";
import {
  isHandoffCallError,
  loadHandoffImport,
  publishHandoff,
  receiveHandoffToken,
  type HandoffBundle,
  type HandoffCallError,
} from "@/lib/handoff-client";
import { validatePublish } from "@/lib/handoff-contract";

export type TierDraft = { name: string; priceCad: string; perks: string };

const emptyTier = (): TierDraft => ({ name: "", priceCad: "", perks: "" });

function demoBundle(): HandoffBundle {
  return {
    importId: "demo",
    projectId: null,
    status: "ready",
    pitchUrl: null,
    snapshot: DEMO_SNAPSHOT,
  };
}

type ExchangeInput = {
  demo: boolean;
  authLoading: boolean;
  token: string;
  importId: string;
  user: { id: string } | null;
  navigate: (path: string, options: { replace: boolean }) => void;
  setBundle: (bundle: HandoffBundle) => void;
  setPhase: (phase: "loading" | "review" | "error") => void;
  setCallError: (error: HandoffCallError) => void;
};

function runExchange(input: ExchangeInput) {
  if (input.demo) {
    input.setBundle(demoBundle());
    input.setPhase("review");
    return;
  }
  if (input.authLoading) return;
  if (!input.token && !input.importId) {
    input.setCallError({ code: "missing" });
    input.setPhase("error");
    return;
  }
  if (!input.user) {
    input.setPhase("error");
    input.setCallError({ code: "sign_in_required" });
    return;
  }
  if (!input.token || input.importId) return;
  return exchangeToken(input.token, input.navigate, input.setPhase, input.setCallError);
}

export function useHandoffSession() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const demo = params.get("demo") === "1";
  const token = params.get("token") || "";
  const importId = params.get("import") || "";
  const [phase, setPhase] = useState<"loading" | "review" | "error">(initialPhase(demo, importId, token));
  const [callError, setCallError] = useState<HandoffCallError | null>(initialError(demo, importId, token));
  const [bundle, setBundle] = useState<HandoffBundle | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedPath, setPublishedPath] = useState<string | null>(null);
  const [goalCad, setGoalCad] = useState("");
  const [deadline, setDeadline] = useState("");
  const [backersGet, setBackersGet] = useState("");
  const [tiers, setTiers] = useState<TierDraft[]>([emptyTier()]);
  const [tokenize, setTokenize] = useState(false);
  const [coinMint, setCoinMint] = useState("");
  const [ticker, setTicker] = useState("");
  const seededImport = useRef<string | null>(null);

  const saved = useQuery({
    queryKey: ["handoff-import", importId],
    enabled: !demo && !!importId && !!user,
    queryFn: () => loadHandoffImport(importId),
  });

  useEffect(() => {
    return runExchange({ demo, authLoading, token, importId, user, navigate, setBundle, setPhase, setCallError });
  }, [authLoading, demo, importId, navigate, token, user]);

  useEffect(() => {
    showSavedImport(demo, importId, saved, setBundle, setPublishedPath, setPhase, setCallError);
    // The query fields are listed on purpose. `saved` itself is a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, importId, saved.data, saved.isError, saved.isSuccess]);

  useEffect(() => {
    seedPitchForm(bundle, seededImport, setGoalCad, setDeadline, setBackersGet);
  }, [bundle]);

  const onPublish = () => publishDraft({
    demo, bundle, goalCad, deadline, backersGet, tiers, tokenize, coinMint, ticker,
    setPublishing, setPublishedPath, queryClient,
  });

  return {
    demo, token, phase, callError, bundle, publishing, publishedPath,
    goalCad, setGoalCad, deadline, setDeadline, backersGet, setBackersGet,
    tiers, setTiers, tokenize, setTokenize, coinMint, setCoinMint, ticker, setTicker,
    authLoading, savedLoading: saved.isLoading, onPublish,
    signInHref: signInHref(token),
  };
}

function initialPhase(demo: boolean, importId: string, token: string): "loading" | "error" {
  if (demo) return "loading";
  if (importId) return "loading";
  if (token) return "loading";
  return "error";
}

function initialError(demo: boolean, importId: string, token: string): HandoffCallError | null {
  if (demo) return null;
  if (importId) return null;
  if (token) return null;
  return { code: "missing" };
}

function signInHref(token: string) {
  const next = token ? `/handoff?token=${token}` : "/handoff?demo=1";
  return `/auth?redirect=${encodeURIComponent(next)}`;
}

function exchangeToken(
  token: string,
  navigate: (path: string, options: { replace: boolean }) => void,
  setPhase: (phase: "loading" | "error") => void,
  setCallError: (error: HandoffCallError) => void,
) {
  let cancelled = false;
  setPhase("loading");
  receiveHandoffToken(token)
    .then((result) => {
      if (cancelled) return;
      navigate(`/handoff?import=${result.importId}`, { replace: true });
    })
    .catch((error: unknown) => {
      if (cancelled) return;
      setCallError(isHandoffCallError(error) ? error : { code: "import_failed" });
      setPhase("error");
    });
  return () => {
    cancelled = true;
  };
}

function showSavedImport(
  demo: boolean,
  importId: string,
  saved: { isError: boolean; isSuccess: boolean; data?: HandoffBundle | null },
  setBundle: (bundle: HandoffBundle) => void,
  setPublishedPath: (path: string | null) => void,
  setPhase: (phase: "review" | "error") => void,
  setCallError: (error: HandoffCallError) => void,
) {
  if (!importId) return;
  if (demo) return;
  if (saved.isError) {
    setCallError({ code: "import_failed" });
    setPhase("error");
    return;
  }
  if (saved.isSuccess && !saved.data) {
    setCallError({ code: "missing" });
    setPhase("error");
    return;
  }
  if (!saved.data) return;
  setBundle(saved.data);
  setPublishedPath(saved.data.status === "published" ? `/pitch/${saved.data.projectId}` : null);
  setPhase("review");
}

function seedPitchForm(
  bundle: HandoffBundle | null,
  seededImport: { current: string | null },
  setGoalCad: (value: string) => void,
  setDeadline: (value: string) => void,
  setBackersGet: (value: string) => void,
) {
  if (!bundle) return;
  if (seededImport.current === bundle.importId) return;
  seededImport.current = bundle.importId;
  const pitch = bundle.snapshot.pitch;
  setGoalCad(pitch.goal_cad != null ? String(pitch.goal_cad) : "");
  setDeadline(pitch.deadline_at ? pitch.deadline_at.slice(0, 10) : "");
  setBackersGet(pitch.backers_get || "");
}

function publishDraft(input: {
  demo: boolean;
  bundle: HandoffBundle | null;
  goalCad: string;
  deadline: string;
  backersGet: string;
  tiers: TierDraft[];
  tokenize: boolean;
  coinMint: string;
  ticker: string;
  setPublishing: (value: boolean) => void;
  setPublishedPath: (value: string) => void;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const parsed = validatePublish(input);
  if (parsed.ok === false) {
    toast.error(parsed.message);
    return;
  }
  if (input.demo) {
    input.setPublishedPath("/handoff?demo=1");
    toast.success("Preview published on this screen. Nothing was saved.");
    return;
  }
  if (!input.bundle?.importId) return;
  void savePublish(input.bundle.importId, parsed.value, input);
}

async function savePublish(
  importId: string,
  value: Parameters<typeof publishHandoff>[1],
  input: {
    setPublishing: (value: boolean) => void;
    setPublishedPath: (value: string) => void;
    queryClient: ReturnType<typeof useQueryClient>;
  },
) {
  input.setPublishing(true);
  try {
    const result = await publishHandoff(importId, value);
    input.setPublishedPath(result.pitchPath);
    await input.queryClient.invalidateQueries({ queryKey: ["handoff-import", importId] });
    await input.queryClient.invalidateQueries({ queryKey: ["rhozeland-link"] });
    toast.success("Project is live on rhozeland.app");
  } catch (error) {
    const code = isHandoffCallError(error) ? error : { code: "publish_failed" };
    toast.error(code.message || handoffErrorCopy(code.code).body);
  } finally {
    input.setPublishing(false);
  }
}
