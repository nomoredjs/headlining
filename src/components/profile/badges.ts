import type { Billing, GigType } from "@/lib/types";

export const TYPE_INK: Record<GigType, string> = {
  festival: "text-accent-soft", club: "text-[#6BA1FF]", arena: "text-yellow", stadium: "text-yellow",
};

export const BILLING_INK: Record<Billing, string> = {
  headliner: "text-accent-soft", resident: "text-[#C966FF]", b2b: "text-cyan",
  "sub-headliner": "text-text", "mid-card": "text-muted", support: "text-muted",
};
