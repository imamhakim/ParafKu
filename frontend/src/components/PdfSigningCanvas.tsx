"use client";

import React, { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Move,
  QrCode,
  Sparkles,
} from "lucide-react";
import type { ElementBoxPlacement } from "@/types/api";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface PdfSigningCanvasProps {
  pdfFile: File;
  signaturePreviewUrl: string | null;
  signaturePlacement: ElementBoxPlacement;
  qrPlacement: ElementBoxPlacement;
  onChangeSignaturePlacement: (next: ElementBoxPlacement) => void;
  onChangeQrPlacement: (next: ElementBoxPlacement) => void;
  onNumPagesLoaded: (totalPages: number) => void;
}

type DragTarget = "signature" | "qr";
type DragMode = "move" | "resize";

interface ActiveInteraction {
  target: DragTarget;
  mode: DragMode;
  startClientX: number;
  startClientY: number;
  initialBox: ElementBoxPlacement;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export default function PdfSigningCanvas({
  pdfFile,
  signaturePreviewUrl,
  signaturePlacement,
  qrPlacement,
  onChangeSignaturePlacement,
  onChangeQrPlacement,
  onNumPagesLoaded,
}: PdfSigningCanvasProps) {
  const [numPages, setNumPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageWidth, setPageWidth] = useState<number>(560);
  const [pageAspectRatio, setPageAspectRatio] = useState<number>(1.414); // A4 fallback

  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<ActiveInteraction | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const measured = Math.floor(el.clientWidth);
      if (measured > 200) {
        setPageWidth(Math.min(measured, 720));
      }
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const interaction = interactionRef.current;
      const overlay = overlayRef.current;
      if (!interaction || !overlay) return;

      const rect = overlay.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxPercent = ((e.clientX - interaction.startClientX) / rect.width) * 100;
      const dyPercent = ((e.clientY - interaction.startClientY) / rect.height) * 100;
      const init = interaction.initialBox;

      let nextBox: ElementBoxPlacement;

      if (interaction.mode === "move") {
        const nextX = clamp(init.x_percent + dxPercent, 0, 100 - init.width_percent);
        const nextY = clamp(init.y_percent + dyPercent, 0, 100 - init.height_percent);
        nextBox = {
          ...init,
          x_percent: Number(nextX.toFixed(2)),
          y_percent: Number(nextY.toFixed(2)),
        };
      } else {
        const minW = interaction.target === "qr" ? 7 : 10;
        const minH = interaction.target === "qr" ? 5 : 4;
        const nextW = clamp(init.width_percent + dxPercent, minW, 100 - init.x_percent);
        let nextH = clamp(init.height_percent + dyPercent, minH, 100 - init.y_percent);

        // Jaga kotak QR tetap mendekati rasio persegi 1:1 terhadap aspek halaman PDF
        if (interaction.target === "qr") {
          const squareHeightPercent = nextW / pageAspectRatio;
          nextH = clamp(squareHeightPercent, minH, 100 - init.y_percent);
        }

        nextBox = {
          ...init,
          width_percent: Number(nextW.toFixed(2)),
          height_percent: Number(nextH.toFixed(2)),
        };
      }

      if (interaction.target === "signature") {
        onChangeSignaturePlacement(nextBox);
      } else {
        onChangeQrPlacement(nextBox);
      }
    };

    const handlePointerUp = () => {
      interactionRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [onChangeQrPlacement, onChangeSignaturePlacement, pageAspectRatio]);

  const startInteraction = (
    e: React.PointerEvent,
    target: DragTarget,
    mode: DragMode
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const initialBox = target === "signature" ? signaturePlacement : qrPlacement;
    interactionRef.current = {
      target,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialBox,
    };
  };

  const bringElementsToCurrentPage = () => {
    if (signaturePlacement.page_number !== currentPage) {
      onChangeSignaturePlacement({ ...signaturePlacement, page_number: currentPage });
    }
    if (qrPlacement.page_number !== currentPage) {
      onChangeQrPlacement({ ...qrPlacement, page_number: currentPage });
    }
  };

