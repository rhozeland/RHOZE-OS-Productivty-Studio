import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TokenSubmissionStatus = "none" | "pending" | "approved" | "rejected";

type TokenProfile = {
  token_submission_status?: TokenSubmissionStatus | null;
  token_mint_address_pending?: string | null;
  token_ticker_pending?: string | null;
  token_review_note?: string | null;
  token_mint_address?: string | null;
};

type ApprovedCreatorToken = { id: string; mint_address: string; ticker: string | null; is_primary: boolean };

type ArtistTokenVerificationCardProps = {
  profile?: TokenProfile;
  tokenMint: string;
  tokenTicker: string;
  onTokenMintChange: (value: string) => void;
  onTokenTickerChange: (value: string) => void;
  onVerify: () => void;
  approvedTokens: ApprovedCreatorToken[];
  onSelectPrimary: (tokenId: string) => void;
  verifying: boolean;
  savingProfile: boolean;
};

function hasPendingToken(
  pendingMint: string | null,
  pendingTicker: string | null,
): boolean {
  if (pendingMint) return true;
  return Boolean(pendingTicker);
}

function getMintAddressInputValue(value: string): string {
  const raw = value.trim();
  const match = raw.match(/pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/i);
  return match ? match[1] : raw;
}

function TokenVerificationActions({
  status,
  verifying,
  disabled,
  onVerify,
}: {
  status: TokenSubmissionStatus;
  verifying: boolean;
  disabled: boolean;
  onVerify: () => void;
}) {
  let verifyLabel = "Submit & verify token";
  if (verifying) verifyLabel = "Verifying...";
  else if (status === "pending") verifyLabel = "Verify pending token";

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" onClick={onVerify} disabled={disabled}>
        {verifyLabel}
      </Button>
    </div>
  );
}

const STATUS_META: Record<TokenSubmissionStatus, { label: string; tone: string }> = {
  none: { label: "Not submitted", tone: "bg-muted text-muted-foreground" },
  pending: {
    label: "Awaiting wallet verification",
    tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  approved: {
    label: "Approved · live",
    tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  rejected: {
    label: "Rejected",
    tone: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
};

function TokenStatusDetails({
  status,
  pendingMint,
  pendingTicker,
  reviewNote,
}: {
  status: TokenSubmissionStatus;
  pendingMint: string | null;
  pendingTicker: string | null;
  reviewNote: string | null;
}) {
  if (status === "pending") {
    if (!hasPendingToken(pendingMint, pendingTicker)) return null;
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-[11px]">
        <div className="font-medium text-amber-700 dark:text-amber-300 mb-0.5">
          Ready to verify
        </div>
        <div className="font-mono text-muted-foreground break-all">
          {pendingTicker ? `$${pendingTicker} · ` : ""}
          {pendingMint}
        </div>
      </div>
    );
  }

  if (status !== "rejected") return null;
  if (!reviewNote) return null;
  return (
    <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-2 text-[11px] text-rose-700 dark:text-rose-300">
      <div className="font-medium mb-0.5">Reviewer note</div>
      <div>{reviewNote}</div>
    </div>
  );
}

export default function ArtistTokenVerificationCard({
  profile,
  tokenMint,
  tokenTicker,
  onTokenMintChange,
  onTokenTickerChange,
  onVerify,
  approvedTokens,
  onSelectPrimary,
  verifying,
  savingProfile,
}: ArtistTokenVerificationCardProps) {
  const status = profile?.token_submission_status ?? "none";
  const pendingMint = profile?.token_mint_address_pending ?? null;
  const pendingTicker = profile?.token_ticker_pending ?? null;
  const statusMeta = STATUS_META[status];
  const disabled = verifying || savingProfile;
  const currentPrimary = approvedTokens.find((token) => token.is_primary);
  const showPrimarySelector = approvedTokens.length > 1 || (approvedTokens.length === 1 && !currentPrimary);

  return (
    <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-2 text-sm">
          🪙 Linked token{" "}
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            optional
          </span>
        </Label>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusMeta.tone}`}>
          {statusMeta.label}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Enter your pump.fun mint and ticker, then choose Verify token. A free wallet signature check can approve it automatically. No transaction is sent, and we never custody or trade tokens.
      </p>
      <TokenStatusDetails
        status={status}
        pendingMint={pendingMint}
        pendingTicker={pendingTicker}
        reviewNote={profile?.token_review_note ?? null}
      />
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2">
        <Input
          value={tokenMint}
          onChange={(event) => onTokenMintChange(getMintAddressInputValue(event.target.value))}
          placeholder="pump.fun URL or mint address"
          className="font-mono text-xs"
        />
        <Input
          value={tokenTicker}
          onChange={(event) => onTokenTickerChange(event.target.value)}
          placeholder="TICKER"
          maxLength={10}
          className="uppercase font-mono"
        />
      </div>
      <p className="text-[10px] text-muted-foreground">
        Your current live token stays visible until the new mint is verified. If verification is cancelled or fails, choose Verify token to retry. These fields are saved separately from your profile.
      </p>
      <TokenVerificationActions
        status={status}
        verifying={verifying}
        disabled={disabled}
        onVerify={onVerify}
      />
      {showPrimarySelector && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Primary token
          <select
            aria-label="Primary token"
            className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-foreground"
            value={currentPrimary?.id ?? ""}
            onChange={(event) => onSelectPrimary(event.target.value)}
            disabled={disabled}
          >
            {!currentPrimary && <option value="" disabled>Select a primary token</option>}
            {approvedTokens.map((token) => (
              <option key={token.id} value={token.id}>
                {token.ticker ? `$${token.ticker} · ` : ""}{token.mint_address}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
