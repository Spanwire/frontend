// What the copied assistant-ui components say. The registry writes its English into the markup; this app is bilingual, so the copies read
// every word from here and the page provides its own (our one addition to each of them).
import { createContext, useContext } from "react";

/** Every word the copied components show or say to a screen reader; the defaults are the registry's own. */
export const THREAD_WORDS = {
  conversation: "Conversation",
  composer: "Message input",
  loading: "Loading conversation",
  loadEarlier: "Load earlier messages",
  loadingEarlier: "Loading earlier messages",
  scrollToBottom: "Scroll to bottom",
  you: "You said",
  agent: "Assistant said",
  thought: "Reasoning",
  result: "Result:",
  copy: "Copy",
  send: "Send message",
  stop: "Stop generating",
  dictate: "Start voice input",
  stopDictating: "Stop voice input",
  addImages: "Add Attachment",
  previewImage: "Preview of {name}",
  close: "Close",
  sentImage: "Preview of the image",
  removeImage: "Remove {name}",
  loadImage: "Load from {host}",
};

/** Those words, in one language. */
export type ThreadWords = typeof THREAD_WORDS;

/** The page's words for the copied components. */
export const WORDS = createContext<ThreadWords>(THREAD_WORDS);

/** The words for where this is drawn. */
export const useWords = () => useContext(WORDS);
