import { describe, expect, it } from "vitest";
import { boardMediaType, boardRect, canEditWorkspaceBoard, inspirationUrl } from "./workspace-smartboard";

describe("SmartBoard inspiration", () => {
  it("only lets the board creator edit while the workspace is in edit mode", () => {
    expect(canEditWorkspaceBoard(true, "creator", "creator")).toBe(true);
    expect(canEditWorkspaceBoard(true, "creator", "collaborator")).toBe(false);
    expect(canEditWorkspaceBoard(false, "creator", "creator")).toBe(false);
    expect(canEditWorkspaceBoard(true, undefined, undefined)).toBe(false);
  });
  it("accepts pictures and videos", () => {
    expect(boardMediaType(new File(["photo"], "photo.png", { type: "image/png" }))).toBe("image");
    expect(boardMediaType(new File(["clip"], "clip.mp4", { type: "video/mp4" }))).toBe("video");
  });
  it("rejects non-media and oversized uploads", () => {
    expect(() => boardMediaType(new File(["text"], "notes.txt", { type: "text/plain" }))).toThrow();
    expect(() => boardMediaType(new File([new Uint8Array(20 * 1024 * 1024 + 1)], "big.mp4", { type: "video/mp4" }))).toThrow();
  });
  it("only accepts web inspiration links", () => {
    expect(inspirationUrl(" https://example.com/idea ")).toBe("https://example.com/idea");
    expect(() => inspirationUrl("javascript:alert(1)")).toThrow();
  });
  it("keeps arranged cards inside the canvas", () => {
    expect(boardRect({ position_x: -20, position_y: 2000, item_width: 300, item_height: 200 })).toEqual({ x: 0, y: 1600, w: 300, h: 200 });
    expect(boardRect({}, 1)).toEqual({ x: 360, y: 40, w: 280, h: 300 });
  });
});