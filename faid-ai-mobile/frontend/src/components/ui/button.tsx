import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const styles = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-pine text-white hover:bg-forest shadow-sm",
        honey: "bg-honey text-forest hover:bg-[#ecb353]",
        outline: "border border-[#c9bfa9] bg-card text-ink hover:border-pine hover:bg-sage-soft/50",
        ghost: "text-soft hover:bg-sand/70 hover:text-ink",
        glass: "border border-white/30 bg-white/10 text-white hover:bg-white/20",
        danger: "bg-danger text-white hover:bg-[#8c2720]",
      },
      size: { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-13 px-7 text-base", icon: "size-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof styles> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild, loading, children, disabled, type, ...props }: Props) {
  if (asChild) return <Slot className={cn(styles({ variant, size }), className)} {...props}>{children}</Slot>;
  return (
    <button type={type ?? "button"} className={cn(styles({ variant, size }), className)} disabled={disabled || loading} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}{children}
    </button>
  );
}
