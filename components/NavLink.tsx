"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/**
 * The site laid out left to right: home, the games in menu order, then the
 * pages in the footer. Going right slides the page in from the right, going
 * left slides it in from the left, so the motion matches where things sit.
 */
const ORDER = ["/", "/tom", "/cor", "/angulo", "/quantos", "/ritmo", "/tempo", "/centro", "/medida", "/chegada", "/perfil", "/sobre", "/privacidade"];

export function navDirection(from: string, to: string): "nav-forward" | "nav-back" | null {
  const a = ORDER.indexOf(from);
  const b = ORDER.indexOf(to);
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? "nav-forward" : "nav-back";
}

/** A Link that tags its navigation with a direction, for the page slide in PageTransition. */
export function NavLink(props: ComponentProps<typeof Link>) {
  const pathname = usePathname();
  const to = typeof props.href === "string" ? props.href : (props.href.pathname ?? "");
  const type = navDirection(pathname, to);
  return <Link {...props} transitionTypes={type ? [type] : undefined} />;
}
