"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentProps } from "react";

/**
 * The site laid out left to right: home, the games in menu order, then the
 * pages in the footer. Going right slides the page in from the right, going
 * left slides it in from the left, so the motion matches where things sit.
 */
const ORDER = ["/", "/tom", "/cor", "/angulo", "/quantos", "/ritmo", "/tempo", "/centro", "/medida", "/chegada", "/raro", "/perfil", "/ranking", "/catedras", "/sobre", "/privacidade"];

export function navDirection(from: string, to: string): "nav-forward" | "nav-back" | null {
  const a = ORDER.indexOf(from);
  const b = ORDER.indexOf(to);
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? "nav-forward" : "nav-back";
}

function NavLinkInner(props: ComponentProps<typeof Link>) {
  const pathname = usePathname();
  const to = typeof props.href === "string" ? props.href : (props.href.pathname ?? "");
  const type = navDirection(pathname, to);
  return <Link data-google-vignette="false" {...props} transitionTypes={type ? [type] : undefined} />;
}

/**
 * A Link that tags its navigation with a direction, for the page slide in PageTransition.
 * It also opts out of AdSense vignettes (full-screen ads between pages): moving from one
 * game to the next should never be interrupted. Every internal link goes through here.
 */
export function NavLink(props: ComponentProps<typeof Link>) {
  return (
    <Suspense fallback={<Link data-google-vignette="false" {...props} />}>
      <NavLinkInner {...props} />
    </Suspense>
  );
}
