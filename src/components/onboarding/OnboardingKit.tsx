/**
 * Shared pieces for the account onboarding wizards, matching the Creator and
 * Supporter flows: ambient background, top progress line, back/close buttons,
 * the glass step card, chip pickers, verification and the dashboard intro.
 */
import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, Check, Clock, FileText, Loader2, ShieldAlert, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import {
  MAX_VERIFICATION_DOCS,
  VERIFICATION_LABELS,
  canSubmitVerification,
  documentName,
  type VerificationStatus,
} from "@/lib/account-onboarding";

export const OnboardingShell = ({ step, totalSteps, onBack, onClose, children }: {
  step: number;
  totalSteps: number;
  onBack?: () => void;
  onClose?: () => void;
  children: ReactNode;
}) => (
  <div className="fixed inset-0 z-50 bg-background overflow-y-auto">
    <div
      className="pointer-events-none fixed inset-0 animated-gradient"
      style={{
        background: `linear-gradient(135deg, hsl(280 65% 72% / 0.2) 0%, hsl(320 65% 62% / 0.15) 25%, hsl(30 75% 62% / 0.14) 50%, hsl(175 55% 52% / 0.12) 75%, hsl(280 65% 72% / 0.2) 100%)`,
        backgroundSize: "300% 300%",
      }}
    />
    <div
      className="fixed top-0 left-0 right-0 z-50 h-1 bg-muted/40"
      role="progressbar"
      aria-label="Onboarding progress"
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-valuenow={step + 1}
    >
      <motion.div
        className="h-full bg-gradient-to-r from-primary via-fuchsia-500 to-amber-500"
        initial={false}
        animate={{ width: `${((step + 1) / totalSteps) * 100}%` }}
        transition={spring}
      />
    </div>
    {onBack && step > 0 && (
      <button
        onClick={onBack}
        aria-label="Back"
        className="fixed top-4 left-4 z-50 rounded-full p-2 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
    )}
    {onClose && (
      <button
        onClick={onClose}
        aria-label="Close"
        className="fixed top-4 right-4 z-50 rounded-full p-2 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
      >
        <X className="w-5 h-5" />
      </button>
    )}
    <div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl">{children}</div>
    </div>
  </div>
);

export const StepCard = ({ id, step, totalSteps, eyebrow, title, subtitle, children }: {
  id: string;
  step: number;
  totalSteps: number;
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) => {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      key={id}
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -16 }}
      transition={spring}
      className="rounded-3xl border border-border/60 bg-card/80 backdrop-blur-xl shadow-xl p-6 sm:p-8"
    >
      <p className="text-center text-[11px] font-medium uppercase tracking-[0.25em] text-muted-foreground mb-3">
        Step {step + 1} of {totalSteps} · {eyebrow}
      </p>
      <h2 className="text-center font-display text-2xl sm:text-3xl font-bold text-foreground mb-2 leading-tight">{title}</h2>
      {subtitle && <p className="text-center text-sm text-muted-foreground mb-6 max-w-md mx-auto">{subtitle}</p>}
      <div className={cn(!subtitle && "mt-6")}>{children}</div>
    </motion.div>
  );
};

export const FieldError = ({ id, message }: { id?: string; message?: string }) =>
  message ? <p id={id} role="alert" className="text-[11px] text-rose-500 font-medium">{message}</p> : null;

export const ChipGroup = ({ label, options, selected, onChange, max, single, error }: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  max?: number;
  single?: boolean;
  error?: string;
}) => {
  const toggle = (option: string) => {
    if (single) return onChange(selected.includes(option) ? [] : [option]);
    if (selected.includes(option)) return onChange(selected.filter((item) => item !== option));
    if (max && selected.length >= max) return;
    onChange([...selected, option]);
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(option)}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium border transition-all",
                active
                  ? "bg-foreground text-background border-foreground shadow-sm"
                  : "bg-background/60 text-foreground border-border hover:bg-background",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
      <FieldError message={error} />
    </div>
  );
};

export const PhotoPicker = ({ label, url, uploading, onFile, onRemove, square }: {
  label: string;
  url: string;
  uploading: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
  square?: boolean;
}) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={`Upload ${label.toLowerCase()}`}
        className={cn(
          "relative w-24 h-24 border-2 border-dashed border-border hover:border-primary/60 bg-muted/40 overflow-hidden flex items-center justify-center transition-colors",
          square ? "rounded-2xl" : "rounded-full",
        )}
      >
        {url ? <img src={url} alt="" className="w-full h-full object-cover" />
          : uploading ? <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          : <Camera className="w-7 h-7 text-muted-foreground" />}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <p className="text-xs text-muted-foreground mt-2">{url ? "Tap to change" : `Add a ${label.toLowerCase()} (optional)`}</p>
      {url && (
        <button type="button" onClick={onRemove} className="text-[11px] text-muted-foreground hover:text-foreground mt-1 inline-flex items-center gap-1">
          <X className="w-3 h-3" /> Remove
        </button>
      )}
    </div>
  );
};

