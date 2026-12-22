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
  it("keeps an empty account empty rather than showing house samples", () => {
    const grid = resolveWorkspaceGrid([], "owner");
    expect(grid.usingSamples).toBe(false);
    expect(grid.items).toEqual([]);
  });

  it("keeps owned projects and hides the samples", () => {
    const owned: WorkspaceProject = {
      ...sampleWorkspaceProjects()[0],
      id: "mine",
      title: "My record",
      sample: false,
      ownerId: "owner",
    };
    const grid = resolveWorkspaceGrid([owned], "owner");
    expect(grid.usingSamples).toBe(false);
    expect(grid.items).toEqual([owned]);
  });

  it("excludes public samples and projects shared by other owners", () => {
    const shared = { ...blankWorkspaceProject(), id: "shared", ownerId: "other", shared: true };
    expect(resolveWorkspaceGrid([...sampleWorkspaceProjects(), shared], "owner").items).toEqual([]);
  });

  it("shows no projects when signed out or after changing accounts", () => {
    const owned = { ...blankWorkspaceProject(), id: "mine", ownerId: "owner" };
    expect(resolveWorkspaceGrid([owned], null).items).toEqual([]);
    expect(resolveWorkspaceGrid([owned], "other").items).toEqual([]);
  });

  it("opens the editor for a project, including a new draft", () => {
    expect(workspaceEditPath(SOLSTALGIA_PITCH_ID)).toBe(`/workspace/${SOLSTALGIA_PITCH_ID}/edit`);
    expect(workspaceEditPath("new")).toBe("/workspace/new/edit");
    expect(blankWorkspaceProject().status).toBe("draft");
    expect(workspaceStatusLabel("live")).toBe("Live");
    expect(workspaceInitials("Rhozeland, with Ezra and MARV")).toBe("RE");
  });
});
