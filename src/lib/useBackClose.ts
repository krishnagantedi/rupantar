"use client";

import { useEffect, useRef } from "react";

/*
 * The phone's Back button (and the browser's) closes the top overlay first, instead of leaving the page.
 * Each open overlay adds one history entry; Back pops it and closes only the top one.
 */
type Entry = { close: () => void; popped: boolean };
const stack: Entry[] = [];
let ignore = 0;
let listening = false;

function onPop() {
  if (ignore > 0) {
    ignore--;
    return;
  }
  const top = stack.pop();
  if (!top) return;
  top.popped = true;
  top.close();
}

/** Call in an overlay that is mounted while open. Back closes it; closing it any other way removes its entry. */
export function useBackClose(close: () => void, enabled = true) {
  const ref = useRef(close);
  useEffect(() => {
    ref.current = close;
  });
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    const href = window.location.href;
    const entry: Entry = { close: () => ref.current(), popped: false };
    window.history.pushState(window.history.state, "", href);
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      // Closed with a button: drop the entry it added, unless the app has already moved to another page
      if (!entry.popped && window.location.href === href) {
        ignore++;
        window.history.back();
      }
    };
  }, [enabled]);
}
