import { useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import type { CollabCardModel } from "@/lib/collab-market";
import { collabRecency } from "@/lib/collab-market";

interface CollabCardProps {
  card: CollabCardModel;
  own: boolean;
  onRespond: (card: CollabCardModel) => void;
}

const CollabCard = ({ card, own, onRespond }: CollabCardProps) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [coverOk, setCoverOk] = useState(true);
  const recency = collabRecency(card.stamp);
  const initial = card.posterName.slice(0, 1).toUpperCase();

  const tilt = (event: PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || reduce || event.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    el.style.transform = `rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-12px)`;
  };

  const reset = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <article
      ref={ref}
      className="collab-card"
      onPointerMove={tilt}
      onPointerLeave={reset}
    >
      {card.cover && coverOk ? (
        <div className="collab-cover">
          <img src={card.cover} alt="" onError={() => setCoverOk(false)} />
        </div>
      ) : (
        <div className="collab-crest" aria-hidden>
          <span className="collab-crest-back" />
          <span className="collab-crest-sheet" />
          <span className="collab-crest-mark" />
        </div>
      )}

      <div className="collab-card-body">
        <div className="flex flex-wrap items-center gap-2">
          <span className="collab-badge">{card.categoryLabel}</span>
          <span className="collab-intent">{card.intent}</span>
        </div>

        <h2 className="mt-3 font-display text-[1.65rem] font-medium leading-tight text-[#231F20]">{card.title}</h2>
        {card.summary && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#3a3637]">{card.summary}</p>}
        {card.terms && <p className="mt-3 text-sm font-medium text-[#231F20]">{card.terms}</p>}

        <div className="mt-4 flex items-center justify-between gap-3">
          <Link to={`/profiles/${card.userId}`} className="collab-poster">
            {card.posterAvatar ? (
              <img src={card.posterAvatar} alt="" className="collab-avatar" />
            ) : (
              <span className="collab-avatar collab-avatar-letter" aria-hidden>{initial}</span>
            )}
            <span className="truncate">{card.posterName}</span>
          </Link>
          <p className="collab-status">
            <span className={recency.live ? "collab-live" : "collab-idle"} aria-hidden />
            <span>Open · {recency.label}</span>
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link to={`/listings/${card.id}`} className="collab-cta">View details</Link>
          {own ? (
            <span className="collab-own">Your listing</span>
          ) : (
            <button type="button" className="collab-cta collab-cta-solid" onClick={() => onRespond(card)}>
              Respond
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default CollabCard;
