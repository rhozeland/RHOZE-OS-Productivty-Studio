import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { loadCreatorsPass, type CreatorsPassSnapshot } from "@/lib/creators-pass";

/** Signed-in Creator's Pass snapshot. Guests skip the query. */
export function useCreatorsPass() {
  const { user } = useAuth();
  return useQuery<CreatorsPassSnapshot>({
    queryKey: ["creators-pass", user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: () => loadCreatorsPass(user!.id),
  });
}
