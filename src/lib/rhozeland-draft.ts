/**
 * Maps a trusted rhozeland.com snapshot onto a RhozeOS pitch draft.
 */
import type { PitchWrite } from "@/lib/pitch-db";
import type { RhozelandSnapshot } from "@/lib/rhozeland-snapshot";

function fallbackDeadline() {
  const next = new Date();
  next.setDate(next.getDate() + 90);
  return next.toISOString().slice(0, 10);
}

function deadlineOf(snapshot: RhozelandSnapshot) {
  const pitch = snapshot.pitch;
  const raw = String(pitch && pitch.deadline_at ? pitch.deadline_at : "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return fallbackDeadline();
}

function httpsCover(url: string | null | undefined) {
  if (!url) return null;
  if (!/^https:\/\//i.test(url)) return null;
  return url;
}

function goalOf(snapshot: RhozelandSnapshot) {
  const pitch = snapshot.pitch;
  const goal = Number(pitch ? pitch.goal_cad : null);
  // A blank goal stays unset. Do not invent CA$1.
  if (!Number.isFinite(goal) || goal <= 0) return null;
  return goal;
}

function milestoneOf(row: { title?: string; due_on?: string | null }) {
  return {
    phase: "Production",
    title: String(row.title ? row.title : "Milestone").slice(0, 120),
    targetDate: String(row.due_on ? row.due_on : "").slice(0, 10),
    amountCad: "",
    percent: "",
  };
}

function milestonesOf(snapshot: RhozelandSnapshot): PitchWrite["milestones"] {
  const roadmap = snapshot.roadmap ? snapshot.roadmap : [];
  return roadmap.map(milestoneOf);
}

function projectTitle(snapshot: RhozelandSnapshot) {
  const project = snapshot.project;
  if (project && project.title) return project.title.slice(0, 120);
  return "Untitled project";
}

function projectSummary(snapshot: RhozelandSnapshot) {
  const project = snapshot.project;
  if (project && project.summary) return project.summary.slice(0, 4000);
  const pitch = snapshot.pitch;
  if (pitch && pitch.backers_get) return pitch.backers_get.slice(0, 4000);
  return "";
}

function projectCover(snapshot: RhozelandSnapshot) {
  const project = snapshot.project;
  return httpsCover(project ? project.cover_url : null);
}

export function draftFromSnapshot(snapshot: RhozelandSnapshot): PitchWrite {
  return {
    title: projectTitle(snapshot),
    summary: projectSummary(snapshot),
    cover: projectCover(snapshot),
    goalCad: goalOf(snapshot),
    deadline: deadlineOf(snapshot),
    rewards: [],
    tokenizeInterest: false,
    milestones: milestonesOf(snapshot),
  };
}
