import { RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Mark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export const PageHeader = ({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) => (
  <header className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
    <div className="min-w-0 max-w-2xl">
      <h1 className="text-[34px] leading-[1.08] sm:text-[42px]">{title}</h1>
      {children && <p className="mt-2 text-[17px] text-soft">{children}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </header>
);

export const Empty = ({ title, children, action, className }: { title: string; children: ReactNode; action?: ReactNode; className?: string }) => (
  <div className={cn("grid place-items-center rounded-3xl border border-dashed border-[#c9bfa9] px-6 py-12 text-center", className)}>
    <Mark className="mb-4 size-12 text-sage" />
    <h2 className="text-2xl">{title}</h2>
    <p className="mt-1.5 max-w-md text-soft">{children}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const Failed = ({ message, retry }: { message: string; retry: () => void }) => (
  <div role="alert" className="grid place-items-center rounded-3xl border border-[#e3b9ae] bg-[#fbeee9] px-6 py-10 text-center">
    <TriangleAlert className="mb-3 size-8 text-danger" aria-hidden />
    <p className="max-w-md font-semibold">{message}</p>
    <Button variant="outline" size="sm" className="mt-4" onClick={retry}><RefreshCw /> Try again</Button>
  </div>
);

export const Loading = ({ rows = 3 }: { rows?: number }) => (
  <div role="status" aria-label="Loading" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-56" />)}
  </div>
);
