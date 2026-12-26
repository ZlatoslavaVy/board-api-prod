import { Router } from "express";
import { uploadImage } from "../middleware/upload.ts";
import {
  getAnnouncementsQuerySchema,
  announcementIdSchema,
  postAnnouncementsSchema,
  patchAnnouncementsIdSchema,
} from "../validators/announcements.validator.ts";
import {
  allAnnouncementsController,
  getAnnouncementController,
  createAnnouncementController,
  updateAnnouncementController,
  deleteAnnouncementController,
} from "../controllers/announcements.controller.ts";
import authenticate from "../middleware/authenticate.ts";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validate.ts";

const announcementsRouter = Router();

announcementsRouter.get(
  "/",
  validateQuery(getAnnouncementsQuerySchema),
  allAnnouncementsController,
);

announcementsRouter.get(
  "/:id",
  validateParams(announcementIdSchema),
  getAnnouncementController,
);
announcementsRouter.post(
  "/",
  authenticate,
  uploadImage,
  validateBody(postAnnouncementsSchema),
  createAnnouncementController,
);
announcementsRouter.patch(
  "/:id",
  authenticate,
  validateParams(announcementIdSchema),
  uploadImage,
  validateBody(patchAnnouncementsIdSchema),
  updateAnnouncementController,
);
announcementsRouter.delete(
  "/:id",
  authenticate,
  validateParams(announcementIdSchema),
  deleteAnnouncementController,
);

export default announcementsRouter;
