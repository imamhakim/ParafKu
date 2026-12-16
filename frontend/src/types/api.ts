export interface User {
  id: string;
  full_name: string;
  email: string;
  key_algorithm: string;
  public_key_pem: string;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ElementBoxPlacement {
  page_number: number;
  x_percent: number;
  y_percent: number;
  width_percent: number;
  height_percent: number;
}

export type SignatureMode = "draw" | "type" | "upload";

export interface SigningPlacementPayload {
  signature: ElementBoxPlacement;
  qr_code: ElementBoxPlacement;
  signature_mode?: SignatureMode;
}

export type DocumentStatus = "VALID" | "REVOKED";
export type TrafficLight = "GREEN" | "YELLOW" | "RED";

export interface SignedDocument {
  doc_id: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number;
  sha256_hash: string;
  status: DocumentStatus;
  signed_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  verify_url: string;
  download_url: string;
}

export interface CryptoDetails {
  key_algorithm: string;
  sha256_hash: string;
  digital_signature: string;
  public_key_pem: string;
}

export interface PublicDocumentMetadata {
  doc_id: string;
  original_filename: string;
  signer_name: string;
  file_size_bytes: number;
  page_count: number;
  status: DocumentStatus;
  traffic_light: "GREEN" | "YELLOW";
  headline: string;
  message: string;
  signed_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  crypto_details: CryptoDetails;
}

export interface VerifyUploadResponse {
  traffic_light: TrafficLight;
  is_valid: boolean;
  status: "VALID" | "REVOKED" | "INVALID";
  headline: string;
  message: string;
  doc_id: string | null;
  original_filename: string | null;
  signer_name: string | null;
  signed_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  uploaded_sha256: string;
  crypto_details: CryptoDetails | null;
}
