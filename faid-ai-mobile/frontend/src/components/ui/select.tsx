import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  id?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
  placeholder?: string; className?: string; label?: string;
};

/** Radix select. An empty option value is mapped, because Radix reserves "". */
export function Select({ id, value, onChange, options, placeholder, className, label }: Props) {
  const wrap = (v: string) => (v === "" ? "__all" : v);
  return (
    <S.Root value={value === "" && !options.some((o) => o.value === "") ? undefined : wrap(value)} onValueChange={(v) => onChange(v === "__all" ? "" : v)}>
      <S.Trigger id={id} aria-label={label} className={cn("flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#cfc5b0] bg-white px-3.5 text-left text-[15px] transition data-[placeholder]:text-soft/80 focus:border-moss focus:outline-none focus:ring-3 focus:ring-moss/20 [&>span:first-child]:truncate", className)}>
        <S.Value placeholder={placeholder} />
        <S.Icon><ChevronDown className="size-4 text-soft" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} className="z-[80] max-h-72 min-w-[var(--radix-select-trigger-width)] animate-pop overflow-hidden rounded-2xl border bg-card shadow-lift">
          <S.Viewport className="p-1.5">
            {options.map((o) => (
              <S.Item key={o.value} value={wrap(o.value)} className="flex cursor-pointer select-none items-center justify-between gap-4 rounded-xl px-3 py-2 text-[15px] outline-none data-[highlighted]:bg-sage-soft">
                <S.ItemText>{o.label}</S.ItemText>
                <S.ItemIndicator><Check className="size-4 text-moss" /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
