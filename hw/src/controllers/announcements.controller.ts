import type { Request, Response } from "express";
import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import logger from "../logger.ts";
import {
  deleteFromCloudinary,
  uploadToCloudinary,
} from "../middleware/upload.ts";
import {
  PER_PAGE,
  type AnnouncementIdParams,
  type GetAnnouncementsQuery,
  type PatchAnnouncementsIdBody,
  type PostAnnouncementsBody,
} from "../validators/announcements.validator.ts";

const announcementSelect = {
  id: true,
  title: true,
  description: true,
  price: true,
  category: true,
  imageUrl: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: { id: true, username: true, email: true, name: true },
  },
} as const;

async function ensureOwnership(
  id: number,
  userId: number,
  res: Response,
): Promise<{ userId: number; imagePublicId: string | null } | null> {
  const existing = await prisma.announcement.findUnique({
    where: { id },
    select: { userId: true, imagePublicId: true },
  });

  if (!existing) {
    res.status(404).json({ error: "Announcement not found" });
    return null;
  }

  if (existing.userId !== userId) {
    res.status(403).json({ error: "Access denied" });
    return null;
  }

  return existing;
}

export const allAnnouncementsController = async (
  _req: Request,
  res: Response,
) => {
  const { search, sort, page } = res.locals.query as GetAnnouncementsQuery;
  const where: Prisma.AnnouncementWhereInput = search
    ? { title: { contains: search, mode: "insensitive" } }
    : {};
  const direction = sort === "oldest" ? "asc" : "desc";

  const [data, total] = await prisma.$transaction([
    prisma.announcement.findMany({
      where,
      select: announcementSelect,
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.announcement.count({ where }),
  ]);

  return res.status(200).json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / PER_PAGE),
      perPage: PER_PAGE,
    },
  });
};

export const getAnnouncementController = async (
  _req: Request,
  res: Response,
) => {
  const { id } = res.locals.params as AnnouncementIdParams;

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: announcementSelect,
  });

  if (!announcement) {
    return res.status(404).json({ error: "Announcement not found" });
  }

  return res.status(200).json(announcement);
};

export const createAnnouncementController = async (
  req: Request,
  res: Response,
) => {
  const { title, description, price, category } =
    req.body as PostAnnouncementsBody;
  const userId = Number(req.user!.sub);

  const uploaded = req.file ? await uploadToCloudinary(req.file.path) : null;
  if (uploaded) {
    logger.info(
      { userId, imageUrl: uploaded.imageUrl },
      "Announcement photo uploaded",
    );
  }

  const announcement = await prisma.announcement.create({
    data: {
      title,
      description,
      price,
      category,
      userId,
      imageUrl: uploaded?.imageUrl,
      imagePublicId: uploaded?.imagePublicId,
    },
    select: announcementSelect,
  });

  logger.info(
    { announcementId: announcement.id, userId },
    "Announcement created",
  );

  return res.status(201).json(announcement);
};

export const updateAnnouncementController = async (
  req: Request,
  res: Response,
) => {
  const { id } = res.locals.params as AnnouncementIdParams;
  const data = req.body as PatchAnnouncementsIdBody;
  const userId = Number(req.user!.sub);

  if (Object.keys(data).length === 0 && !req.file) {
    return res.status(400).json({
      error: "Validation failed",
      details: { body: ["At least one field or an image is required"] },
    });
  }

  const existing = await ensureOwnership(id, userId, res);
  if (!existing) return;

  const uploaded = req.file ? await uploadToCloudinary(req.file.path) : null;
  if (uploaded) {
    logger.info(
      { announcementId: id, userId, imageUrl: uploaded.imageUrl },
      "Announcement photo uploaded",
    );
  }

  const updated = await prisma.announcement.update({
    where: { id },
    data: {
      ...data,
      ...(uploaded && {
        imageUrl: uploaded.imageUrl,
        imagePublicId: uploaded.imagePublicId,
      }),
    },
    select: announcementSelect,
  });

  if (uploaded && existing.imagePublicId) {
    await deleteFromCloudinary(existing.imagePublicId);
  }

  return res.status(200).json(updated);
};

export const deleteAnnouncementController = async (
  req: Request,
  res: Response,
) => {
  const { id } = res.locals.params as AnnouncementIdParams;

  const existing = await ensureOwnership(id, Number(req.user!.sub), res);
  if (!existing) return;

  await prisma.announcement.delete({ where: { id } });

  if (existing.imagePublicId) {
    await deleteFromCloudinary(existing.imagePublicId);
  }

  return res.status(204).end();
};
