import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import createHttpError from "http-errors";
import { v2 as cloudinary } from "cloudinary";

import logger from "../logger.ts";

export const UPLOAD_DIR = path.resolve("uploads");
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(null, true);
    }
    cb(createHttpError(400, "Only JPEG, PNG, WEBP and GIF images are allowed"));
  },
});

const removeTempFile = async (filePath?: string) => {
  if (!filePath) return;
  await fsp.unlink(filePath).catch(() => {});
};

// Гарантовано прибирає локальний файл при завершенні/обриві запиту (помилки 400, 403, 404 тощо)
const cleanupTempFile = (req: Request, res: Response, next: NextFunction) => {
  res.on("close", () => {
    void removeTempFile(req.file?.path);
  });
  next();
};

export const uploadImage = [cleanupTempFile, upload.single("image")];

export const uploadToCloudinary = async (
  filePath: string,
): Promise<{ imageUrl: string; imagePublicId: string }> => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: "announcements",
      resource_type: "image",
    });
    return {
      imageUrl: result.secure_url,
      imagePublicId: result.public_id,
    };
  } catch (err) {
    logger.error({ err }, "Cloudinary upload failed");
    throw createHttpError(502, "Failed to upload image");
  } finally {
    await removeTempFile(filePath);
  }
};

export const deleteFromCloudinary = async (publicId: string): Promise<void> => {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    logger.warn({ err, publicId }, "Failed to delete image from Cloudinary");
  }
};
