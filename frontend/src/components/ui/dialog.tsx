import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; className?: string };

export function Dialog({ open, onOpenChange, title, description, children, className }: Props) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-forest/55 backdrop-blur-[2px] sm:place-items-center sm:p-6">
          <D.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("relative w-full max-w-lg animate-rise rounded-t-3xl bg-card p-6 shadow-lift focus:outline-none sm:rounded-3xl sm:p-8", className)}>
            <D.Title className="pr-10 font-display text-2xl leading-tight">{title}</D.Title>
            {description && <D.Description className="mt-1.5 text-[15px] text-soft">{description}</D.Description>}
            <div className="mt-5">{children}</div>
            <D.Close className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-card/80 text-soft hover:bg-sand" aria-label="Close"><X className="size-5" /></D.Close>
          </D.Content>
        </D.Overlay>
      </D.Portal>
    </D.Root>
  );
}
