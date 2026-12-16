import type { Metadata } from "next";
import {
  Caveat,
  Dancing_Script,
  JetBrains_Mono,
  Pacifico,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const dancingScript = Dancing_Script({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-dancing",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-caveat",
  display: "swap",
});

const pacifico = Pacifico({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-pacifico",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ParafKu — Tanda Tangan Digital & Verifikasi Keaslian PDF",
  description:
    "Bubuhkan tanda tangan digital berbasis kriptografi asimetris dan verifikasi keaslian dokumen PDF dengan mudah dan aman.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${jakarta.variable} ${jetbrainsMono.variable} ${dancingScript.variable} ${caveat.variable} ${pacifico.variable}`}
    >
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-slate-200/80 bg-white py-6">
              <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
                <p>
                  ParafKu — Penyegelan dokumen PDF dengan SHA-256 &amp; Kriptografi Asimetris Ed25519.
                </p>
                <p>Semua proses penyegelan &amp; verifikasi berjalan di server mandiri Anda.</p>
              </div>
            </footer>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
