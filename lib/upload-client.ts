"use client";

export type ClientUploadCategory =
  | "logo"
  | "reference"
  | "mockup"
  | "proof_of_payment"
  | "purchase_order"
  | "chat"
  | "review";

export interface ClientUploadResult {
  success: boolean;
  url?: string;
  publicId?: string | null;
  uploadId?: string | null;
  fileName?: string;
  error?: string;
}

export async function uploadFileToCloudinary(
  file: File,
  category: ClientUploadCategory,
  extraFields?: Record<string, string | null | undefined>
): Promise<ClientUploadResult> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", category);

    if (extraFields) {
      for (const [key, value] of Object.entries(extraFields)) {
        if (value !== null && value !== undefined && value !== "") {
          formData.append(key, value);
        }
      }
    }

    const res = await fetch("/api/uploads/cloudinary", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (res.ok && data.success && data.url) {
      return {
        success: true,
        url: data.url,
        publicId: data.publicId || null,
        uploadId: data.uploadId || null,
        fileName: data.fileName || file.name,
      };
    }

    return {
      success: false,
      error: data.error,
    };
  } catch {
    return {
      success: false,
    };
  }
}
