// Loads the page before when the person scrolls up to the top of the conversation, as a chat does (#268); assistant-ui's button over the
// turns does it too, and its viewport keeps what they read in place. Only a scroll of theirs up loads, so a short conversation whose top is
// in view from the start doesn't read every page by itself.
import { useAui, useAuiState } from "@assistant-ui/react";
import { useEffect, useRef } from "react";

/** Calls `onTop` when the person scrolls `box` up until `el` comes into view; the box scrolling itself down doesn't count. */
function watchScrollUp(box: Element, el: Element, onTop: () => void) {
  let last = box.scrollTop;
  let up = false;
  const scrolled = () => {
    up = up || box.scrollTop < last;
    last = box.scrollTop;
  };
  box.addEventListener("scroll", scrolled, { passive: true });
  const seen = new IntersectionObserver(entries => {
    if (up && entries.some(e => e.isIntersecting)) {
      up = false;
      onTop();
    }
  });
  seen.observe(el);
  return () => {
    seen.disconnect();
    box.removeEventListener("scroll", scrolled);
  };
}

/** The ref of the mark over the turns: once it comes into view by a scroll up, the page before is loaded. */
export function useEarlierOnScroll() {
  const top = useRef<HTMLDivElement>(null);
  const aui = useAui();
  const hasEarlier = useAuiState(s => s.thread.hasEarlier);
  const loading = useAuiState(s => s.thread.isLoadingEarlier);
  useEffect(() => {
    const el = top.current;
    const box = el?.closest('[data-slot="aui_thread-viewport"]');
    if (!el || !box || !hasEarlier || loading) {
      return undefined;
    }
    return watchScrollUp(box, el, () => aui.thread.loadEarlier());
  }, [aui, hasEarlier, loading]);
  return top;
}
