/**
 * /works/:id used to be its own page. The library now lives on the creator profile.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const WorkRedirect = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!id) {
      setMissing(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("works").select("user_id").eq("id", id).maybeSingle();
      if (cancelled) return;
      if (data?.user_id) {
        navigate(`/profiles/${data.user_id}?tab=works`, { replace: true });
        return;
      }
      setMissing(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  if (!missing) return <p className="text-sm text-muted-foreground">Opening the creator</p>;

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="font-display text-3xl">This work is not here</h1>
      <p className="mt-2 text-sm text-muted-foreground">It may have been removed.</p>
      <Link to="/home" className="mt-6 inline-flex text-sm underline underline-offset-4">Back home</Link>
    </div>
  );
};

export default WorkRedirect;
