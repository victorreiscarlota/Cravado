import { ViewTransition, type ReactNode } from "react";

const SLIDE = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

/**
 * Wraps a page's content so in-site navigation slides it in the direction of travel
 * (see NavLink). Navigations without a direction, like the browser's back gesture,
 * which brings its own animation on phones, swap without one.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} default="none">
      {children}
    </ViewTransition>
  );
}
