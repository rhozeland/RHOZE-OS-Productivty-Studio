/**
 * The Fan, Brand, and Investor switch. Each path lives in its own file.
 */
import { BrandBacking } from "@/components/pitch/BrandBacking";

export { InvestorBacking } from "@/components/pitch/InvestorBacking";
export { BrandBacking };

export type BackingMode = "fan" | "brand" | "investor";

export function BackingSwitch({ mode, onChange }: { mode: BackingMode; onChange: (mode: BackingMode) => void }) {
  const options: { id: BackingMode; label: string }[] = [
    { id: "fan", label: "Fan" },
    { id: "brand", label: "Brand" },
    { id: "investor", label: "Investor" },
  ];
  return (
    <div role="tablist" aria-label="Ways to back" className="mt-4 grid grid-cols-3 rounded-full bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={mode === option.id}
          onClick={() => onChange(option.id)}
          className={`h-9 rounded-full text-sm font-medium ${mode === option.id ? "bg-[#231F20] text-white" : "text-[#231F20]/70"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
