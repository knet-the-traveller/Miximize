import { z } from "zod";
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES } from "@/lib/storage";

export const presignedUploadRequestSchema = z.object({
  fileName: z.string().min(1, "File name is required").max(255),
  contentType: z.string().refine((val) => ALLOWED_MIME_TYPES.includes(val.toLowerCase()), {
    message: "Invalid file type. Only PNG, JPG, WEBP, and PDF files are accepted.",
  }),
  fileSize: z
    .number()
    .min(1, "File cannot be empty")
    .max(MAX_FILE_SIZE_BYTES, "File exceeds maximum size of 5 MB"),
  category: z.enum(["logo", "reference", "proof_of_payment", "mockup"]),
});

export const saveUploadRecordSchema = z.object({
  objectKey: z.string().min(1, "Object key is required"),
  fileName: z.string().min(1, "File name is required"),
  fileSize: z.number().int().positive(),
  contentType: z.string().min(1),
  category: z.enum(["logo", "reference", "proof_of_payment", "mockup"]),
});
