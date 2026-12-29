// A confirmation that has to outlive its form (web#147): said as a toast, not left to the form.
import { describe, expect, it, vi } from "vitest";
import { toasted } from "@/components/toasted";

const run = async (result: { ok: true; note?: string } | { ok: false; error: string }) => {
  const say = vi.fn();
  const shown = await toasted(async () => result, say)(null, new FormData());
  return { shown, said: say.mock.calls };
};

describe("a form that its own success removes", () => {
  it("says the note as a toast and leaves none to the form", async () => {
    expect(await run({ ok: true, note: "Added." })).toEqual({ shown: { ok: true }, said: [[true, "Added."]] });
  });

  it("leaves a refusal to the form, which is still there", async () => {
    expect(await run({ ok: false, error: "no" })).toEqual({ shown: { ok: false, error: "no" }, said: [] });
  });
});
