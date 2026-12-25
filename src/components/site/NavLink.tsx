"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, exact, children }: {
  href: string;
  exact?: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const active = path === href || (!exact && path.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`px-2 py-3 transition-colors last:-mr-2 hover:text-text sm:px-3 ${
        active ? "font-bold text-accent" : "text-muted"
      }`}
    >
      {children}
    </Link>
  );
}
