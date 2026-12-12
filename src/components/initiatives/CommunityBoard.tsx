/**
 * The board of real Rhozeland initiatives.
 * List, grid, and SmartBoard share one layoutId so the cards glide instead of jumping.
 * Client commercial shoots are not in this list.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { RHOZE_INITIATIVES, type RhozeInitiative } from "@/lib/rhoze-catalog";
import { SPRING_BOUNCE } from "@/lib/motion-springs";
import { FollowPill, TiltCard, ViewMorphToggle, type BoardView } from "@/components/motion/Tactile";

function InitiativeCard({
  item,
  view,
  following,
  onFollow,
}: {
  item: RhozeInitiative;
  view: BoardView;
  following: boolean;
  onFollow: (next: boolean) => void;
}) {
  const horizontal = view === "list";
  return (
    <motion.article
      layout
      layoutId={`rhoze-initiative-${item.id}`}
      transition={SPRING_BOUNCE}
      className="min-w-0"
    >
      <TiltCard
        className="overflow-hidden rounded-3xl border border-black/10 bg-white"
        action={
          <span className="inline-flex rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#231F20] shadow">
            Open
          </span>
        }
      >
        <div className={horizontal ? "flex items-center gap-3 p-3" : "block"}>
          <Link to={item.href} className={horizontal ? "shrink-0" : "block"}>
            <img
              src={item.image}
              alt=""
              className={
                horizontal
                  ? "h-16 w-16 shrink-0 rounded-2xl object-cover"
                  : "h-36 w-full object-cover sm:h-44"
              }
            />
          </Link>
          <div className={horizontal ? "min-w-0 flex-1 space-y-2" : "space-y-3 p-4"}>
            <div className="flex items-start justify-between gap-2">
              <Link to={item.href} className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#231F20]/50">{item.kicker}</p>
                <h3 className="truncate font-medium text-[#231F20]">{item.title}</h3>
              </Link>
              <FollowPill following={following} onChange={onFollow} followBack={item.id === "rhoze"} />
            </div>
            {view !== "list" && (
              <p className="line-clamp-2 text-sm font-light text-[#231F20]/70">{item.summary}</p>
            )}
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#231F20]/60">{item.proof}</p>
          </div>
        </div>
      </TiltCard>
    </motion.article>
  );
}

export default function CommunityBoard({
  initialView = "grid",
  heading = "Rhozeland initiatives",
  lede = "Original projects and community work. Client shoots stay on rhozeland.com.",
}: {
  initialView?: BoardView;
  heading?: string;
  lede?: string;
}) {
  const [view, setView] = useState<BoardView>(initialView);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  const layoutClass =
    view === "list"
      ? "flex flex-col gap-3"
      : view === "board"
        ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
        : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl text-[#231F20]">{heading}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{lede}</p>
        </div>
        <ViewMorphToggle value={view} onChange={setView} />
      </div>
      <div className={layoutClass}>
        {RHOZE_INITIATIVES.map((item) => (
          <InitiativeCard
            key={item.id}
            item={item}
            view={view}
            following={!!followed[item.id]}
            onFollow={(next) => setFollowed((current) => ({ ...current, [item.id]: next }))}
          />
        ))}
      </div>
    </section>
  );
}
