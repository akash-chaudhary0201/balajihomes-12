import "server-only";
import { v2 as cloudinary } from "cloudinary";

/**
 * Uploads an image buffer to Cloudinary using CLOUDINARY_URL from .env.
 */
export async function uploadVisitorImage(
  buffer: Buffer
): Promise<{ url: string; publicId: string }> {
  if (!process.env.CLOUDINARY_URL) {
    throw new Error("CLOUDINARY_URL is not configured in environment.");
  }

  cloudinary.config({ secure: true });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "bh12/visitors",
        resource_type: "image",
      },
      (error, result) => {
        if (error || !result) {
          reject(
            error instanceof Error
              ? error
              : new Error("Cloudinary upload failed.")
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
}
