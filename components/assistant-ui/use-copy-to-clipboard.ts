"use client";

// assistant-ui's copy hook (registry: use-copy-to-clipboard).
import { useEffect, useRef, useState } from "react";

const COPIED_MS = 3000;

/** Puts text on the clipboard, and says for a moment that it did. */
export function useCopyToClipboard() {
  const [isCopied, setIsCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copyToClipboard = (value: string) => {
    // A page that isn't served securely has no clipboard.
    navigator.clipboard?.writeText(value).then(
      () => {
        clearTimeout(timer.current);
        setIsCopied(true);
        timer.current = setTimeout(() => setIsCopied(false), COPIED_MS);
      },
      () => {},
    );
  };

  return { isCopied, copyToClipboard };
}
