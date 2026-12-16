import type {
  AuthTokenResponse,
  PublicDocumentMetadata,
  SignedDocument,
  SigningPlacementPayload,
  User,
  VerifyUploadResponse,
} from "@/types/api";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

const TOKEN_STORAGE_KEY = "parafku_access_token";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      if (typeof first?.msg === "string") {
        return first.msg;
      }
    }
  } catch {
    // Abaikan jika body bukan JSON
  }
  return "Terjadi gangguan saat menghubungi server. Silakan coba lagi.";
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireAuth: boolean = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (requireAuth) {
    const token = getStoredToken();
    if (!token) {
      throw new ApiError("Anda perlu masuk terlebih dahulu.", 401);
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server backend. Pastikan layanan backend sedang berjalan.",
      0
    );
  }

  if (!response.ok) {
    const message = await parseErrorResponse(response);
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export async function registerUser(payload: {
  full_name: string;
  email: string;
  password: string;
}): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentUser(): Promise<User> {
  return apiRequest<User>("/api/auth/me", { method: "GET" }, true);
}

export async function signDocument(
  pdfFile: File,
  signaturePngBlob: Blob,
  placement: SigningPlacementPayload
): Promise<SignedDocument> {
  const formData = new FormData();
  formData.append("pdf_file", pdfFile);
  formData.append("signature_image", signaturePngBlob, "signature.png");
  formData.append("placement", JSON.stringify(placement));

  return apiRequest<SignedDocument>(
    "/api/documents/sign",
    {
      method: "POST",
      body: formData,
    },
    true
  );
}

export async function fetchMyDocuments(): Promise<SignedDocument[]> {
  return apiRequest<SignedDocument[]>("/api/documents", { method: "GET" }, true);
}

export async function revokeDocument(
  docId: string,
  reason?: string
): Promise<SignedDocument> {
  return apiRequest<SignedDocument>(
    `/api/documents/${encodeURIComponent(docId)}/revoke`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason?.trim() || null }),
    },
    true
  );
}

export async function downloadSignedDocument(
  docId: string,
  fallbackOriginalFilename: string
): Promise<void> {
  const token = getStoredToken();
  if (!token) {
    throw new ApiError("Anda perlu masuk terlebih dahulu.", 401);
  }

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/documents/${encodeURIComponent(docId)}/download`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
  } catch {
    throw new ApiError("Gagal mengunduh file. Periksa koneksi Anda.", 0);
  }

  if (!response.ok) {
    const message = await parseErrorResponse(response);
    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  const downloadName = filenameMatch?.[1]
    ? decodeURIComponent(filenameMatch[1])
    : `bertanda-tangan-${fallbackOriginalFilename}`;

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = downloadName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

export async function verifyByDocId(docId: string): Promise<PublicDocumentMetadata> {
  return apiRequest<PublicDocumentMetadata>(
    `/api/verify/${encodeURIComponent(docId)}`,
    { method: "GET" },
    false
  );
}

export async function verifyByUpload(
  pdfFile: File,
  expectedDocId?: string
): Promise<VerifyUploadResponse> {
  const formData = new FormData();
  formData.append("pdf_file", pdfFile);
  if (expectedDocId) {
    formData.append("expected_doc_id", expectedDocId);
  }

  return apiRequest<VerifyUploadResponse>(
    "/api/verify/upload",
    {
      method: "POST",
      body: formData,
    },
    false
  );
}

export function formatIndonesianDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
