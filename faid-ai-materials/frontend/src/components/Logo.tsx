import { cn } from "@/lib/utils";

/** Growth rings that open into an arrow: waste going back into use. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" className={cn("size-8", className)} aria-hidden>
    <path d="M20 4.5A15.5 15.5 0 1 0 35.5 20" stroke="currentColor" /><path d="M20 11.5a8.5 8.5 0 1 0 8.5 8.5" stroke="currentColor" />
    <circle cx="20" cy="20" r="2.4" fill="#e0a13a" /><path d="M26 4.5h9.5V14" stroke="#e0a13a" />
  </svg>
);
export const Logo = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-2.5 font-display text-[23px] leading-none", className)}><Mark />FAÏD AI</span>
);
