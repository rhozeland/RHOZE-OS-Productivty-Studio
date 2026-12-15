/**
 * The investor tab inside Back this. Same commitment form as the pitch page.
 */
import { useQuery } from "@tanstack/react-query";
import { InvestOffer } from "@/components/pitch/InvestOffer";
import { getPitch, loadPitchTrust } from "@/lib/pitch-db";
import { DEFAULT_RAISE, parseRaiseConfig } from "@/lib/raise-config";
import { supabase } from "@/integrations/supabase/client";

export function InvestorBacking({ pitchId }: { pitchId: string; userId: string | null }) {
  const pitch = useQuery({ queryKey: ["invest-pitch", pitchId], queryFn: () => getPitch(pitchId) });
  const trust = useQuery({ queryKey: ["pitch-trust", pitchId], queryFn: () => loadPitchTrust(pitchId), enabled: !!pitch.data });
  const config = useQuery({
    queryKey: ["raise-config", pitchId],
    enabled: !!pitch.data,
    queryFn: async () => {
      const { data, error } = await supabase.from("pitches").select("raise_config").eq("id", pitch.data!.id).maybeSingle();
      if (error) return DEFAULT_RAISE;
      return parseRaiseConfig((data as { raise_config?: unknown } | null)?.raise_config);
    },
  });
  if (!pitch.data) return <p className="mt-6 text-sm font-light">Loading.</p>;
  return <InvestOffer pitch={pitch.data} track={trust.data?.track ?? []} terms={config.data ?? DEFAULT_RAISE} />;
}
