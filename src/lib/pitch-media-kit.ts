/**
 * One-page media kit built in the browser from the pitch that is already on screen.
 */
import { jsPDF } from "jspdf";
import { formatCad } from "@/lib/backer-format";
import type { SponsorPackage } from "@/lib/pitch-db";
import type { PitchRow } from "@/lib/pitch-db";
import type { TrackWork } from "@/lib/pitch-demos";

function trackLine(work: TrackWork): string | null {
  const count = work.views ?? work.impressions;
  if (count == null) return null;
  return `${work.title}: ${count.toLocaleString("en-CA")} ${work.source}`;
}

function writeTrack(doc: jsPDF, track: TrackWork[], y: number): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Track record", 48, y);
  let next = y + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  for (const work of track) {
    const line = trackLine(work);
    if (!line) continue;
    doc.text(line, 48, next);
    next += 14;
  }
  return next + 12;
}

function writePackages(doc: jsPDF, packages: SponsorPackage[], y: number): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Brand packages", 48, y);
  let next = y + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  for (const item of packages) {
    doc.text(`${item.name}  ${formatCad(item.amount_cad)}`, 48, next);
    next += 14;
    for (const line of item.deliverables) {
      doc.text(`- ${line}`, 60, next);
      next += 13;
    }
    next += 6;
  }
  return next;
}

export function downloadMediaKit(pitch: PitchRow, track: TrackWork[], packages: SponsorPackage[]) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  let y = 56;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text(pitch.title, 48, y);
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const summary = doc.splitTextToSize(pitch.summary || "", 520);
  doc.text(summary, 48, y);
  y += summary.length * 14 + 16;
  doc.setFontSize(12);
  doc.text(`Goal ${formatCad(pitch.goal_cad)}`, 48, y);
  y += 28;
  if (track.length) y = writeTrack(doc, track, y);
  if (packages.length) writePackages(doc, packages, y);
  doc.setFontSize(11);
  doc.text("Rhozeland team  collab@rhozeland.com", 48, 740);
  doc.save(`${pitch.slug || "pitch"}-media-kit.pdf`);
}
