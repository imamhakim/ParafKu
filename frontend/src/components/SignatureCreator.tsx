"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { Eraser, PenTool, Type, UploadCloud } from "lucide-react";
import type { SignatureMode } from "@/types/api";

interface SignatureCreatorProps {
  defaultName: string;
  onSignatureChange: (pngBlob: Blob | null, previewUrl: string | null, mode: SignatureMode) => void;
}

const HANDWRITING_FONTS = [
  { id: "dancing", label: "Klasik Elegan", cssVar: "--font-dancing", sampleSize: 64 },
  { id: "caveat", label: "Pena Natural", cssVar: "--font-caveat", sampleSize: 68 },
  { id: "pacifico", label: "Tebal Ekspresif", cssVar: "--font-pacifico", sampleSize: 52 },
] as const;

const INK_COLORS = [
  { id: "slate", label: "Hitam Pekat", hex: "#0F172A" },
  { id: "indigo", label: "Biru Tinta", hex: "#1E3A8A" },
] as const;

/**
 * Memangkas piksel transparan di tepi kanvas agar kotak tanda tangan pas dan proporsional.
 */
function trimTransparentCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const ctx = sourceCanvas.getContext("2d");
  if (!ctx) return null;

  const { width, height } = sourceCanvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const padding = 12;
  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const trimmed = document.createElement("canvas");
  trimmed.width = cropW;
  trimmed.height = cropH;
  const trimmedCtx = trimmed.getContext("2d");
  if (!trimmedCtx) return null;

  trimmedCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export function SignatureCreator({
  defaultName,
  onSignatureChange,
}: SignatureCreatorProps) {
  const [activeTab, setActiveTab] = useState<SignatureMode>("draw");
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);

  // State mode Gambar di Kanvas
  const sigPadRef = useRef<SignatureCanvas | null>(null);
  const padWrapperRef = useRef<HTMLDivElement | null>(null);
  const [padWidth, setPadWidth] = useState<number>(360);

  // State mode Ketik Nama
  const [typedName, setTypedName] = useState<string>(defaultName || "Nama Anda");
  const [selectedFontId, setSelectedFontId] = useState<(typeof HANDWRITING_FONTS)[number]["id"]>("dancing");
  const fontPreviewRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  // State mode Upload PNG
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const previewUrlRef = useRef<string | null>(null);

  const publishSignature = useCallback(
    (blob: Blob | null, mode: SignatureMode) => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      if (!blob) {
        onSignatureChange(null, null, mode);
        return;
      }
      const nextUrl = URL.createObjectURL(blob);
      previewUrlRef.current = nextUrl;
      onSignatureChange(blob, nextUrl, mode);
    },
    [onSignatureChange]
  );

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  // Mengatur lebar kanvas mengikuti container tanpa mereset ukuran saat tidak perlu
  useEffect(() => {
    const el = padWrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      const measured = Math.floor(el.clientWidth);
      if (measured > 120) {
        setPadWidth(measured);
      }
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleDrawEnd = useCallback(async () => {
    const pad = sigPadRef.current;
    if (!pad || pad.isEmpty()) {
      publishSignature(null, "draw");
      return;
    }
    const rawCanvas = pad.getCanvas();
    const trimmed = trimTransparentCanvas(rawCanvas);
    if (!trimmed) {
      publishSignature(null, "draw");
      return;
    }
    const blob = await canvasToPngBlob(trimmed);
    publishSignature(blob, "draw");
  }, [publishSignature]);

  const handleClearCanvas = () => {
    sigPadRef.current?.clear();
    publishSignature(null, "draw");
  };

  // Render teks nama ke PNG transparan setiap kali teks, font, atau warna berubah pada tab 'type'
  useEffect(() => {
    if (activeTab !== "type") return;

    let cancelled = false;
    const renderTypedSignature = async () => {
      const text = typedName.trim();
      if (!text) {
        publishSignature(null, "type");
        return;
      }

      if (typeof document !== "undefined" && "fonts" in document) {
        await document.fonts.ready;
      }
      if (cancelled) return;

      const fontSpec =
        HANDWRITING_FONTS.find((f) => f.id === selectedFontId) || HANDWRITING_FONTS[0];
      const probeEl = fontPreviewRefs.current[fontSpec.id];
      const computedFamily = probeEl
        ? window.getComputedStyle(probeEl).fontFamily
        : "cursive";

      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = 760;
      tempCanvas.height = 240;
      const ctx = tempCanvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);

      let fontSize = fontSpec.sampleSize * 1.4;
      ctx.font = `${fontSize}px ${computedFamily}`;
      while (ctx.measureText(text).width > 680 && fontSize > 28) {
        fontSize -= 4;
        ctx.font = `${fontSize}px ${computedFamily}`;
      }

      ctx.fillStyle = inkColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, tempCanvas.width / 2, tempCanvas.height / 2);

      const trimmed = trimTransparentCanvas(tempCanvas);
      if (!trimmed || cancelled) {
        if (!cancelled) publishSignature(null, "type");
        return;
      }

      const blob = await canvasToPngBlob(trimmed);
      if (!cancelled) {
        publishSignature(blob, "type");
      }
    };

    void renderTypedSignature();
    return () => {
      cancelled = true;
    };
  }, [activeTab, typedName, selectedFontId, inkColor, publishSignature]);

  const handleTabSwitch = (nextTab: SignatureMode) => {
    setActiveTab(nextTab);
    setUploadError(null);
    if (nextTab === "draw") {
      void handleDrawEnd();
    } else if (nextTab === "upload") {
      setUploadedName(null);
      publishSignature(null, "upload");
    }
  };

  const handleUploadPng = async (file: File | undefined) => {
    setUploadError(null);
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setUploadError("Mohon pilih file gambar PNG atau JPG yang valid.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Ukuran gambar tanda tangan maksimal 5 MB.");
      return;
    }

    // Normalisasi ke PNG via canvas agar kompatibel dengan semua browser & PyMuPDF
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(imgUrl);
        return;
      }
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(imgUrl);
      const blob = await canvasToPngBlob(canvas);
      setUploadedName(file.name);
      publishSignature(blob, "upload");
    };
    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      setUploadError("Gambar tidak dapat dibaca. Pastikan file tidak rusak.");
    };
    img.src = imgUrl;
  };

  return (
    <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">1. Buat Tanda Tangan</h3>

        {activeTab !== "upload" && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">Tinta:</span>
            {INK_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                title={color.label}
                onClick={() => setInkColor(color.hex)}
                className={`h-5 w-5 rounded-full border-2 transition ${
                  inkColor === color.hex
                    ? "scale-110 border-indigo-500 ring-2 ring-indigo-200"
                    : "border-slate-200"
                }`}
                style={{ backgroundColor: color.hex }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Tab 3 Opsi Tanda Tangan */}
      <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => handleTabSwitch("draw")}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
            activeTab === "draw"
              ? "bg-white text-indigo-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <PenTool className="h-3.5 w-3.5" />
          Gambar
        </button>
        <button
          type="button"
          onClick={() => handleTabSwitch("type")}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
            activeTab === "type"
              ? "bg-white text-indigo-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Type className="h-3.5 w-3.5" />
          Ketik Nama
        </button>
        <button
          type="button"
          onClick={() => handleTabSwitch("upload")}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition ${
            activeTab === "upload"
              ? "bg-white text-indigo-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <UploadCloud className="h-3.5 w-3.5" />
          Upload PNG
        </button>
      </div>

      {/* Opsi 1: Kanvas Gambar */}
      {activeTab === "draw" && (
        <div>
          <div
            ref={padWrapperRef}
            className="overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70"
          >
            <SignatureCanvas
              ref={sigPadRef}
              penColor={inkColor}
              minWidth={1.6}
              maxWidth={3.2}
              onEnd={handleDrawEnd}
              canvasProps={{
                width: padWidth,
                height: 170,
                className: "block w-full cursor-crosshair touch-none",
              }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Goreskan tanda tangan di area kotak atas.
            </span>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-rose-600"
            >
              <Eraser className="h-3.5 w-3.5" />
              Bersihkan
            </button>
          </div>
        </div>
      )}

      {/* Opsi 2: Ketik Nama dengan 3 Pilihan Font Tulisan Tangan */}
      {activeTab === "type" && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="typed-signature-input"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Ketik Nama Anda
            </label>
            <input
              id="typed-signature-input"
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              maxLength={40}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-600">
              Pilih Gaya Tulisan Tangan
            </span>
            <div className="grid gap-2">
              {HANDWRITING_FONTS.map((font) => {
                const selected = selectedFontId === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => setSelectedFontId(font.id)}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-left transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-100"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                    }`}
                  >
                    <span
                      ref={(el) => {
                        fontPreviewRefs.current[font.id] = el;
                      }}
                      className="truncate text-2xl"
                      style={{
                        fontFamily: `var(${font.cssVar}), cursive`,
                        color: inkColor,
                      }}
                    >
                      {typedName.trim() || "Nama Anda"}
                    </span>
                    <span className="ml-3 shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shadow-xs">
                      {font.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Opsi 3: Upload PNG */}
      {activeTab === "upload" && (
        <div>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
            <UploadCloud className="mb-2 h-8 w-8 text-indigo-500" />
            <span className="text-sm font-semibold text-slate-800">
              {uploadedName ? uploadedName : "Pilih file gambar tanda tangan"}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Disarankan format PNG berlatar belakang transparan (maks. 5 MB)
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleUploadPng(e.target.files?.[0])}
            />
          </label>
          {uploadError && (
            <p className="mt-2 text-xs font-medium text-rose-600">{uploadError}</p>
          )}
        </div>
      )}
    </div>
  );
}
