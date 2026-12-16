"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ApiError,
  downloadSignedDocument,
  fetchMyDocuments,
  formatFileSize,
  formatIndonesianDateTime,
  revokeDocument,
} from "@/lib/api";
import type { SignedDocument } from "@/types/api";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  const [documents, setDocuments] = useState<SignedDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // State Modal Konfirmasi Revoke
  const [revokeTarget, setRevokeTarget] = useState<SignedDocument | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [isRevoking, setIsRevoking] = useState(false);

  const loadDocuments = useCallback(async () => {
    setIsLoadingDocs(true);
    setErrorMessage(null);
    try {
      const list = await fetchMyDocuments();
      setDocuments(list);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat riwayat dokumen Anda."
      );
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=/dashboard");
      return;
    }
    if (user) {
      void loadDocuments();
    }
  }, [authLoading, user, router, loadDocuments]);

  const handleDownload = async (doc: SignedDocument) => {
    setDownloadingId(doc.doc_id);
    setErrorMessage(null);
    try {
      await downloadSignedDocument(doc.doc_id, doc.original_filename);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Gagal mengunduh dokumen."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyLink = async (doc: SignedDocument) => {
    try {
      await navigator.clipboard.writeText(doc.verify_url);
      setCopiedId(doc.doc_id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setErrorMessage("Gagal menyalin tautan verifikasi.");
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;

    setIsRevoking(true);
    setErrorMessage(null);
    try {
      const updated = await revokeDocument(revokeTarget.doc_id, revokeReason);
      setDocuments((prev) =>
        prev.map((d) => (d.doc_id === updated.doc_id ? updated : d))
      );
      setRevokeTarget(null);
      setRevokeReason("");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Gagal mencabut tanda tangan dokumen."
      );
    } finally {
      setIsRevoking(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm text-slate-600">Memuat dashboard Anda...</p>
      </div>
    );
  }

  const validCount = documents.filter((d) => d.status === "VALID").length;
  const revokedCount = documents.filter((d) => d.status === "REVOKED").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Header Dashboard */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Riwayat Dokumen Saya
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola seluruh dokumen PDF yang pernah Anda tanda tangani di ParafKu.
          </p>
        </div>

        <Link
          href="/sign"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Tanda Tangani Dokumen Baru
        </Link>
      </div>

      {/* Ringkasan Statistik */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Dokumen</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{documents.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-5">
          <p className="text-xs font-medium text-emerald-700">Status Aktif / Sah</p>
          <p className="mt-1 text-2xl font-bold text-emerald-800">{validCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-5">
          <p className="text-xs font-medium text-amber-700">Dicabut (Revoked)</p>
          <p className="mt-1 text-2xl font-bold text-amber-800">{revokedCount}</p>
        </div>
      </div>

      {errorMessage && (
        <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Daftar Dokumen */}
      <div className="mt-6">
        {isLoadingDocs ? (
          <div className="flex min-h-[220px] items-center justify-center rounded-3xl border border-slate-200 bg-white">
            <Loader2 className="mr-2 h-6 w-6 animate-spin text-indigo-600" />
            <span className="text-sm text-slate-600">Memuat daftar dokumen...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <FileSignature className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Belum ada dokumen yang ditandatangani
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
              Mulai tanda tangani dokumen PDF pertama Anda untuk mendapatkan segel
              kriptografi dan tautan verifikasi.
            </p>
            <Link
              href="/sign"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Tanda Tangani Dokumen
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {documents.map((doc) => {
              const isValid = doc.status === "VALID";
              return (
                <div
                  key={doc.doc_id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300 lg:flex-row lg:items-center"
                >
                  {/* Info Dokumen */}
                  <div className="flex min-w-0 items-start gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                        isValid
                          ? "bg-indigo-50 text-indigo-600"
                          : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      <FileText className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {doc.original_filename}
                        </h3>
                        {isValid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Aktif &amp; Sah
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Dicabut
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500">
                        Ditandatangani {formatIndonesianDateTime(doc.signed_at)} •{" "}
                        {doc.page_count} halaman • {formatFileSize(doc.file_size_bytes)}
                      </p>

                      <p className="font-mono text-[11px] text-slate-400">
                        ID: {doc.doc_id}
                      </p>

                      {doc.revoke_reason && (
                        <p className="text-xs text-amber-800">
                          Alasan pencabutan: {doc.revoke_reason}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Tombol Aksi */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <button
                      type="button"
                      disabled={downloadingId === doc.doc_id}
                      onClick={() => void handleDownload(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      {downloadingId === doc.doc_id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Unduh Ulang
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyLink(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      {copiedId === doc.doc_id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Tautan
                        </>
                      )}
                    </button>

                    <Link
                      href={`/verify/${doc.doc_id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Cek Status
                    </Link>

                    {isValid && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeTarget(doc);
                          setRevokeReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cabut Tanda Tangan
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Konfirmasi Cabut Tanda Tangan */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Cabut Tanda Tangan?
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tindakan ini tidak dapat dibatalkan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                aria-label="Tutup modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Jika Anda mencabut tanda tangan pada{" "}
              <strong className="text-slate-900">
                {revokeTarget.original_filename}
              </strong>
              , siapa pun yang memindai QR Code atau mengecek dokumen ini akan melihat
              peringatan status <strong className="text-amber-700">Kuning (Dicabut)</strong>.
            </p>

            <form onSubmit={handleConfirmRevoke} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="revoke-reason-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Alasan Pencabutan (Opsional)
                </label>
                <textarea
                  id="revoke-reason-input"
                  rows={3}
                  maxLength={500}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Contoh: Dokumen diganti dengan versi revisi terbaru."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={isRevoking}
                  onClick={() => setRevokeTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isRevoking}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {isRevoking ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4" />
                      Ya, Cabut Tanda Tangan
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