const STATUS_STYLE: Record<VerificationStatus, { icon: typeof Clock; className: string }> = {
  not_submitted: { icon: ShieldAlert, className: "border-border bg-muted/50 text-muted-foreground" },
  pending: { icon: Clock, className: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  approved: { icon: ShieldCheck, className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  rejected: { icon: ShieldAlert, className: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400" },
};

export const VerificationBadge = ({ status }: { status: VerificationStatus }) => {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return (
    <span data-testid="verification-status" className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", className)}>
      <Icon className="w-3.5 h-3.5" />
      {VERIFICATION_LABELS[status]}
    </span>
  );
};

/** Upload documents, send them for review now or continue and do it later. */
export const VerificationPanel = ({ status, note, documents, uploading, saving, hint, children, onAdd, onRemove, onSubmit, onContinue }: {
  status: VerificationStatus;
  note: string | null;
  documents: string[];
  uploading: boolean;
  saving: boolean;
  hint: string;
  children?: ReactNode;
  onAdd: (file: File) => void;
  onRemove: (path: string) => void;
  onSubmit: () => void;
  onContinue: () => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const open = canSubmitVerification(status);
  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-2">
        <VerificationBadge status={status} />
        {status === "pending" && <p className="text-xs text-muted-foreground text-center">We're reviewing your documents. You can keep going in the meantime.</p>}
        {status === "approved" && <p className="text-xs text-muted-foreground text-center">You're verified. Nothing else is needed here.</p>}
        {status === "rejected" && <p className="text-xs text-muted-foreground text-center">{note || "We couldn't verify the last submission."} You can upload new documents and send them again.</p>}
      </div>

      {children}

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Supporting documents</p>
        <p className="text-xs text-muted-foreground">{hint} PDF or image, up to 10 MB each. Only you and the Rhozeland review team can see these.</p>
        {documents.length > 0 && (
          <ul className="space-y-1.5">
            {documents.map((path) => (
              <li key={path} className="flex items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
                <FileText className="w-4 h-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{documentName(path)}</span>
                {open && (
                  <button type="button" onClick={() => onRemove(path)} aria-label={`Remove ${documentName(path)}`} className="text-muted-foreground hover:text-foreground">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {open && documents.length < MAX_VERIFICATION_DOCS && (
          <>
            <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={uploading} className="rounded-xl h-11 w-full gap-2">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {uploading ? "Uploading…" : "Upload a document"}
            </Button>
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              aria-label="Verification document"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onAdd(file);
                event.target.value = "";
              }}
            />
          </>
        )}
      </div>

      {open ? (
        <div>
          <Button onClick={onSubmit} disabled={saving || uploading || documents.length === 0} className="rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Submit for review <ArrowRight className="w-4 h-4" /></>}
          </Button>
          {documents.length === 0 && <p className="text-[11px] text-muted-foreground text-center mt-2">Upload at least one document to submit.</p>}
          <button
            type="button"
            onClick={onContinue}
            disabled={saving}
            className="block mx-auto text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors pt-3"
          >
            Verify later →
          </button>
        </div>
      ) : (
        <Button onClick={onContinue} disabled={saving} className="rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Continue <ArrowRight className="w-4 h-4" /></>}
        </Button>
      )}
    </div>
  );
};

export type DashboardTile = { icon: typeof Check; title: string; body: string; to: string };

/** The last step: what lives where, each tile opening that part of the app. */
export const DashboardTiles = ({ tiles, disabled, onOpen }: { tiles: DashboardTile[]; disabled: boolean; onOpen: (to: string) => void }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
    {tiles.map(({ icon: Icon, title, body, to }) => (
      <button
        key={title}
        type="button"
        disabled={disabled}
        onClick={() => onOpen(to)}
        className="flex items-start gap-3 rounded-2xl border border-border bg-background/60 hover:bg-background transition-colors p-4 text-left disabled:opacity-60"
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="w-4 h-4 text-foreground/80" />
        </span>
        <span>
          <span className="block text-sm font-medium text-foreground">{title}</span>
          <span className="block text-xs text-muted-foreground leading-relaxed">{body}</span>
        </span>
      </button>
    ))}
  </div>
);
