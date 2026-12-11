/**
 * Calm shared states for the Rhozeland Backer pages: skeletons, an inline
 * notice with Retry, empty states, a not-found card, and a collapsed
 * Details row. Nothing here shows raw error text.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A project link that is not an id can never match a project. */
export function isProjectId(value?: string | null): value is string {
  return !!value && UUID_RE.test(value);
}

/** True on the first load, and again while a failed load is being retried. */
export function isBusy(query: { isLoading: boolean; isError: boolean; isFetching: boolean }): boolean {
  return query.isLoading || (query.isError && query.isFetching);
}

export function isAuthError(error: unknown): boolean {
  const source = (error ?? {}) as { message?: unknown; status?: unknown; code?: unknown };
  const message = typeof source.message === "string" ? source.message : "";
  return (
    source.status === 401 ||
    source.code === "PGRST301" ||
    /\b401\b|unauthori[sz]ed|jwt|not authenticated|sign in|signed out|missing authorization|invalid session/i.test(message)
  );
}

export const SIGNED_OUT_MESSAGE = "You're signed out. Sign in, then try again.";

/** A short sentence for the screen. The real error never reaches the page. */
export function plainError(error: unknown, fallback: string): string {
  return isAuthError(error) ? SIGNED_OUT_MESSAGE : fallback;
}

/** An error whose message was written for people and is safe to show. */
export class FriendlyError extends Error {}

export function actionError(error: unknown, fallback: string): string {
  if (error instanceof FriendlyError) return error.message;
  return plainError(error, fallback);
}

/** One toast slot for the whole desk, so messages replace each other. */
export const BACKER_TOAST = { id: "rhozeland-backer" } as const;

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export const Block = ({ className = "" }: { className?: string }) => (
  <div
    aria-hidden
    className={`animate-pulse rounded-xl bg-neutral-200/60 motion-reduce:animate-none ${className}`.trim()}
  />
);

export const BackerNotice = ({
  message,
  onRetry,
  retrying = false,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) => (
  <div
    role="status"
    className={`flex items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white/80 px-4 py-3 ${className}`.trim()}
  >
    <p className="text-sm text-neutral-700">{message}</p>
    {onRetry && (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 border-neutral-300 bg-white text-neutral-950 hover:bg-neutral-50 hover:text-neutral-950"
        disabled={retrying}
        onClick={onRetry}
      >
        Retry
      </Button>
    )}
  </div>
);

export const BackerEmpty = ({
  message,
  actionLabel,
  to,
  className = "",
}: {
  message: string;
  actionLabel: string;
  to: string;
  className?: string;
}) => (
  <div className={`rounded-3xl border border-white/80 bg-white/90 px-6 py-10 text-center shadow-sm ${className}`.trim()}>
    <p className="text-base text-neutral-700">{message}</p>
    <Button asChild className="mt-5">
      <Link to={to}>{actionLabel}</Link>
    </Button>
  </div>
);

export const BackerNotFound = () => (
  <div className="backer-card mt-6 rounded-3xl border border-white/80 bg-white/95 px-6 py-12 text-center shadow-sm">
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">RhozeOS</p>
    <h1 className="mt-3 font-display text-3xl">Project not found</h1>
    <p className="mx-auto mt-3 max-w-sm text-sm text-neutral-600">
      This link doesn't match a project you can see. It may be private or no longer available.
    </p>
    <Button asChild className="mt-6">
      <Link to="/backer">Back to Rhozeland Backer</Link>
    </Button>
  </div>
);

/** Collapsed by default. Token and SOL specifics live here, not in the headline. */
export const BackerDetails = ({
  label = "Details",
  children,
  className = "",
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) => (
  <details className={`group rounded-2xl border border-neutral-200 bg-white/70 ${className}`.trim()}>
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-neutral-700 [&::-webkit-details-marker]:hidden">
      {label}
      <ChevronDown className="h-4 w-4 text-neutral-400 transition-transform group-open:rotate-180" />
    </summary>
    <div className="space-y-5 border-t border-neutral-200 px-4 py-4">{children}</div>
  </details>
);

export const QuoteSkeleton = () => (
  <div className="rounded-2xl border border-neutral-200 bg-white p-4" aria-label="Loading live price">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-xl bg-neutral-50 px-3 py-3">
          <Block className="h-3 w-10" />
          <Block className="mt-2 h-6 w-24" />
        </div>
      ))}
    </div>
    <Block className="mt-4 h-3 w-40" />
  </div>
);

export const FeedSkeleton = () => (
  <ul className="mt-6 space-y-5" aria-label="Loading projects">
    {[0, 1, 2].map((item) => (
      <li key={item} className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-sm">
        <Block className="aspect-[16/10] w-full rounded-none" />
        <div className="space-y-2 px-5 py-4">
          <Block className="h-6 w-2/3" />
          <Block className="h-4 w-full" />
          <Block className="h-3 w-1/3" />
        </div>
      </li>
    ))}
  </ul>
);

export const DeskSkeleton = () => (
  <div className="mt-4 rounded-3xl border border-white/80 bg-white/95 p-5 shadow-sm sm:p-8" aria-label="Loading project">
    <Block className="h-3 w-40" />
    <Block className="mt-4 h-9 w-3/4" />
    <Block className="mt-3 h-4 w-full" />
    <Block className="mt-6 aspect-[16/10] w-full rounded-2xl" />
    <Block className="mt-8 h-4 w-16" />
    <Block className="mt-3 h-10 w-full" />
    <div className="mt-5">
      <QuoteSkeleton />
    </div>
    <Block className="mt-6 h-12 w-full rounded-2xl" />
  </div>
);

export const PitchSkeleton = () => (
  <div className="mt-6 overflow-hidden rounded-3xl border border-white/80 bg-white shadow-sm" aria-label="Loading pitch">
    <Block className="aspect-[16/10] w-full rounded-none" />
    <div className="space-y-4 p-6">
      <Block className="h-8 w-2/3" />
      <Block className="h-4 w-full" />
      <Block className="h-4 w-5/6" />
      <Block className="h-24 w-full rounded-2xl" />
      <Block className="h-10 w-full" />
    </div>
  </div>
);

export const SectionSkeleton = ({ lines = 3 }: { lines?: number }) => (
  <div className="space-y-3" aria-label="Loading">
    {Array.from({ length: lines }).map((_, index) => (
      <Block key={index} className={`h-4 ${index % 2 === 0 ? "w-2/3" : "w-1/2"}`} />
    ))}
  </div>
);
