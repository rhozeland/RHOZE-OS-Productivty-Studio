/**
 * Old /flow links. Pitch is the feed now.
 * A link that names a person or a post opens that profile instead of a dead page.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

async function ownerOf(table: "flow_items" | "works", id: string): Promise<string | null> {
  const { data } = await supabase.from(table).select("user_id").eq("id", id).maybeSingle();
  if (!data?.user_id) return null;
  return String(data.user_id);
}

async function legacyPath(user: string | null, item: string | null): Promise<string> {
  if (user) return `/profiles/${user}?tab=works`;
  if (!item) return "/pitch";
  const fromFlow = await ownerOf("flow_items", item);
  if (fromFlow) return `/profiles/${fromFlow}?tab=works`;
  const fromWork = await ownerOf("works", item);
  if (fromWork) return `/profiles/${fromWork}?tab=works`;
  return "/pitch";
}

const FlowLegacyRedirect = () => {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [note, setNote] = useState("Opening Pitch");

  useEffect(() => {
    let cancelled = false;
    const user = search.get("user");
    const item = search.get("item");
    if (item) setNote("Opening the creator");
    legacyPath(user, item).then((path) => {
      if (!cancelled) navigate(path, { replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [navigate, search]);

  return <p className="text-sm text-muted-foreground">{note}</p>;
};

export default FlowLegacyRedirect;
