"use client";

// What the page puts into the thread's slots, and how the thread's parts read it.
import type { ComposerPrimitive, MessagePrimitive, ToolCallMessagePartComponent } from "@assistant-ui/react";
import { createContext, useContext, type ComponentProps, type ComponentType, type PropsWithChildren, type ReactNode } from "react";

/** A run of a message's parts, drawn together. */
export type ThreadGroupPart = MessagePrimitive.GroupedParts.GroupPart;

/** The parts of the thread the page draws its own way. Keep the object stable: each is a component. */
export type ThreadComponents = {
  Welcome: ComponentType;
  ToolFallback: ToolCallMessagePartComponent;
  ToolGroup: ComponentType<PropsWithChildren<{ group: ThreadGroupPart }>>;
};

/** What the page puts into the thread's slots. */
export type ThreadProps = {
  components: ThreadComponents;
  /** At the top of what scrolls. */
  header?: ReactNode;
  /** Beside the conversation on a wide screen. */
  aside?: ReactNode;
  /** Over the messages. */
  above?: ReactNode;
  /** Over the composer, staying with it at the foot. */
  footer?: ReactNode;
  /** Stands in for the composer. */
  composer?: ReactNode | undefined;
  /** At the start of the composer's action row. */
  composerStart?: ReactNode;
  /** Under the composer. */
  composerNotes?: ReactNode;
  inputProps?: ComponentProps<typeof ComposerPrimitive.Input>;
  /** The send button's tooltip. */
  sendHint?: string | undefined;
  /** While set, a stop button stands next to send: the runtime isn't told of the run, so that a message can be sent into it. */
  onStop?: (() => Promise<void>) | undefined;
};

/** The thread's slots, for its parts. */
export const THREAD = createContext<ThreadProps | null>(null);
/** The page's slots. */
export const useThread = () => useContext(THREAD)!;
