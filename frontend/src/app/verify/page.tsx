"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  FileCheck2,
  FileUp,
  Loader2,
  Search,
  ShieldCheck,
} from "lucide-react";
import { VerificationResultCard } from "@/components/VerificationResultCard";
import { ApiError, verifyByUpload } from "@/lib/api";
import type { VerifyUploadResponse } from "@/types/api";

export default function VerifyPage() {
  const router = useRouter();

  const [isDragging, setIsDragging] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [checkedFilename, setCheckedFilename] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyUploadResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [lookupDocId, setLookupDocId] = useState("");

  const processPdfVerification = async (file: File | undefined) => {
    setErrorMessage(null);
    setResult(null);
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("Ukuran file maksimal 15 MB.");
      return;
    }

    setCheckedFilename(file.name);
    setIsChecking(true);
    try {
      const response = await verifyByUpload(file);
      setResult(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Gagal memverifikasi dokumen. Silakan coba lagi.");
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleLookupById = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupDocId.trim();
    if (!cleaned) return;
    // Mendukung jika pengguna menempelkan URL penuh atau hanya ID dokumennya
    const match = cleaned.match(/\/verify\/([^/?#]+)/i);
    const targetId = match ? match[1] : cleaned;
    router.push(`/verify/${encodeURIComponent(targetId)}`);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Header */}
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-4 w-4" />
          Verifikasi Publik • Tanpa Perlu Login
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Cek Keaslian Dokumen PDF
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
          Seret dan lepas file PDF yang Anda terima. Kami akan mencocokkan sidik jari
          digitalnya untuk memastikan dokumen asli dan tidak pernah dimodifikasi.
        </p>
      </div>

      {/* Area Drag-and-Drop Verifikasi PDF */}
      <div className="mt-10 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void processPdfVerification(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition ${
            isDragging
              ? "border-emerald-500 bg-emerald-50/70"
              : "border-slate-300 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/30"
          }`}
        >
          {isChecking ? (
            <>
              <Loader2 className="mb-3 h-10 w-10 animate-spin text-emerald-600" />
              <p className="text-base font-semibold text-slate-900">
                Memeriksa integritas {checkedFilename}...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Menghitung SHA-256 &amp; mencocokkan tanda tangan kriptografi
              </p>
            </>
          ) : (
            <>
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
                <FileUp className="h-7 w-7" />
              </div>
              <p className="text-base font-semibold text-slate-900">
                Seret &amp; lepas file PDF bertanda tangan di sini
              </p>
              <p className="mt-1 text-sm text-slate-500">
                atau klik untuk memilih file dari perangkat Anda
              </p>
            </>
          )}

          <input
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => void processPdfVerification(e.target.files?.[0])}
          />
        </label>

        {errorMessage && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Hasil Verifikasi Lampu Lalu Lintas */}
        {result && (
          <div className="mt-6">
            <VerificationResultCard
              trafficLight={result.traffic_light}
              headline={result.headline}
              message={result.message}
              signerName={result.signer_name}
              originalFilename={result.original_filename || checkedFilename}
              signedAt={result.signed_at}
              revokedAt={result.revoked_at}
              revokeReason={result.revoke_reason}
              docId={result.doc_id}
              uploadedSha256={result.uploaded_sha256}
              cryptoDetails={result.crypto_details}
            />
          </div>
        )}
      </div>

      {/* Pencarian Opsional via ID Dokumen */}
      <div className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <form
          onSubmit={handleLookupById}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 sm:shrink-0">
            <FileCheck2 className="h-4 w-4 text-indigo-600" />
            Punya ID atau Tautan Verifikasi?
          </div>
          <div className="flex flex-1 gap-2">
            <input
              type="text"
              value={lookupDocId}
              onChange={(e) => setLookupDocId(e.target.value)}
              placeholder="Tempel ID dokumen atau URL /verify/..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <Search className="h-4 w-4" />
              Cek ID
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
