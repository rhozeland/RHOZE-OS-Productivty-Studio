/**
 * SmartBoards index. Public boards are open to everyone; signed-in people
 * also see their own. Creating a board needs an account.
 */
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import CoverCard from "@/components/CoverCard";
import { useAuthGate } from "@/components/AuthGateDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import ViewToggle, { parseView, type ListingView } from "@/components/ViewToggle";
import { spring } from "@/lib/motion";

const COLUMNS = "id, title, description, background_url, is_public, user_id, updated_at";

const Grid = ({ boards, mine, view }: { boards: any[]; mine?: boolean; view: ListingView }) => (
  <ul className={view === "list" ? "mt-5 grid gap-3" : view === "board" ? "mt-5 grid gap-4 sm:grid-cols-2" : "mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"}>
    {boards.map((board, index) => (
      <motion.li key={board.id} layout layoutId={`smartboard-card-${board.id}`} transition={spring}>
        <CoverCard
          id={board.id} to={`/smartboards/${board.id}`} cover={board.background_url} label={`Open SmartBoard: ${board.title}`} index={index} wide
          className={view === "list" ? "!aspect-auto h-28 sm:h-32" : undefined}
        >
          <p className="rz-cover-meta">{mine ? (board.is_public ? "Public" : "Private") : "SmartBoard"}</p>
          <h3 className="mt-1 text-2xl leading-tight">{board.title}</h3>
          {board.description && <p className="rz-cover-sub mt-1 line-clamp-2 text-sm">{board.description}</p>}
        </CoverCard>
      </motion.li>
    ))}
  </ul>
);

const Skeleton = () => (
  <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading SmartBoards">
    {[0, 1, 2].map((item) => <li key={item} className="aspect-[16/11] animate-pulse rounded-3xl bg-muted" />)}
  </ul>
);

const SmartboardsPage = () => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = parseView(searchParams.get("view"), "grid");
  const setView = (next: ListingView) => setSearchParams((prev) => {
    const params = new URLSearchParams(prev);
    if (next === "grid") params.delete("view"); else params.set("view", next);
    return params;
  }, { replace: true });

  useEffect(() => { document.title = "SmartBoards · Rhozeland"; }, []);

  const publicBoards = useQuery({
    queryKey: ["smartboards", "public"],
    queryFn: async () => {
      const { data, error } = await supabase.from("smartboards").select(COLUMNS).eq("is_public", true).order("updated_at", { ascending: false }).limit(60);
      if (error) throw error;
      return data ?? [];
    },
  });

  const myBoards = useQuery({
    queryKey: ["smartboards", "mine", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("smartboards").select(COLUMNS).eq("user_id", user!.id).order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("smartboards").insert({ title: "Untitled SmartBoard", user_id: user!.id }).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["smartboards"] });
      navigate(`/smartboards/${id}`);
    },
  });

  const start = () => { if (requireAuth("Sign in to create a SmartBoard")) create.mutate(); };
  const others = (publicBoards.data ?? []).filter((board) => board.user_id !== user?.id);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl md:text-5xl">SmartBoards</h1>
          <p className="mt-3 max-w-xl text-base text-muted-foreground">Mood boards that think — collect references, plan, and present.</p>
        </div>
        <div className="flex items-center gap-3">
          <ViewToggle value={view} onChange={setView} id="smartboards-view" />
          <Button type="button" className="rounded-full" onClick={start} disabled={create.isPending}>
            <Plus className="h-4 w-4" /> New SmartBoard
          </Button>
        </div>
      </div>
      {create.isError && <p role="status" className="mt-3 text-sm text-muted-foreground">Your SmartBoard couldn’t be created. Please try again.</p>}

      {user && (
        <section className="mt-10">
          <h2 className="text-lg">Your boards</h2>
          {myBoards.isLoading ? <Skeleton /> : myBoards.isError ? (
            <p className="mt-4 text-sm text-muted-foreground">Your boards couldn’t load. <button type="button" className="underline" onClick={() => myBoards.refetch()}>Retry</button></p>
          ) : (myBoards.data?.length ?? 0) === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">You have no SmartBoards yet.</p>
          ) : <Grid boards={myBoards.data!} mine view={view} />}
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-lg">Public boards</h2>
        {publicBoards.isLoading ? <Skeleton /> : publicBoards.isError ? (
          <p className="mt-4 text-sm text-muted-foreground">Public boards couldn’t load. <button type="button" className="underline" onClick={() => publicBoards.refetch()}>Retry</button></p>
        ) : others.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No public SmartBoards yet.</p>
        ) : <Grid boards={others} view={view} />}
      </section>
    </div>
  );
};

export default SmartboardsPage;
