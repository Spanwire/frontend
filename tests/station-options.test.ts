// A station picker's options (Spanwire #484): a machine's stations stand in one optgroup under the machine's name, every other station a
// plain option, each keeping its whole name because a closed picker shows only that.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StationOptions, type StationOption } from "@/app/sessions/StationOptions";

const opt = (value: string, label: string, machine: string | null, disabled?: boolean): StationOption => ({ value, label, machine, disabled });

/** The options as markup, drawn the way a native select shows them. */
const drawn = (options: StationOption[]) => renderToStaticMarkup(createElement(StationOptions, { options }));

describe("a machine's stations in a picker", () => {
  it("stands a machine's two stations in one optgroup under the machine's name, each with its whole name", () => {
    const html = drawn([opt("one", "Box One", "box"), opt("two", "Box Two", "box")]);
    expect(html.match(/<optgroup/g)).toHaveLength(1);
    expect(html).toContain('<optgroup label="box">');
    const open = html.indexOf('<optgroup label="box">');
    const close = html.indexOf("</optgroup>");
    const one = html.indexOf('value="one"');
    const two = html.indexOf('value="two"');
    expect(one).toBeGreaterThan(open);
    expect(one).toBeLessThan(close);
    expect(two).toBeGreaterThan(open);
    expect(two).toBeLessThan(close);
    expect(html).toContain(">Box One<");
    expect(html).toContain(">Box Two<");
  });

  it("gives no optgroup to a machine with a single station, nor to a station without a machine", () => {
    const html = drawn([opt("solo", "Laptop", "laptop"), opt("free", "Tablet", null)]);
    expect(html).not.toContain("<optgroup");
    expect(html).toContain(">Laptop<");
    expect(html).toContain(">Tablet<");
  });
});

describe("a picker's options kept as they come", () => {
  it("keeps a disabled option disabled", () => {
    const html = drawn([opt("on", "Box One", "box"), opt("off", "Box Two", "box", true)]);
    const tags = html.match(/<option[^>]*>/g) ?? [];
    expect(tags).toHaveLength(2);
    expect(tags[0]).not.toContain("disabled");
    expect(tags[1]).toContain("disabled");
  });

  it("keeps the order the options come in, a machine's group where its first station would stand", () => {
    const html = drawn([opt("c", "Box One", "box"), opt("a", "Laptop", null), opt("b", "Box Two", "box"), opt("d", "Tablet", null)]);
    const at = (value: string) => html.indexOf(`value="${value}"`);
    expect(at("c")).toBeLessThan(at("b"));
    expect(at("b")).toBeLessThan(at("a"));
    expect(at("a")).toBeLessThan(at("d"));
  });
});
