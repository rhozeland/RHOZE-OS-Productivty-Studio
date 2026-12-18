import { describe, expect, it } from "vitest";
import { SOLSTALGIA_PITCH_ID } from "@/lib/pitch-demos";
import {
  blankWorkspaceProject,
  resolveWorkspaceGrid,
  sampleWorkspaceProjects,
  workspaceEditPath,
  workspaceInitials,
  workspaceStatusLabel,
  type WorkspaceProject,
} from "@/lib/workspace-projects";

describe("workspace projects", () => {
  it("shows house samples when the person has no projects", () => {
    const grid = resolveWorkspaceGrid([]);
    expect(grid.usingSamples).toBe(true);
    expect(grid.items.map((item) => item.title)).toContain("Solstalgia Mall");
    expect(grid.items.every((item) => item.sample)).toBe(true);
  });

  it("keeps owned projects and hides the samples", () => {
    const owned: WorkspaceProject = {
      ...sampleWorkspaceProjects()[0],
      id: "mine",
      title: "My record",
      sample: false,
    };
    const grid = resolveWorkspaceGrid([owned]);
    expect(grid.usingSamples).toBe(false);
    expect(grid.items).toEqual([owned]);
  });

  it("opens the editor for a project, including a new draft", () => {
    expect(workspaceEditPath(SOLSTALGIA_PITCH_ID)).toBe(`/workspace/${SOLSTALGIA_PITCH_ID}/edit`);
    expect(workspaceEditPath("new")).toBe("/workspace/new/edit");
    expect(blankWorkspaceProject().status).toBe("draft");
    expect(workspaceStatusLabel("live")).toBe("Live");
    expect(workspaceInitials("Rhozeland, with Ezra and MARV")).toBe("RE");
  });
});
