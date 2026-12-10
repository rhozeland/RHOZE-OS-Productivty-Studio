/**
 * 30–60s cache in public.price_cache.
 * A missing table or a stale row is a cache miss, not a failed quote.
 */

type CacheClient = {
  from: (table: string) => any;
};

export async function readFreshCache(
  admin: CacheClient,
  key: string,
): Promise<Record<string, unknown> | null> {
  try {
    const { data, error } = await admin
      .from("price_cache")
      .select("payload, expires_at")
      .eq("cache_key", key)
      .maybeSingle();
    if (error || !data?.payload || typeof data.payload !== "object") return null;
    if (new Date(data.expires_at).getTime() <= Date.now()) return null;
    return data.payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function writeCache(
  admin: CacheClient,
  key: string,
  payload: Record<string, unknown>,
  ttlSeconds: number,
): Promise<void> {
  try {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlSeconds * 1000);
    await admin.from("price_cache").upsert({
      cache_key: key,
      payload,
      fetched_at: now.toISOString(),
      expires_at: expires.toISOString(),
    });
  } catch {
    // The next request will call CoinGecko again. That is safer than failing the desk.
  }
}

