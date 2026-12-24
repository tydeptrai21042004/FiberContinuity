import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
// @ts-ignore plain JavaScript package entry
import { CompanionView } from "../packages/browser-sdk/react/index.js";
const render = (state: object) => renderToStaticMarkup(createElement(CompanionView as never, { companion: { state: () => state, subscribe: () => () => {} } } as never));
describe("SDK CompanionView", () => {
  it("shows a live balance and the background state", () => {
    const view = { balanceState: "fresh", capacityCKB: "5.00000000", address: "ckt1example" }, s1 = { status: "synced", view }, s2 = { status: "source-background", view };
    expect(render(s1)).toContain("5.00000000 CKB"); expect(render(s2)).toContain("source in background");
  });
  it("never shows a number without a current view", () => { const s = { status: "source-stale", view: null }; expect(render(s)).toContain("—"); expect(render(s)).not.toContain("CKB"); });
});
