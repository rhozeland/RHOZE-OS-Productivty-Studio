/**
 * AdminWalletChangeRequests — admin tab for reviewing wallet replacement
 * requests. Users file them through verify-wallet-ownership once the new
 * wallet has signed a challenge. Decisions go through the
 * process_wallet_change RPC, which re-checks that proof and swaps
 * profiles.wallet_address; the table itself has no UPDATE policy.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { describeWalletChangeError } from "@/lib/wallet-change-errors";
import { CheckCircle, Eye, Loader2, XCircle } from "lucide-react";

type Row = Pick<
  Tables<"wallet_change_requests">,
  | "id"
  | "user_id"
  | "current_wallet"
  | "requested_wallet"
  | "reason"
  | "status"
  | "admin_note"
  | "verification_id"
  | "processed_at"
  | "created_at"
> & { user_name?: string };

const FILTERS = ["pending", "all", "approved", "rejected"] as const;
type Filter = (typeof FILTERS)[number];

const REQUEST_COLUMNS =
  "id, user_id, current_wallet, requested_wallet, reason, status, admin_note, verification_id, processed_at, created_at";

const STATUS_BADGES: Record<string, "default" | "destructive"> = {
  approved: "default",
  rejected: "destructive",
};

const short = (wallet: string) => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;

const displayName = (p: { display_name: string | null; username: string | null }) =>
  p.display_name || p.username || "Anon";

async function withUserNames(list: Row[]): Promise<Row[]> {
  const ids = [...new Set(list.map((r) => r.user_id))];
  if (!ids.length) return list;
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, display_name, username")
    .in("user_id", ids);
  // A failed lookup must surface, not show every requester as "Anon".
  if (error) throw error;
  const names = new Map((data ?? []).map((p) => [p.user_id, displayName(p)]));
  return list.map((r) => ({ ...r, user_name: names.get(r.user_id) ?? "Anon" }));
}

async function fetchRequests(filter: Filter): Promise<Row[]> {
  let q = supabase
    .from("wallet_change_requests")
    .select(REQUEST_COLUMNS)
    .order("created_at", { ascending: false });
  if (filter !== "all") q = q.eq("status", filter);
  const { data, error } = await q;
  if (error) throw error;
  return withUserNames(data ?? []);
}

function useWalletChangeRequests(filter: Filter) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed load must not read as an empty queue.
  const [failed, setFailed] = useState(false);
  // Only the newest load may update the table: a slower response for a
  // filter the admin already left is dropped.
  const latestLoad = useRef(0);

  const reload = useCallback(async () => {
    const load = ++latestLoad.current;
    const isLatest = () => load === latestLoad.current;
    setLoading(true);
    try {
      const next = await fetchRequests(filter);
      if (isLatest()) {
        setRows(next);
        setFailed(false);
      }
    } catch (e) {
      if (isLatest()) {
        setFailed(true);
        toast.error((e as { message: string }).message);
      }
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [filter]);

  useEffect(() => { reload(); }, [reload]);

  return { rows, loading, failed, reload };
}

const FilterBar = ({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) => (
  <div className="flex gap-2 pt-2">
    {FILTERS.map((f) => (
      <Button
        key={f}
        size="sm"
        variant={value === f ? "default" : "outline"}
        onClick={() => onChange(f)}
        className="capitalize"
      >
        {f}
      </Button>
    ))}
  </div>
);

const RequestRow = ({ request, onReview }: { request: Row; onReview: (r: Row) => void }) => (
  <TableRow>
    <TableCell className="font-medium">{request.user_name}</TableCell>
    <TableCell className="font-mono text-xs">{short(request.current_wallet)}</TableCell>
    <TableCell className="font-mono text-xs">{short(request.requested_wallet)}</TableCell>
    <TableCell>
      <Badge variant={STATUS_BADGES[request.status] ?? "outline"}>{request.status}</Badge>
    </TableCell>
    <TableCell className="text-xs text-muted-foreground">
      {new Date(request.created_at).toLocaleDateString()}
    </TableCell>
    <TableCell>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => onReview(request)}
        aria-label={`Review request from ${request.user_name}`}
      >
        <Eye className="h-4 w-4" />
      </Button>
    </TableCell>
  </TableRow>
);

type ListProps = {
  loading: boolean;
  failed: boolean;
  rows: Row[];
  onReview: (r: Row) => void;
  onRetry: () => void;
};

const LoadFailed = ({ onRetry }: { onRetry: () => void }) => (
  <div className="flex flex-col items-center gap-2 py-10">
    <p className="text-sm text-destructive">Couldn't load requests.</p>
    <Button size="sm" variant="outline" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

const RequestList = ({ loading, failed, rows, onReview, onRetry }: ListProps) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (failed) return <LoadFailed onRetry={onRetry} />;
  if (!rows.length) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No requests.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>User</TableHead>
          <TableHead>Current wallet</TableHead>
          <TableHead>Requested wallet</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Filed</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => <RequestRow key={r.id} request={r} onReview={onReview} />)}
      </TableBody>
    </Table>
  );
};

const LabeledValue = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-1">
    <p className="text-xs font-medium text-muted-foreground">{label}</p>
    {children}
  </div>
);

const WalletValue = ({ wallet }: { wallet: string }) => (
  <code className="block break-all rounded-md bg-muted px-3 py-2 text-xs">{wallet}</code>
);

type DecisionProps = { request: Row; onDecided: () => void; onFailed: () => void };

const DecisionForm = ({ request, onDecided, onFailed }: DecisionProps) => {
  const [note, setNote] = useState(request.admin_note ?? "");
  const [busy, setBusy] = useState(false);

  // Only the RPC decides success or failure; a call that throws must not
  // leave the buttons disabled.
  const runDecision = async (approve: boolean) => {
    try {
      const { error } = await supabase.rpc("process_wallet_change", {
        _request_id: request.id,
        _approve: approve,
        _note: note.trim() || undefined,
      });
      return error;
    } catch (e) {
      return { message: e instanceof Error ? e.message : "Could not update wallet request." };
    }
  };

  const decide = async (approve: boolean) => {
    setBusy(true);
    const error = await runDecision(approve);
    setBusy(false);
    if (error) {
      toast.error(describeWalletChangeError(error));
      onFailed();
      return;
    }
    toast.success(approve ? "Wallet change approved" : "Wallet change rejected");
    onDecided();
  };

  return (
    <>
      <Textarea
        placeholder="Optional note (kept with the request)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex gap-2">
        <Button
          onClick={() => decide(true)}
          disabled={busy || !request.verification_id}
          className="flex-1"
        >
          <CheckCircle className="mr-2 h-4 w-4" /> Approve
        </Button>
        <Button onClick={() => decide(false)} disabled={busy} variant="destructive" className="flex-1">
          <XCircle className="mr-2 h-4 w-4" /> Reject
        </Button>
      </div>
    </>
  );
};

const DecisionSummary = ({ request }: { request: Row }) => (
  <div>
    <p className="text-xs font-medium text-muted-foreground">
      {request.status === "approved" ? "Approved" : "Rejected"}
      {request.processed_at ? ` ${new Date(request.processed_at).toLocaleString()}` : ""}
    </p>
    {request.admin_note && <p className="text-sm">{request.admin_note}</p>}
  </div>
);

const RequestDetails = ({ request, onDecided, onFailed }: DecisionProps) => (
  <div className="space-y-4">
    <LabeledValue label="Current wallet">
      <WalletValue wallet={request.current_wallet} />
    </LabeledValue>
    <LabeledValue label="Requested wallet">
      <WalletValue wallet={request.requested_wallet} />
    </LabeledValue>
    <p className="text-xs text-muted-foreground">
      {request.verification_id
        ? "The requested wallet signed an ownership challenge for this change."
        : "No ownership proof is on file for the requested wallet, so this request can't be approved."}
    </p>
    {request.reason && (
      <LabeledValue label="Reason">
        <p className="text-sm">{request.reason}</p>
      </LabeledValue>
    )}
    {request.status === "pending" ? (
      <DecisionForm request={request} onDecided={onDecided} onFailed={onFailed} />
    ) : (
      <DecisionSummary request={request} />
    )}
  </div>
);

type ReviewDialogProps = Omit<DecisionProps, "request"> & {
  request: Row | null;
  onClose: () => void;
};

const ReviewDialog = ({ request, onClose, onDecided, onFailed }: ReviewDialogProps) => (
  <Dialog open={!!request} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
    <DialogContent className="max-w-xl">
      <DialogHeader>
        <DialogTitle>Wallet change for {request?.user_name}</DialogTitle>
        <DialogDescription>
          Filed {request ? new Date(request.created_at).toLocaleString() : ""}
        </DialogDescription>
      </DialogHeader>
      {request && (
        // Keyed so the note starts from the request's saved note each time.
        <RequestDetails key={request.id} request={request} onDecided={onDecided} onFailed={onFailed} />
      )}
    </DialogContent>
  </Dialog>
);

const AdminWalletChangeRequests = () => {
  const [filter, setFilter] = useState<Filter>("pending");
  const [selected, setSelected] = useState<Row | null>(null);
  const { rows, loading, failed, reload } = useWalletChangeRequests(filter);

  const close = () => setSelected(null);
  const onDecided = () => {
    close();
    reload();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Wallet change requests</CardTitle>
        <CardDescription>
          Approve or reject requests to replace a user's linked wallet. The new wallet has already
          signed to prove ownership; the change applies only once approved.
        </CardDescription>
        <FilterBar value={filter} onChange={setFilter} />
      </CardHeader>
      <CardContent>
        <RequestList
          loading={loading}
          failed={failed}
          rows={rows}
          onReview={setSelected}
          onRetry={() => void reload()}
        />
      </CardContent>
      <ReviewDialog request={selected} onClose={close} onDecided={onDecided} onFailed={reload} />
    </Card>
  );
};

export default AdminWalletChangeRequests;
