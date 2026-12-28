// The send box's logic (#124, part of WEB #119): one box sends something into a workspace — its text, and "To": any free agent makes it a
// task, a chosen agent a message there. All the hub's calls live in this .ts module (ADR 0073); SendBox.tsx only renders what they answer.
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { follow } from "@/client/hub";
import type { Chat, Party, Reachable, SessionsList } from "@/client/types";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { keyOf } from "../messages/party";
import { sendChat, type Done } from "../messages/messages";
import { postTask } from "./actions";
import type { TasksCopy } from "./board";
import { taskAgents, taskStations, type TaskInput } from "./tasks";

/** The longest text the box takes (the hub's limit, as a task's and a message's). */
export const MAX_TEXT = 20_000;

/** What the box will send: a task for any free agent, or a message to the agent "To" names. */
export type SendKind = "task" | "message";

/** What the box takes: `post` posts a task (the board's add), `t` the copy, `workspace` the fixed destination, `workspaces` the list to ask
 * for first (WEB #123). */
export type SendBoxInput = {
  post: (input: TaskInput) => Promise<Done<unknown>>;
  t: TasksCopy;
  workspace?: { id: string; name: string };
  workspaces?: { id: string; name: string }[];
};

/** Which of the two the box will send: "To" empty, a task; an agent's key, a message to it. */
export function sendKind(to: string): SendKind {
  return to ? "message" : "task";
}

/** Whether the box can send now: something written, nothing on the way, and — where the workspace must be chosen first (WEB #123) — one
 * chosen. */
export function canSend(input: { text: string; pending: boolean; workspace: string; asked: boolean }): boolean {
  return Boolean(input.text.trim()) && !input.pending && (!input.asked || Boolean(input.workspace));
}

/** The recipient "To" names in the directory, by its key; undefined when the agent isn't listed any more. */
export function partyFor(directory: Reachable[], to: string): Party | undefined {
  const hit = directory.find(d => keyOf(d) === to);
  return hit ? { agent: hit.agent, person: hit.person } : undefined;
}

/** The chat's directory as recipients, as the Messages page lists them; with a workspace named, only the agents listed in it (WEB #124). */
export function directoryOf(chat: Chat | null, workspace: string | undefined): Reachable[] {
  if (!chat) {
    return [];
  }
  return chat.directory.filter(d => !workspace || d.workspaces.some(w => w.id === workspace));
}

/** The agents to write to, live from the chat's stream; `workspace` an id to keep only the agents listed in it. */
export function useDirectory(workspace: string | undefined): Reachable[] {
  const [chat, setChat] = useState<Chat | null>(null);
  useEffect(() => follow("/api/live/messages", { chat: setChat }), []);
  return useMemo(() => directoryOf(chat, workspace), [chat, workspace]);
}

/** The stations and coding agents a send box away from a board offers (the Overview's): the person's stations, live, as the board's list
 * them. */
export function useSendOptions() {
  const [list, setList] = useState<SessionsList>({ stations: [], sessions: [] });
  useEffect(() => follow("/api/live/sessions", { sessions: setList }), []);
  const stations = useMemo(() => taskStations(list.stations), [list]);
  return { stations, agents: taskAgents(stations) };
}

/** Posts a task to the workspace `workspace` names, for a send box that stands away from a board (the Overview's). */
export function postInto(workspace: { id: string; name: string }) {
  return (input: TaskInput) => postTask({ ...input, workspace: workspace.id });
}

/** What the box holds when it sends: the text, "To", the directory to find that agent in, the task's folded choices, the workspace, `post`
 * to post a task with, and the words for an agent gone from the list. */
export type SendState = {
  kind: SendKind;
  text: string;
  to: string;
  directory: Reachable[];
  station: string;
  agent: string;
  workspace: string | undefined;
  post: (input: TaskInput) => Promise<Done<unknown>>;
  gone: string;
};

/** Sends what the box holds: a task through `post`, or a message through the hub to the party "To" names, each with the text trimmed; the
 * words for an agent gone from the list, or the hub's own answer. */
export async function deliver(state: SendState): Promise<Done<unknown>> {
  const where = state.workspace ? { workspace: state.workspace } : {};
  const text = state.text.trim();
  if (state.kind === "message") {
    const party = partyFor(state.directory, state.to);
    if (!party) {
      return { ok: false, error: state.gone };
    }
    return sendChat({ to: [party], text, ...where });
  }
  return state.post({ text, station: state.station, agent: state.agent, ...where });
}

/** What a send leaves in the box: once it worked, `text` is "" — the field emptied; a refusal keeps the text (null) and shows the hub's
 * reason. */
export function afterSend(r: Done<unknown>): { text: string | null; error: string | null } {
  return r.ok ? { text: "", error: null } : { text: null, error: r.error };
}

/** The box's state: the text, "To", the workspace (where it must be chosen first), the task's folded choices, and sending — which empties
 * the text and says so; a refusal keeps the text and shows the hub's reason. */
export function useSend(input: SendBoxInput) {
  const { post, t } = input;
  const say = useToast();
  const asked = !input.workspace && (input.workspaces?.length ?? 0) > 0;
  const [text, setText] = useState("");
  const [to, setTo] = useState("");
  const [chosen, setWorkspace] = useState("");
  const [station, setStation] = useState("");
  const [agent, setAgent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const into = input.workspace?.id ?? (asked ? chosen : undefined);
  const directory = useDirectory(into || undefined);
  const kind = sendKind(to);
  // Another workspace lists other agents, so "To" starts over with it.
  const setChosen = (id: string) => {
    setWorkspace(id);
    setTo("");
  };
  const ready = canSend({ text, pending, workspace: into ?? "", asked });
  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!ready) {
      return;
    }
    setPending(true);
    const r = await deliver({ kind, text, to, directory, station, agent, workspace: into, post, gone: t.sendGone });
    setPending(false);
    const next = afterSend(r);
    if (next.text === null) {
      setError(next.error);
      return;
    }
    setText(next.text);
    setError(null);
    say(true, kind === "task" ? t.posted : t.sentMessage);
  }
  return { text, setText, to, setTo, chosen, setChosen, station, setStation, agent, setAgent, pending, error, submit, directory, kind, asked, ready };
}

/** The short line under the field that says which of the two the box will send: a task, or a message naming the agent "To" picked. */
export function sendNote(kind: SendKind, t: TasksCopy, directory: Reachable[], to: string): string {
  if (kind === "task") {
    return t.sendWillBeTask;
  }
  const name = partyFor(directory, to)?.agent ?? to.split("@")[0] ?? "";
  return fill(t.sendWillBeMessage, { name });
}

/** The workspace's name for the label: the fixed one, else the chosen one on the board of every workspace (WEB #123); null when there is
 * none to name. */
export function sendName(
  workspace: { id: string; name: string } | undefined,
  workspaces: { id: string; name: string }[] | undefined,
  chosen: string,
): string | null {
  return workspace?.name ?? workspaces?.find(w => w.id === chosen)?.name ?? null;
}
