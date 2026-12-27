// Which stations an agent may start sessions on, under its start switch (Spanwire #527): the bodies a click sends, the boxes the page
// shows, the stations the hub gives, and the change shown at once.
import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Station } from "@/app/agents/grants";
import type { SetAgentGrantsBody } from "@/client/hub-types";
import type { AgentGrants as Grants } from "@/client/types";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/agents", useSearchParams: () => new URLSearchParams() };
});

const { allStationsBody, grantSaver, oneStationBody, readStations, withChange } = await import("@/app/agents/grants");
const { StationBoxes } = await import("@/app/agents/StartStations");

const EN = copyFor("en");
const DE = copyFor("de");
const OFF: Grants = { start: false, startStations: null, read: "off", answer: "off", stop: "off" };
const noop = () => {};

afterEach(() => vi.unstubAllGlobals());

const STUDIO: Station = { id: "st1", name: "studio" };
const GARAGE: Station = { id: "st2", name: "garage" };
const started = (startStations: Grants["startStations"]): Grants => ({ ...OFF, start: true, startStations });
const esc = (s: string) => s.replace(/'/g, "&#x27;");

type Input = { name?: string; value?: string; checked?: boolean; disabled?: boolean; onChange: (e: { target: { checked: boolean } }) => void };
/** The inputs in what a node renders, the function components in it rendered too; a click is an input's onChange. */
function inputsIn(node: unknown): ReactElement<Input>[] {
  if (Array.isArray(node)) {
    return node.flatMap(inputsIn);
  }
  if (!isValidElement<Input & { children?: unknown }>(node)) {
    return [];
  }
  if (typeof node.type === "function") {
    return inputsIn((node.type as (props: unknown) => unknown)(node.props));
  }
  return [...(node.type === "input" ? [node] : []), ...inputsIn(node.props.children)];
}
/** The boxes as a list of inputs; what a click sends goes to `sent`. */
const boxes = (grants: Grants, stations: Station[] | undefined, sent: SetAgentGrantsBody[] = []) =>
  inputsIn(StationBoxes({ grants, stations, change: body => void sent.push(body), t: EN.agentGrants }));
const all = (list: ReactElement<Input>[]) => list.find(i => i.props.name === "grant-start-all-stations");
const one = (list: ReactElement<Input>[], id: string) => list.find(i => i.props.name === "grant-start-station" && i.props.value === id);
const press = (input: ReactElement<Input> | undefined, checked: boolean) => {
  expect(input).toBeDefined();
  input?.props.onChange({ target: { checked } });
};

describe("which stations an agent may start sessions on: the bodies a click sends", () => {
  it("are the bodies that the hub takes: all stations as null, else the ids, never an empty list", () => {
    expect(allStationsBody(true, [STUDIO, GARAGE])).toEqual({ start: true, startStations: null });
    expect(allStationsBody(false, [STUDIO, GARAGE])).toEqual({ start: true, startStations: ["st1", "st2"] });
    expect(allStationsBody(false, [])).toBeNull();
    expect(oneStationBody([STUDIO], "st2", true)).toEqual({ start: true, startStations: ["st1", "st2"] });
    expect(oneStationBody([STUDIO, GARAGE], "st1", false)).toEqual({ start: true, startStations: ["st2"] });
    expect(oneStationBody([STUDIO], "st1", false)).toBeNull();
  });

  it("send the all-stations change: null when checked, the stations as they are when unchecked", () => {
    const sent: SetAgentGrantsBody[] = [];
    press(all(boxes(started(null), [STUDIO, GARAGE], sent)), false);
    press(all(boxes(started([STUDIO]), [STUDIO, GARAGE], sent)), true);
    expect(sent).toEqual([
      { start: true, startStations: ["st1", "st2"] },
      { start: true, startStations: null },
    ]);
  });

  it("send each station's change with the list the agent has, and the only checked station can't be unchecked", () => {
    const sent: SetAgentGrantsBody[] = [];
    press(one(boxes(started([STUDIO]), [STUDIO, GARAGE], sent), "st2"), true);
    press(one(boxes(started([STUDIO, GARAGE]), [STUDIO, GARAGE], sent), "st1"), false);
    expect(sent).toEqual([
      { start: true, startStations: ["st1", "st2"] },
      { start: true, startStations: ["st2"] },
    ]);
    expect(one(boxes(started([STUDIO]), [STUDIO, GARAGE]), "st1")?.props.disabled).toBe(true);
    expect(one(boxes(started([STUDIO]), [STUDIO, GARAGE]), "st2")?.props.disabled).toBe(false);
    expect(one(boxes(started([STUDIO, GARAGE]), [STUDIO, GARAGE]), "st1")?.props.disabled).toBe(false);
  });
});

describe("which stations an agent may start sessions on: the boxes, and the change shown at once", () => {
  it("show the empty list's sentence above the stations, and the line on tasks below", () => {
    const page = (startStations: Grants["startStations"], t = EN) =>
      renderToStaticMarkup(createElement(StationBoxes, { grants: started(startStations), stations: [STUDIO, GARAGE], change: noop, t: t.agentGrants }));
    const out = page([]);
    expect(out).toContain(esc(EN.agentGrants.noStationLeft));
    expect(out.indexOf(esc(EN.agentGrants.noStationLeft))).toBeLessThan(out.indexOf("studio"));
    expect(out.indexOf("studio")).toBeLessThan(out.indexOf(esc(EN.agentGrants.tasksNote)));
    expect(out).not.toContain('checked=""');
    expect(page([], DE)).toContain(DE.agentGrants.noStationLeft);
    expect(page([STUDIO])).not.toContain(esc(EN.agentGrants.noStationLeft));
    expect(page(null)).not.toContain("studio");
  });

  it("disable 'all stations' while it is checked and there are no stations to uncheck it to, and show no stations before they are read", () => {
    const none = renderToStaticMarkup(createElement(StationBoxes, { grants: started(null), stations: [], change: noop, t: EN.agentGrants }));
    const box = none.match(/<input[^>]*>/)?.[0] ?? "";
    expect(box).toContain('name="grant-start-all-stations"');
    expect(box).toContain('checked=""');
    expect(box).toContain('disabled=""');
    const reading = renderToStaticMarkup(createElement(StationBoxes, { grants: started([STUDIO]), stations: undefined, change: noop, t: EN.agentGrants }));
    expect(reading).not.toContain('name="grant-start-station"');
    expect(reading).not.toContain('name="grant-start-all-stations" checked=""');
    expect(all(boxes(started([STUDIO]), undefined))?.props.disabled).toBe(false);
  });

  it("read the person's stations once, and none when the hub refuses", async () => {
    const asked = hub([200, { stations: [{ ...STUDIO, online: true }], sessions: [] }], [403, { error: "no", code: "forbidden" }]);
    expect(await readStations()).toEqual([STUDIO]);
    expect(await readStations()).toBeUndefined();
    expect(asked.map(([method, url]) => [method, url.includes("/sessions")])).toEqual([
      ["GET", true],
      ["GET", true],
    ]);
  });

  it("show a change at once, the stations named by their ids until the hub answers; off drops the list", async () => {
    hub([200, { agentId: "a1", grants: started([GARAGE]) }], [200, { agentId: "a1", grants: OFF }]);
    const shown: Grants[] = [];
    const save = grantSaver("a1", started([STUDIO]), g => shown.push(g));
    const sent = save({ start: true, startStations: ["st2"] });
    expect(shown).toEqual([started([{ id: "st2", name: "st2" }])]);
    expect(await sent).toBeNull();
    expect(shown.at(-1)).toEqual(started([GARAGE]));
    expect(await save({ start: false })).toBeNull();
    expect(shown.at(-1)).toEqual(OFF);
  });

  it("keep the list when a change leaves it out, and show all stations for a null list", () => {
    expect(withChange(started([STUDIO]), { read: "own" })).toEqual({ ...started([STUDIO]), read: "own" });
    expect(withChange(OFF, { start: true, startStations: null })).toEqual(started(null));
  });
});
