"use client";

// assistant-ui's hook for an attachment's picture (registry: use-attachment-src), for images only.
import { useAuiState } from "@assistant-ui/react";
import { useEffect, useState } from "react";

/** The address of a picked file while it is shown: made on commit and given back with the component. */
function useFileSrc(file: File | undefined) {
  const [entry, setEntry] = useState<{ file: File; url: string }>();

  useEffect(() => {
    if (!file) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    // The address is a browser resource: allocating and revoking it, and forgetting a revoked one, belong to the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEntry({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (entry && entry.file === file) {
    return entry.url;
  }
  return undefined;
}

/** Where to show this attachment's image from: the picked file, else what the message carries. */
export function useAttachmentSrc(): string | undefined {
  const file = useAuiState(s => s.attachment.file);
  const sent = useAuiState(s => s.attachment.content?.find(c => c.type === "image")?.image);
  return useFileSrc(file) ?? sent;
}
