/**
 * Old /flow links. Pitch is the feed now.
 * A link that names a person or a post opens that profile instead of a dead page.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const FlowLegacyRedirect = () => {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [note, setNote] = useState("Opening Pitch");

  useEffect(() => {
    const user = search.get("user");
    const item = search.get("item");
    if (user) {
      navigate(`/profiles/${user}?tab=works`, { replace: true });
      return;
    }
    if (!item) {
      navigate("/pitch", { replace: true });
      return;
    }
    setNote("Opening the creator");
    let cancelled = false;
    (async () => {
      const flow = await supabase.from("flow_items").select("user_id").eq("id", item).maybeSingle();
      const work = flow.data?.user_id
        ? null
        : await supabase.from("works").select("user_id").eq("id", item).maybeSingle();
      if (cancelled) return;
      const owner = flow.data?.user_id || work?.data?.user_id;
      navigate(owner ? `/profiles/${owner}?tab=works` : "/pitch", { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, search]);

  return <p className="text-sm text-muted-foreground">{note}</p>;
};

export default FlowLegacyRedirect;
