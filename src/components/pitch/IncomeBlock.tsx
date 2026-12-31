/**
 * How the budget is used. A chip says Live, Testing, or Planned.
 * Figures appear only when the owner typed them into the line.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readIncome, type IncomeStream } from "@/lib/income";

export function IncomeBlock({ pitchId, slug, compact = false }: { pitchId: string; slug: string; compact?: boolean }) {
  const config = useQuery({
    queryKey: ["raise-config", pitchId],
    queryFn: async () => {
      const { data } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
      return data?.raise_config ?? null;
    },
  });
  const streams = readIncome(config.data, slug);
  if (streams.length === 0) return null;
  if (compact) return <IncomeStrip streams={streams} />;
  return (
    <section>
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">How the budget is used</p>
      <ul className="mt-5 space-y-4">
        {streams.map((row) => (
          <li key={row.label} className="flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">{row.label}</p>
              {row.detail && <p className="mt-1 text-sm font-light text-muted-foreground">{row.detail}</p>}
            </div>
            <StatusChip status={row.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function IncomeStrip({ streams }: { streams: IncomeStream[] }) {
  return (
    <section className="rz-income-strip mt-8 rounded-[28px] bg-white/80 px-8 py-5 text-[#231F20] shadow-sm ring-1 ring-white">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/70">How the budget is used</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {streams.map((row) => (
          <li key={row.label} className="inline-flex items-center gap-2 rounded-full bg-[#F4F6F7] px-3 py-1 text-sm text-[#231F20]">
            <span>{row.label}</span>
            <StatusChip status={row.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusChip({ status }: { status: string }) {
  // Ink chip, off-white label. Dark mode keeps this pair so Planned stays readable.
  return <span className="rz-status-chip shrink-0 rounded-full bg-[#231F20] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-white">{status}</span>;
}