  const signatureOnThisPage = signaturePlacement.page_number === currentPage;
  const qrOnThisPage = qrPlacement.page_number === currentPage;

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-6">
      {/* Toolbar Pratinjau PDF */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            2. Atur Posisi di Atas Dokumen PDF
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Geser kotak tanda tangan &amp; QR, lalu tarik sudut kanan bawah untuk mengubah ukuran.
          </p>
        </div>

        {/* Navigasi Halaman */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="Halaman sebelumnya"
            className="rounded-lg p-1 text-slate-700 hover:bg-white disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[96px] text-center text-xs font-semibold text-slate-700">
            Hal. {currentPage} dari {numPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            aria-label="Halaman berikutnya"
            className="rounded-lg p-1 text-slate-700 hover:bg-white disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Info lokasi halaman elemen */}
      {(!signatureOnThisPage || !qrOnThisPage) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
          <span>
            Posisi saat ini: Tanda tangan di <strong>Hal. {signaturePlacement.page_number}</strong>{" "}
            • QR Code di <strong>Hal. {qrPlacement.page_number}</strong>.
          </span>
          <button
            type="button"
            onClick={bringElementsToCurrentPage}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white transition hover:bg-indigo-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Pindahkan ke Halaman {currentPage}
          </button>
        </div>
      )}

      {/* Area Render PDF + Overlay Interaktif */}
      <div
        ref={containerRef}
        className="flex w-full justify-center overflow-hidden rounded-2xl bg-slate-100 p-2 sm:p-4"
      >
        <div
          className="relative shadow-md"
          style={{ width: pageWidth }}
        >
          <Document
            file={pdfFile}
            onLoadSuccess={({ numPages: total }) => {
              setNumPages(total);
              onNumPagesLoaded(total);
            }}
            loading={
              <div className="flex h-[520px] items-center justify-center rounded-xl bg-white text-sm text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
                Memuat pratinjau PDF...
              </div>
            }
            error={
              <div className="flex h-[320px] items-center justify-center rounded-xl bg-rose-50 px-6 text-center text-sm text-rose-700">
                Gagal memuat pratinjau PDF. Pastikan file PDF tidak rusak atau terenkripsi.
              </div>
            }
          >
            <Page
              pageNumber={currentPage}
              width={pageWidth}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              onLoadSuccess={(page) => {
                const viewport = page.getViewport({ scale: 1 });
                if (viewport.width > 0) {
                  setPageAspectRatio(viewport.height / viewport.width);
                }
              }}
            />
          </Document>

          {/* Overlay Persentase Koordinat */}
          <div
            ref={overlayRef}
            className="absolute inset-0 z-10 overflow-hidden rounded-xl"
          >
            {/* Kotak Tanda Tangan */}
            {signatureOnThisPage && (
              <div
                onPointerDown={(e) => startInteraction(e, "signature", "move")}
                style={{
                  left: `${signaturePlacement.x_percent}%`,
                  top: `${signaturePlacement.y_percent}%`,
                  width: `${signaturePlacement.width_percent}%`,
                  height: `${signaturePlacement.height_percent}%`,
                }}
                className="group absolute flex cursor-grab touch-none select-none items-center justify-center rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-500/5 p-1 transition-colors hover:bg-indigo-500/10 active:cursor-grabbing"
              >
                <span className="pointer-events-none absolute -top-5 left-0 inline-flex items-center gap-1 rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                  <Move className="h-2.5 w-2.5" />
                  Tanda Tangan
                </span>

                {signaturePreviewUrl ? (
                  <img
                    src={signaturePreviewUrl}
                    alt="Pratinjau Tanda Tangan"
                    draggable={false}
                    className="pointer-events-none h-full w-full object-contain"
                  />
                ) : (
                  <span className="pointer-events-none text-center text-[11px] font-medium text-indigo-700">
                    Buat tanda tangan di panel kiri
                  </span>
                )}

                {/* Handle Ubah Ukuran */}
                <button
                  type="button"
                  aria-label="Ubah ukuran tanda tangan"
                  onPointerDown={(e) => startInteraction(e, "signature", "resize")}
                  className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-indigo-600 shadow-sm"
                />
              </div>
            )}

            {/* Kotak QR Code */}
            {qrOnThisPage && (
              <div
                onPointerDown={(e) => startInteraction(e, "qr", "move")}
                style={{
                  left: `${qrPlacement.x_percent}%`,
                  top: `${qrPlacement.y_percent}%`,
                  width: `${qrPlacement.width_percent}%`,
                  height: `${qrPlacement.height_percent}%`,
                }}
                className="group absolute flex cursor-grab touch-none select-none flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-600 bg-white/90 p-1 shadow-xs transition-colors hover:bg-emerald-50/90 active:cursor-grabbing"
              >
                <span className="pointer-events-none absolute -top-5 left-0 inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                  <Move className="h-2.5 w-2.5" />
                  QR Verifikasi
                </span>

                <QrCode className="pointer-events-none h-3/4 w-3/4 text-slate-800" />

                <button
                  type="button"
                  aria-label="Ubah ukuran QR Code"
                  onPointerDown={(e) => startInteraction(e, "qr", "resize")}
                  className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-emerald-600 shadow-sm"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
