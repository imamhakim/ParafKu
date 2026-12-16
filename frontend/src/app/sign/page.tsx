"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  History,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { SignatureCreator } from "@/components/SignatureCreator";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  downloadSignedDocument,
  formatFileSize,
  formatIndonesianDateTime,
  signDocument,
} from "@/lib/api";
import type {
  ElementBoxPlacement,
  SignatureMode,
  SignedDocument,
} from "@/types/api";

const PdfSigningCanvas = dynamic(
  () => import("@/components/PdfSigningCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[520px] items-center justify-center rounded-3xl border border-slate-200 bg-white text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Menyiapkan pratinjau PDF...
      </div>
    ),
  }
);

const INITIAL_SIGNATURE_BOX: ElementBoxPlacement = {
  page_number: 1,
  x_percent: 60,
  y_percent: 74,
  width_percent: 28,
  height_percent: 10,
};

const INITIAL_QR_BOX: ElementBoxPlacement = {
  page_number: 1,
  x_percent: 8,
  y_percent: 74,
  width_percent: 13,
  height_percent: 9.2,
};

const STEPS = [
  { number: 1, title: "Unggah PDF" },
  { number: 2, title: "Tanda Tangan & Posisi" },
  { number: 3, title: "Selesai & Unduh" },
] as const;

