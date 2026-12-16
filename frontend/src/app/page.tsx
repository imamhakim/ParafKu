import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileSignature,
  LockKeyhole,
  QrCode,
  Sparkles,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
      {/* Hero Section */}
      <section className="mx-auto max-w-3xl text-center">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50 px-4 py-1.5 text-xs font-semibold text-indigo-700">
          <Sparkles className="h-3.5 w-3.5" />
          Tanda Tangan Digital Mandiri &amp; Anti-Manipulasi
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-tight">
          Tanda tangani dokumen PDF dengan tenang,{" "}
          <span className="text-indigo-600">verifikasi keasliannya dalam sekejap.</span>
        </h1>
        <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
          Tidak perlu mengerti istilah teknis kriptografi. Cukup unggah dokumen Anda,
          letakkan tanda tangan, dan setiap perubahan sekecil apa pun akan langsung
          terdeteksi secara otomatis.
        </p>
      </section>

      {/* Dua Kartu Aksi Utama */}
      <section className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-2">
        <Link
          href="/sign"
          className="group relative flex flex-col justify-between rounded-3xl border border-indigo-100 bg-white p-8 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-xl hover:shadow-indigo-100/60"
        >
          <div>
            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20 transition-transform group-hover:scale-105">
              <FileSignature className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              Tanda Tangani Dokumen
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Unggah file PDF, buat atau unggah tanda tangan Anda, atur posisi beserta
              kode QR verifikasi, lalu unduh dokumen yang sudah disegel secara sah.
            </p>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
            <span className="text-xs font-medium text-slate-500">
              3 langkah mudah • Perlu akun
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 transition-transform group-hover:translate-x-1">
              Mulai Sekarang
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>
        </Link>

        <Link
          href="/verify"
          className="group relative flex flex-col justify-between rounded-3xl border border-emerald-100 bg-white p-8 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-100/60"
        >
          <div>
            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20 transition-transform group-hover:scale-105">
              <FileCheck2 className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              Cek Keaslian Dokumen
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Terima file PDF bertanda tangan? Unggah dokumen atau masukkan ID verifikasi
              untuk memastikan isi dokumen 100% utuh dan belum pernah diubah.
            </p>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
            <span className="text-xs font-medium text-emerald-700">
              Terbuka untuk umum • Tanpa login
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 transition-transform group-hover:translate-x-1">
              Periksa Dokumen
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>
        </Link>
      </section>

      {/* Ringkasan Cara Kerja Ramah */}
      <section className="mx-auto mt-16 max-w-5xl rounded-3xl border border-slate-200/80 bg-white/80 p-8 sm:p-10">
        <div className="mb-8 text-center">
          <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
            Mengapa tanda tangan di ParafKu aman?
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Perlindungan kriptografi bekerja otomatis di balik layar tanpa merepotkan Anda.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <h4 className="font-semibold text-slate-900">Kunci Otomatis &amp; Pribadi</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Saat mendaftar, sistem langsung membuatkan kunci kriptografi unik yang
              tersimpan terenkripsi di server.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h4 className="font-semibold text-slate-900">Deteksi Perubahan 1 Bit</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Setiap dokumen disegel dengan sidik jari SHA-256. Jika ada satu huruf atau
              angka yang diubah, status langsung merah.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <QrCode className="h-5 w-5" />
            </div>
            <h4 className="font-semibold text-slate-900">QR Code &amp; Kontrol Penuh</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Siapa pun dapat memindai QR pada dokumen untuk mengecek status sah, dan Anda
              bisa mencabut tanda tangan kapan saja.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
