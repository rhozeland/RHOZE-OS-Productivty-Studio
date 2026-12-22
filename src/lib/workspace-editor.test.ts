import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { blankWorkspaceProject, type WorkspaceProject } from "@/lib/workspace-projects";
import {
  canRemovePhase,
  canSetStatus,
  detailsProblem,
  lifecycleIndex,
  lifecycleSteps,
  nextPhase,
  workspaceAccess,
  type TeamPerson,
  type WorkspacePhase,
} from "@/lib/workspace-editor";

const project: WorkspaceProject = { ...blankWorkspaceProject(), id: "p1", kind: "project", status: "active", ownerId: "owner" };
const person = (userId: string, canEdit: boolean, kind: TeamPerson["kind"] = "collaborator"): TeamPerson => ({
  userId, name: userId, avatar: null, kind, role: kind, canEdit, fixed: false,
});
const phase = (id: string, done: boolean): WorkspacePhase => ({ id, title: id, note: "", date: null, status: done ? "completed" : "pending", done, sort: 0 });

describe("who can edit a workspace project", () => {
  it("lets the owner edit", () => {
    expect(workspaceAccess(project, "owner", [])).toMatchObject({ isOwner: true, canEdit: true });
  });

  it("keeps collaborators and brands view-only until the owner allows them", () => {
    const team = [person("collab", false), person("brand", false, "brand")];
    expect(workspaceAccess(project, "collab", team).canEdit).toBe(false);
    expect(workspaceAccess(project, "brand", team).canEdit).toBe(false);
  });

  it("lets a collaborator or brand edit once the owner allows it, without making them the owner", () => {
    const team = [person("collab", true), person("brand", true, "brand")];
    expect(workspaceAccess(project, "collab", team)).toMatchObject({ isOwner: false, canEdit: true });
    expect(workspaceAccess(project, "brand", team)).toMatchObject({ isOwner: false, canEdit: true });
  });

  it("never lets a guest, a stranger or anyone on a house sample edit", () => {
    expect(workspaceAccess(project, null, []).canEdit).toBe(false);
    expect(workspaceAccess(project, "stranger", [person("collab", true)]).canEdit).toBe(false);
    expect(workspaceAccess({ ...project, sample: true, ownerId: null }, "anyone", [person("anyone", true)]).canEdit).toBe(false);
  });
});

describe("status steps and roadmap", () => {
  it("marks the current step and adds an unusual status as its own step", () => {
    expect(lifecycleIndex(project)).toBe(1);
    expect(lifecycleSteps({ kind: "pitch", status: "missed" }).map((step) => step.key)).toEqual(["draft", "live", "funded", "missed"]);
  });

  it("only lets a project's status be set by hand, and only by someone who can edit", () => {
    const owner = workspaceAccess(project, "owner", []);
    expect(canSetStatus(project, owner)).toBe(true);
    expect(canSetStatus({ ...project, kind: "pitch" }, owner)).toBe(false);
    expect(canSetStatus(project, workspaceAccess(project, "stranger", []))).toBe(false);
  });

  it("points Next at the first unfinished phase", () => {
    expect(nextPhase([phase("a", true), phase("b", false), phase("c", false)])).toMatchObject({ position: 2, phase: { id: "b" } });
    expect(nextPhase([phase("a", true)])).toBeNull();
  });

  it("keeps the phases of a live pitch and requires a title", () => {
    expect(canRemovePhase({ ...project, kind: "pitch", status: "live" })).toBe(false);
    expect(canRemovePhase({ ...project, kind: "pitch", status: "draft" })).toBe(true);
    expect(detailsProblem({ title: " ", goal: "" })).toBe("Give the project a title.");
    expect(detailsProblem({ title: "Xmas song", goal: "abc" })).toBe("The goal must be a number.");
    expect(detailsProblem({ title: "Xmas song", goal: "500" })).toBeNull();
  });
});
