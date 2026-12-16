"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  FileUp,
  Loader2,
  QrCode,
  ShieldAlert,
} from "lucide-react";
import { VerificationResultCard } from "@/components/VerificationResultCard";
import { ApiError, verifyByDocId, verifyByUpload } from "@/lib/api";
import type { PublicDocumentMetadata, VerifyUploadResponse } from "@/types/api";

export default function VerifyDocByIdPage() {
  const params = useParams<{ docId: string }>();
  const docId = typeof params?.docId === "string" ? params.docId : "";

  const [metadata, setMetadata] = useState<PublicDocumentMetadata | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isCheckingFile, setIsCheckingFile] = useState(false);
  const [uploadResult, setUploadResult] = useState<VerifyUploadResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!docId) return;
    let active = true;

    const loadMetadata = async () => {
      setLoadingMeta(true);
      setNotFoundMessage(null);
      try {
        const data = await verifyByDocId(docId);
        if (active) setMetadata(data);
      } catch (err) {
        if (active) {
          setNotFoundMessage(
            err instanceof ApiError
              ? err.message
              : "Dokumen tidak ditemukan dalam sistem."
          );
        }
      } finally {
        if (active) setLoadingMeta(false);
      }
    };

    void loadMetadata();
    return () => {
      active = false;
    };
  }, [docId]);

  const handleCheckFileIntegrity = async (file: File | undefined) => {
    setUploadError(null);
    setUploadResult(null);
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setUploadError("Ukuran file PDF maksimal 15 MB.");
      return;
    }

    setIsCheckingFile(true);
    try {
      const res = await verifyByUpload(file, docId);
      setUploadResult(res);
    } catch (err) {
      setUploadError(
        err instanceof ApiError
          ? err.message
          : "Gagal memeriksa file PDF. Silakan coba lagi."
      );
    } finally {
      setIsCheckingFile(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/verify"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Ke Halaman Verifikasi Utama
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
          <QrCode className="h-3.5 w-3.5 text-indigo-600" />
          Catatan QR Dokumen
        </span>
      </div>

      {loadingMeta ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <Loader2 className="mb-3 h-8 w-8 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">
            Mengambil catatan keaslian dokumen...
          </p>
        </div>
      ) : notFoundMessage ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Catatan Dokumen Tidak Ditemukan
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-rose-800">
            {notFoundMessage}
          </p>
          <Link
            href="/verify"
            className="mt-6 inline-flex items-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Cek Menggunakan File PDF
          </Link>
        </div>
      ) : (
        metadata && (
          <div className="space-y-6">
            {/* Kartu Status Dokumen (dari QR / ID) atau Hasil Cocok File */}
            {uploadResult ? (
              <VerificationResultCard
                trafficLight={uploadResult.traffic_light}
                headline={uploadResult.headline}
                message={uploadResult.message}
                signerName={uploadResult.signer_name || metadata.signer_name}
                originalFilename={
                  uploadResult.original_filename || metadata.original_filename
                }
                signedAt={uploadResult.signed_at || metadata.signed_at}
                revokedAt={uploadResult.revoked_at || metadata.revoked_at}
                revokeReason={uploadResult.revoke_reason || metadata.revoke_reason}
                docId={metadata.doc_id}
                uploadedSha256={uploadResult.uploaded_sha256}
                cryptoDetails={uploadResult.crypto_details || metadata.crypto_details}
              />
            ) : (
              <VerificationResultCard
                trafficLight={metadata.traffic_light}
                headline={metadata.headline}
                message={metadata.message}
                signerName={metadata.signer_name}
                originalFilename={metadata.original_filename}
                signedAt={metadata.signed_at}
                revokedAt={metadata.revoked_at}
                revokeReason={metadata.revoke_reason}
                docId={metadata.doc_id}
                cryptoDetails={metadata.crypto_details}
              />
            )}

            {/* Dropzone Cepat untuk Mencocokkan Integritas File PDF Asli */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-lg font-bold text-slate-900">
                Cocokkan File PDF Anda dengan Catatan Ini
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Untuk memastikan file PDF yang Anda pegang tidak pernah diubah 1 bit pun
                dari aslinya, seret file PDF tersebut ke area di bawah ini.
              </p>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleCheckFileIntegrity(e.dataTransfer.files?.[0]);
                }}
                className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition ${
                  isDragging
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30"
                }`}
              >
                {isCheckingFile ? (
                  <>
                    <Loader2 className="mb-2 h-8 w-8 animate-spin text-indigo-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Membandingkan hash SHA-256 &amp; tanda tangan digital...
                    </p>
                  </>
                ) : (
                  <>
                    <FileUp className="mb-2.5 h-8 w-8 text-indigo-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      Seret &amp; lepas file PDF untuk mencocokkan keasliannya
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      atau klik untuk memilih file PDF
                    </p>
                  </>
                )}

                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) =>
                    void handleCheckFileIntegrity(e.target.files?.[0])
                  }
                />
              </label>

              {uploadError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