export default function SignDocumentPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState<string | null>(null);
  const [signatureMode, setSignatureMode] = useState<SignatureMode>("draw");

  const [signaturePlacement, setSignaturePlacement] =
    useState<ElementBoxPlacement>(INITIAL_SIGNATURE_BOX);
  const [qrPlacement, setQrPlacement] =
    useState<ElementBoxPlacement>(INITIAL_QR_BOX);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSigning, setIsSigning] = useState(false);
  const [signedResult, setSignedResult] = useState<SignedDocument | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=/sign");
    }
  }, [authLoading, user, router]);

  const handleSignatureChange = useCallback(
    (blob: Blob | null, previewUrl: string | null, mode: SignatureMode) => {
      setSignatureBlob(blob);
      setSignaturePreviewUrl(previewUrl);
      setSignatureMode(mode);
    },
    []
  );

  const validateAndSelectPdf = (file: File | undefined) => {
    setErrorMessage(null);
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setErrorMessage("Mohon unggah file dengan format PDF (.pdf).");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMessage("Ukuran file PDF maksimal 15 MB.");
      return;
    }

    setPdfFile(file);
    setSignaturePlacement(INITIAL_SIGNATURE_BOX);
    setQrPlacement(INITIAL_QR_BOX);
  };

  const handleDropPdf = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    validateAndSelectPdf(e.dataTransfer.files?.[0]);
  };

  const handleSubmitSigning = async () => {
    setErrorMessage(null);
    if (!pdfFile) {
      setErrorMessage("Pilih file PDF terlebih dahulu.");
      return;
    }
    if (!signatureBlob) {
      setErrorMessage(
        "Buat, ketik, atau unggah gambar tanda tangan Anda sebelum menyegel dokumen."
      );
      return;
    }

    setIsSigning(true);
    try {
      const result = await signDocument(pdfFile, signatureBlob, {
        signature: signaturePlacement,
        qr_code: qrPlacement,
        signature_mode: signatureMode,
      });
      setSignedResult(result);
      setStep(3);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Gagal memproses tanda tangan dokumen. Silakan coba kembali.");
      }
    } finally {
      setIsSigning(false);
    }
  };

  const handleDownloadResult = async () => {
    if (!signedResult) return;
    setIsDownloading(true);
    try {
      await downloadSignedDocument(signedResult.doc_id, signedResult.original_filename);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Gagal mengunduh file PDF."
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyVerifyLink = async () => {
    if (!signedResult) return;
    try {
      await navigator.clipboard.writeText(signedResult.verify_url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setErrorMessage("Tidak dapat menyalin tautan secara otomatis.");
    }
  };

  const handleResetFlow = () => {
    setStep(1);
    setPdfFile(null);
    setSignatureBlob(null);
    setSignaturePreviewUrl(null);
    setSignedResult(null);
    setErrorMessage(null);
    setSignaturePlacement(INITIAL_SIGNATURE_BOX);
    setQrPlacement(INITIAL_QR_BOX);
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm text-slate-600">Memeriksa sesi akun Anda...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Header & Stepper 3 Langkah */}
      <div className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Tanda Tangani Dokumen PDF
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Penanda tangan aktif: <strong className="text-slate-900">{user.full_name}</strong>
          </p>
        </div>

        {/* Indikator Stepper */}
        <ol className="flex items-center gap-2 sm:gap-3">
          {STEPS.map((item, idx) => {
            const done = step > item.number;
            const current = step === item.number;
            return (
              <React.Fragment key={item.number}>
                <li className="flex items-center gap-2">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                      done
                        ? "bg-emerald-600 text-white"
                        : current
                        ? "bg-indigo-600 text-white ring-4 ring-indigo-100"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {done ? <Check className="h-4 w-4" /> : item.number}
                  </span>
                  <span
                    className={`hidden text-xs font-semibold sm:inline ${
                      current
                        ? "text-indigo-700"
                        : done
                        ? "text-emerald-700"
                        : "text-slate-500"
                    }`}
                  >
                    {item.title}
                  </span>
                </li>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`h-0.5 w-6 rounded sm:w-10 ${
                      step > item.number ? "bg-emerald-500" : "bg-slate-200"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </ol>
      </div>

      {errorMessage && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* LANGKAH 1: Unggah File PDF */}
      {step === 1 && (
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-10">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-bold text-slate-900">
              Langkah 1: Pilih Dokumen PDF
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Unggah file PDF yang ingin Anda bubuhi tanda tangan digital dan QR Code.
            </p>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropPdf}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition ${
              isDraggingFile
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30"
            }`}
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <FileUp className="h-7 w-7" />
            </div>
            <p className="text-base font-semibold text-slate-900">
              Seret dan lepas file PDF di sini
            </p>
            <p className="mt-1 text-sm text-slate-500">
              atau klik untuk memilih file dari perangkat Anda (maks. 15 MB)
            </p>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => validateAndSelectPdf(e.target.files?.[0])}
            />
          </label>

          {pdfFile && (
            <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {pdfFile.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    {formatFileSize(pdfFile.size)} • Siap diproses
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPdfFile(null)}
                aria-label="Hapus file PDF"
                className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-8 flex justify-end">
            <button
              type="button"
              disabled={!pdfFile}
              onClick={() => {
                setErrorMessage(null);
                setStep(2);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Lanjut ke Atur Tanda Tangan
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* LANGKAH 2: Buat Tanda Tangan & Atur Posisi di Pratinjau PDF */}
      {step === 2 && pdfFile && (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Panel Kiri: Pembuat Tanda Tangan & Tombol Segel */}
          <div className="space-y-5 lg:col-span-5">
            <SignatureCreator
              defaultName={user.full_name}
              onSignatureChange={handleSignatureChange}
            />

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">
                3. Konfirmasi &amp; Segel Dokumen
              </h3>
              <dl className="mt-3 space-y-2 text-xs text-slate-600">
                <div className="flex justify-between gap-2">
                  <dt>File PDF:</dt>
                  <dd className="max-w-[200px] truncate font-semibold text-slate-900">
                    {pdfFile.name}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Jumlah Halaman:</dt>
                  <dd className="font-semibold text-slate-900">{totalPages} halaman</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Letak Tanda Tangan:</dt>
                  <dd className="font-semibold text-indigo-700">
                    Halaman {signaturePlacement.page_number}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Letak QR Verifikasi:</dt>
                  <dd className="font-semibold text-emerald-700">
                    Halaman {qrPlacement.page_number}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row lg:flex-col">
                <button
                  type="button"
                  disabled={!signatureBlob || isSigning}
                  onClick={handleSubmitSigning}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSigning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyegel &amp; Menghitung Hash...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Segel &amp; Tanda Tangani PDF
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isSigning}
                  onClick={() => setStep(1)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Ganti File PDF
                </button>
              </div>
            </div>
          </div>

          {/* Panel Kanan: Pratinjau PDF Interaktif */}
          <div className="lg:col-span-7">
            <PdfSigningCanvas
              pdfFile={pdfFile}
              signaturePreviewUrl={signaturePreviewUrl}
              signaturePlacement={signaturePlacement}
              qrPlacement={qrPlacement}
              onChangeSignaturePlacement={setSignaturePlacement}
              onChangeQrPlacement={setQrPlacement}
              onNumPagesLoaded={setTotalPages}
            />
          </div>
        </div>
      )}

      {/* LANGKAH 3: Layar Sukses */}
      {step === 3 && signedResult && (
        <div className="mx-auto max-w-2xl rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h2 className="text-2xl font-bold text-slate-900">
            Dokumen Berhasil Ditandatangani!
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Tanda tangan visual, QR Code verifikasi, dan segel kriptografi Ed25519 telah
            disematkan secara permanen pada dokumen Anda.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left text-sm">
            <dl className="space-y-2.5">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-slate-500">Nama Dokumen</dt>
                <dd className="font-semibold text-slate-900">
                  {signedResult.original_filename}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-slate-500">ID Verifikasi</dt>
                <dd className="font-mono text-xs font-semibold text-indigo-700">
                  {signedResult.doc_id}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-slate-500">Waktu Penyegelan</dt>
                <dd className="font-medium text-slate-800">
                  {formatIndonesianDateTime(signedResult.signed_at)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Tombol Aksi Utama */}
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownloadResult}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Unduh PDF Bertanda Tangan
            </button>

            <button
              type="button"
              onClick={handleCopyVerifyLink}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Tautan Verifikasi Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Salin Tautan Verifikasi
                </>
              )}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-6 text-sm">
            <Link
              href={`/verify/${signedResult.doc_id}`}
              className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-700"
            >
              <ExternalLink className="h-4 w-4" />
              Lihat Halaman Verifikasi
            </Link>
            <span className="text-slate-300">•</span>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900"
            >
              <History className="h-4 w-4" />
              Ke Dashboard Riwayat
            </Link>
            <span className="text-slate-300">•</span>
            <button
              type="button"
              onClick={handleResetFlow}
              className="font-medium text-slate-600 hover:text-indigo-600"
            >
              Tanda Tangani Dokumen Lain
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
