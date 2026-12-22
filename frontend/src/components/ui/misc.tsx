import * as LabelPrimitive from "@radix-ui/react-label";
import * as Switch_ from "@radix-ui/react-switch";
import * as T from "@radix-ui/react-tooltip";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: ComponentProps<"section">) => (
  <section className={cn("min-w-0 rounded-3xl border bg-card shadow-card", className)} {...p} />
);
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-2xl bg-sand/80", className)} />;

const field = "w-full rounded-xl border border-[#cfc5b0] bg-white px-3.5 text-[15px] text-ink placeholder:text-soft/70 transition focus:border-moss focus:outline-none focus:ring-3 focus:ring-moss/20";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(field, "h-11", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cn(field, "min-h-20 py-2.5", className)} {...p} />;
export const Label = ({ className, ...p }: ComponentProps<typeof LabelPrimitive.Root>) => <LabelPrimitive.Root className={cn("text-sm font-semibold", className)} {...p} />;

/** Label, control and hint. The render function receives the id to put on the control. */
export function Field({ label, hint, className, children }: { label: string; hint?: ReactNode; className?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-[13px] leading-snug text-soft">{hint}</p>}
    </div>
  );
}

export const Switch = (p: ComponentProps<typeof Switch_.Root>) => (
  <Switch_.Root {...p} className="relative h-7 w-12 shrink-0 rounded-full bg-[#c9bfa9] transition data-[state=checked]:bg-moss">
    <Switch_.Thumb className="block size-5.5 translate-x-0.5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-[23px]" />
  </Switch_.Root>
);

export const TooltipProvider = T.Provider;
export function Tip({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content sideOffset={6} collisionPadding={12} className="z-[70] max-w-72 animate-pop rounded-xl bg-forest px-3 py-2 text-[13px] leading-snug text-white shadow-lift">{text}</T.Content>
      </T.Portal>
    </T.Root>
  );
}
