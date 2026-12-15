/**
 * One-page media kit built in the browser from the pitch that is already on screen.
 */
import { jsPDF } from "jspdf";
import { formatCad } from "@/lib/backer-format";
import type { SponsorPackage } from "@/lib/pitch-db";
import type { PitchRow } from "@/lib/pitch-db";
import type { TrackWork } from "@/lib/pitch-demos";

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
  if (track.length) {
    doc.setFont("helvetica", "bold");
    doc.text("Track record", 48, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    for (const work of track) {
      const count = work.views ?? work.impressions;
      if (count == null) continue;
      const line = `${work.title}: ${count.toLocaleString("en-CA")} ${work.source}`;
      doc.text(line, 48, y);
      y += 14;
    }
    y += 12;
  }
  if (packages.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Brand packages", 48, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    for (const item of packages) {
      doc.text(`${item.name}  ${formatCad(item.amount_cad)}`, 48, y);
      y += 14;
      for (const line of item.deliverables) {
        doc.text(`- ${line}`, 60, y);
        y += 13;
      }
      y += 6;
    }
  }
  doc.setFontSize(11);
  doc.text("Rhozeland team  collab@rhozeland.com", 48, 740);
  doc.save(`${pitch.slug || "pitch"}-media-kit.pdf`);
}
