import { supabase } from "@/integrations/supabase/client";
import {
  missingCollabBoardRpc,
  parseCollabBoardRow,
  toCollabCard,
  type CollabCardModel,
} from "@/lib/collab-market";

export interface CollabBoardResult {
  cards: CollabCardModel[];
  /** True when the public function is not on this database and the table returned nothing. */
  rpcMissing: boolean;
}

type RpcError = { code?: string; message?: string } | null;

/**
 * Prefer collab_board(), which is safe for signed-out visitors.
 * Until that migration is applied, read marketplace_listings the same way
 * the rest of the app does. Signed-out visitors may then see an empty board
 * because active listings are authenticated-only.
 */
export async function loadCollabBoard(): Promise<CollabBoardResult> {
  const rpcClient = supabase as unknown as {
    rpc: (fn: string) => Promise<{ data: unknown; error: RpcError }>;
  };
  const rpc = await rpcClient.rpc("collab_board");
  if (!rpc.error) {
    const rows = Array.isArray(rpc.data) ? rpc.data : [];
    return {
      cards: rows.flatMap((value) => {
        const row = parseCollabBoardRow(value);
        const card = row ? toCollabCard(row) : null;
        return card ? [card] : [];
      }),
      rpcMissing: false,
    };
  }

  const table = await supabase
    .from("marketplace_listings")
    .select("id, user_id, title, description, category, tags, price, currency, listing_type, contact_info, created_at, updated_at, cover_url")
    .eq("is_active", true)
    .in("listing_type", ["service", "project_request", "collaboration"])
    .order("created_at", { ascending: false })
    .limit(80);

  if (table.error) {
    throw new Error(table.error.message || rpc.error.message || "Listings couldn’t load.");
  }

  const listings = table.data ?? [];
  const ids = Array.from(new Set(listings.map((listing) => listing.user_id)));
  const names = new Map<string, { name: string; avatar: string | null }>();
  if (ids.length > 0) {
    const profiles = await supabase
      .from("profiles")
      .select("user_id, display_name, username, avatar_url")
      .in("user_id", ids);
    if (!profiles.error) {
      for (const profile of profiles.data ?? []) {
        names.set(profile.user_id, {
          name: profile.display_name || profile.username || "",
          avatar: profile.avatar_url,
        });
      }
    }
  }

  return {
    cards: listings.flatMap((listing) => {
      const poster = names.get(listing.user_id);
      const row = parseCollabBoardRow({
        ...listing,
        poster_name: poster?.name ?? null,
        poster_avatar: poster?.avatar ?? null,
      });
      const card = row ? toCollabCard(row) : null;
      return card ? [card] : [];
    }),
    rpcMissing: missingCollabBoardRpc(rpc.error),
  };
}
