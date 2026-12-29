/**
 * Admin list of USDC refunds owed to the wallet that paid.
 * Marking one sent stores the Solana transaction signature.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCad } from "@/lib/backer-format";

type RefundRow = {
  id: string;
  payer_wallet: string;
  amount_cad: number;
  status: string;
  tx_signature: string | null;
};

export default function AdminUsdcRefunds() {
  const queryClient = useQueryClient();
  const [signatures, setSignatures] = useState<Record<string, string>>({});
  const refunds = useQuery({ queryKey: ["admin-usdc-refunds"], queryFn: loadRefunds });

  const markSent = async (id: string) => {
    await saveRefundSignature(id, signatures[id]?.trim() ?? "");
    await queryClient.invalidateQueries({ queryKey: ["admin-usdc-refunds"] });
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">USDC refunds</h2>
      <p className="text-sm text-muted-foreground">Send the USDC to the wallet that paid, then store the transaction signature.</p>
      {refunds.isError && <p className="text-sm text-destructive">USDC refunds could not load. Apply the refund migration first.</p>}
      <ul className="space-y-3">
        {(refunds.data ?? []).map((row) => (
          <RefundItem key={row.id} row={row} signature={signatures[row.id] ?? ""} onSignature={(value) => setSignatures((prev) => ({ ...prev, [row.id]: value }))} onSent={() => { void markSent(row.id); }} />
        ))}
      </ul>
      {refunds.data?.length === 0 && <p className="text-sm text-muted-foreground">No USDC refunds are owed.</p>}
    </section>
  );
}

function RefundItem({ row, signature, onSignature, onSent }: { row: RefundRow; signature: string; onSignature: (value: string) => void; onSent: () => void }) {
  return (
    <li className="space-y-2 rounded-2xl border px-4 py-3 text-sm">
      <p className="font-medium">{formatCad(row.amount_cad)} · {row.status}</p>
      <p className="break-all text-xs text-muted-foreground">{row.payer_wallet}</p>
      {row.status === "sent" ? <p className="break-all text-xs">{row.tx_signature}</p> : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input value={signature} onChange={(event) => onSignature(event.target.value)} placeholder="Solana transaction signature" />
          <Button type="button" className="rounded-full" onClick={onSent}>Mark sent</Button>
        </div>
      )}
    </li>
  );
}

async function loadRefunds(): Promise<RefundRow[]> {
  const client = supabase as unknown as { from: (table: string) => { select: (columns: string) => { order: (column: string, options?: { ascending?: boolean }) => Promise<{ data: RefundRow[] | null; error: { message: string } | null }> } } };
  const { data, error } = await client.from("usdc_refunds").select("id, payer_wallet, amount_cad, status, tx_signature").order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

async function saveRefundSignature(id: string, signature: string) {
  const client = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
  const { error } = await client.rpc("mark_usdc_refund_sent", { p_refund_id: id, p_signature: signature });
  if (error) throw error;
}
