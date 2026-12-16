"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Lock,
  ShieldAlert,
  User,
} from "lucide-react";
import { formatIndonesianDateTime } from "@/lib/api";
import type { CryptoDetails, TrafficLight } from "@/types/api";

interface VerificationResultCardProps {
  trafficLight: TrafficLight;
  headline: string;
  message: string;
  signerName?: string | null;
  originalFilename?: string | null;
  signedAt?: string | null;
  revokedAt?: string | null;
  revokeReason?: string | null;
  docId?: string | null;
  uploadedSha256?: string | null;
  cryptoDetails?: CryptoDetails | null;
}

const LIGHT_STYLES: Record<
  TrafficLight,
  {
    wrapper: string;
    badge: string;
    badgeText: string;
    iconBg: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  GREEN: {
    wrapper: "border-emerald-200 bg-emerald-50/70",
    badge: "bg-emerald-600 text-white",
    badgeText: "HIJAU • ASLI & VALID",
    iconBg: "bg-emerald-100 text-emerald-700",
    Icon: CheckCircle2,
  },
  YELLOW: {
    wrapper: "border-amber-200 bg-amber-50/80",
    badge: "bg-amber-500 text-white",
    badgeText: "KUNING • DICABUT",
    iconBg: "bg-amber-100 text-amber-700",
    Icon: AlertTriangle,
  },
  RED: {
    wrapper: "border-rose-200 bg-rose-50/80",
    badge: "bg-rose-600 text-white",
    badgeText: "MERAH • TIDAK VALID",
    iconBg: "bg-rose-100 text-rose-700",
    Icon: ShieldAlert,
  },
};

export function VerificationResultCard({
  trafficLight,
  headline,
  message,
  signerName,
  originalFilename,
  signedAt,
  revokedAt,
  revokeReason,
  docId,
  uploadedSha256,
  cryptoDetails,
}: VerificationResultCardProps) {
  const [showCrypto, setShowCrypto] = useState(false);
  const style = LIGHT_STYLES[trafficLight];
  const StatusIcon = style.Icon;

  return (
    <div className={`rounded-3xl border p-6 shadow-sm sm:p-8 ${style.wrapper}`}>
      {/* Header Status Lampu Lalu Lintas */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${style.iconBg}`}
        >
          <StatusIcon className="h-8 w-8" />
        </div>

        <div className="min-w-0 flex-1">
          <span
            className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide ${style.badge}`}
          >
            {style.badgeText}
          </span>
          <h2 className="mt-2.5 text-xl font-bold text-slate-900 sm:text-2xl">
            {headline}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{message}</p>
        </div>
      </div>

      {/* Ringkasan Informasi Ramah Pengguna */}
      {(signerName || originalFilename || signedAt || revokedAt) && (
        <div className="mt-6 grid gap-3 rounded-2xl border border-white/80 bg-white/90 p-5 sm:grid-cols-2">
          {signerName && (
            <div className="flex items-start gap-3">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-xs font-medium text-slate-500">Penanda Tangan</p>
                <p className="text-sm font-semibold text-slate-900">{signerName}</p>
              </div>
            </div>
          )}

          {originalFilename && (
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Judul File</p>
                <p className="truncate text-sm font-semibold text-slate-900">
                  {originalFilename}
                </p>
              </div>
            </div>
          )}

          {signedAt && (
            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <p className="text-xs font-medium text-slate-500">Waktu Tanda Tangan</p>
                <p className="text-sm font-medium text-slate-800">
                  {formatIndonesianDateTime(signedAt)}
                </p>
              </div>
            </div>
          )}

          {docId && (
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">ID Dokumen</p>
                <p className="truncate font-mono text-xs font-semibold text-slate-800">
                  {docId}
                </p>
              </div>
            </div>
          )}

          {revokedAt && (
            <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <p className="font-semibold">
                Dicabut pada: {formatIndonesianDateTime(revokedAt)}
              </p>
              {revokeReason && <p className="mt-1">Catatan penanda tangan: {revokeReason}</p>}
            </div>
          )}
        </div>
      )}

      {/* Accordion Detail Kriptografi */}
      {(cryptoDetails || uploadedSha256) && (
        <div className="mt-5">
          <button
            type="button"
            onClick={() => setShowCrypto((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300/80 bg-white/90 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white"
          >
            {showCrypto ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
            Lihat Detail Kriptografi
          </button>

          {showCrypto && (
            <div className="mt-3 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
              {cryptoDetails && (
                <div>
                  <span className="font-semibold text-slate-500">Algoritma Kunci:</span>{" "}
                  <span className="font-mono font-semibold text-slate-900">
                    {cryptoDetails.key_algorithm} + SHA-256
                  </span>
                </div>
              )}

              {uploadedSha256 && (
                <div>
                  <p className="font-semibold text-slate-500">
                    Hash SHA-256 File yang Diunggah:
                  </p>
                  <p className="mt-1 break-all rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                    {uploadedSha256}
                  </p>
                </div>
              )}

              {cryptoDetails && (
                <>
                  <div>
                    <p className="font-semibold text-slate-500">
                      Hash SHA-256 Dokumen Asli Tercatat:
                    </p>
                    <p className="mt-1 break-all rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                      {cryptoDetails.sha256_hash}
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-slate-500">
                      Tanda Tangan Digital (Base64):
                    </p>
                    <p className="mt-1 break-all rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                      {cryptoDetails.digital_signature}
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-slate-500">
                      Kunci Publik Penanda Tangan (PEM):
                    </p>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                      {cryptoDetails.public_key_pem}
                    </pre>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
