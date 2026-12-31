/**
 * One-minute cache in front of the public CoinGecko reads.
 * A null result means the screen should say the data is unavailable.
 */
import { useQuery } from "@tanstack/react-query";
import { COINGECKO_STALE_MS, fetchSolCadQuote, fetchTokenProof } from "@/lib/coingecko";

export function useSolCadQuote(enabled = true) {
  return useQuery({
    queryKey: ["coingecko", "sol-cad"],
    queryFn: () => fetchSolCadQuote(),
    staleTime: COINGECKO_STALE_MS,
    retry: false,
    // Closed pledge sheets stay quiet. A page load should not call CoinGecko.
    enabled,
  });
}

export function useTokenProof(mint: string | null | undefined) {
  const trimmed = mint?.trim() || null;
  return useQuery({
    queryKey: ["coingecko", "token", trimmed],
    enabled: !!trimmed,
    queryFn: () => fetchTokenProof(trimmed as string),
    staleTime: COINGECKO_STALE_MS,
    retry: false,
  });
}
