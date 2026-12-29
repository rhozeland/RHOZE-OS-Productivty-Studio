/**
 * Admin switch: Rhozeland is the seller only when this flag is on.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type PitchSale = { id: string; title: string; slug: string; rhozeland_seller: boolean };

export default function AdminSellerPitches() {
  const queryClient = useQueryClient();
  const pitches = useQuery({
    queryKey: ["admin-seller-pitches"],
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as { from: (table: string) => { select: (columns: string) => { order: (column: string) => Promise<{ data: PitchSale[] | null; error: { message: string } | null }> } } }).from("pitches").select("id, title, slug, rhozeland_seller").order("title");
      if (error) throw error;
      return data ?? [];
    },
  });

  const setSeller = async (id: string, enabled: boolean) => {
    const { error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> }).rpc("set_pitch_seller", { p_pitch_id: id, p_enabled: enabled });
    if (error) throw error;
    await queryClient.invalidateQueries({ queryKey: ["admin-seller-pitches"] });
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Who can take payment</h2>
      <p className="text-sm text-muted-foreground">Turn this on only when Rhozeland is the seller of that pitch.</p>
      {pitches.isError && <p className="text-sm text-destructive">The seller list could not load. Apply the seller migration first.</p>}
      <ul className="space-y-2">
        {(pitches.data ?? []).map((pitch) => (
          <li key={pitch.id} className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm">
            <span>
              <span className="font-medium">{pitch.title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{pitch.slug}</span>
            </span>
            <Button type="button" variant={pitch.rhozeland_seller ? "default" : "outline"} className="rounded-full" onClick={() => { void setSeller(pitch.id, !pitch.rhozeland_seller); }}>
              {pitch.rhozeland_seller ? "Rhozeland sells this" : "Backing closed"}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
