/**
 * Share card, QR, and copy buttons. Closed backing uses the neutral draft line.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { toPng } from "html-to-image";
import { Button } from "@/components/ui/button";
import type { PitchRow } from "@/lib/pitch-db";
import { pitchQrUrl, pitchShareUrl } from "@/lib/pitch-studio";
import {
  pitchBackingOpen,
  shareKitAnnouncement,
  shareKitBackingLine,
  shareKitQrAlt,
} from "@/lib/pitch-seller";
import {
  backQrFilename,
  backQrPngDataUrl,
  backQrPreviewDataUrl,
  backQrSvgMarkup,
  downloadHref,
  downloadTextFile,
} from "@/lib/pitch-qr";

export function ShareKit({ row, onNote }: { row: PitchRow; onNote: (note: string) => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState("");
  const shareUrl = pitchShareUrl(row.slug || row.id, window.location);
  const qrPayload = pitchQrUrl(shareUrl);
  const backingOpen = pitchBackingOpen(row);
  const announcement = shareKitAnnouncement(row.title, shareUrl, backingOpen);
  const slug = row.slug || row.id;

  const copy = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  };

  const downloadCard = async () => {
    if (!cardRef.current) return;
    try {
      const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2 });
      downloadHref(`${row.slug || "pitch"}-share.png`, dataUrl);
      setCopied("image");
    } catch {
      onNote("The share image could not be saved. Copy the link instead.");
    }
  };

  return (
    <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-[#231F20]/10">
      <h2 className="font-display text-2xl">Share kit</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
        <ShareCard cardRef={cardRef} row={row} backingOpen={backingOpen} />
        <ShareQr payload={qrPayload} slug={slug} backingOpen={backingOpen} copied={copied} onCopied={setCopied} onNote={onNote} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("link", shareUrl); }}>{copied === "link" ? "Copied" : "Copy link"}</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void copy("draft", announcement); }}>{copied === "draft" ? "Copied" : "Copy announcement"}</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadCard(); }}>{copied === "image" ? "Saved" : "Download image"}</Button>
      </div>
    </section>
  );
}

function ShareCard({
  cardRef,
  row,
  backingOpen,
}: {
  cardRef: RefObject<HTMLDivElement>;
  row: PitchRow;
  backingOpen: boolean;
}) {
  return (
    <div ref={cardRef} className="overflow-hidden rounded-[20px] bg-[#F4F6F7] text-[#231F20]">
      {row.cover && <img src={row.cover} alt="" className="aspect-[16/9] w-full object-cover" />}
      <div className="p-4">
        {/* Dark mode paints this chip ink. The title needs the ink class so it remaps to off-white. */}
        <p className="font-display text-2xl leading-tight text-[#231F20]">{row.title}</p>
        <p className="mt-1 text-sm font-light text-[#231F20]/70">{shareKitBackingLine(backingOpen)}</p>
        <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[#231F20]/45">rhozeland.app</p>
      </div>
    </div>
  );
}

function ShareQr({
  payload,
  slug,
  backingOpen,
  copied,
  onCopied,
  onNote,
}: {
  payload: string;
  slug: string;
  backingOpen: boolean;
  copied: string;
  onCopied: (label: string) => void;
  onNote: (note: string) => void;
}) {
  const [qrSrc, setQrSrc] = useState("");
  useEffect(() => {
    let cancelled = false;
    void backQrPreviewDataUrl(payload).then((src) => {
      if (!cancelled) setQrSrc(src);
    }).catch(() => {
      if (!cancelled) setQrSrc(qrFallback(payload));
    });
    return () => { cancelled = true; };
  }, [payload]);

  const downloadPng = async () => {
    try {
      downloadHref(backQrFilename(slug, "png"), await backQrPngDataUrl(payload));
      onCopied("qr-png");
    } catch {
      onNote("The QR PNG could not be saved.");
    }
  };

  const downloadSvg = async () => {
    try {
      downloadTextFile(backQrFilename(slug, "svg"), await backQrSvgMarkup(payload), "image/svg+xml");
      onCopied("qr-svg");
    } catch {
      onNote("The QR SVG could not be saved.");
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <QrImage src={qrSrc} alt={shareKitQrAlt(backingOpen)} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadPng(); }}>{copied === "qr-png" ? "Saved PNG" : "Download PNG"}</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => { void downloadSvg(); }}>{copied === "qr-svg" ? "Saved SVG" : "Download SVG"}</Button>
      </div>
    </div>
  );
}

function QrImage({ src, alt }: { src: string; alt: string }) {
  if (!src) return <div className="h-36 w-36 rounded-2xl bg-white ring-1 ring-[#231F20]/10" aria-hidden="true" />;
  return <img src={src} alt={alt} className="h-36 w-36 rounded-2xl bg-white ring-1 ring-[#231F20]/10" />;
}

function qrFallback(payload: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=12&data=${encodeURIComponent(payload)}`;
}
