import { Router } from "express";
import * as controller from "../controllers/requests.js";
export const requests = Router();
requests.get("/", controller.list);
requests.post("/", controller.create);
requests.use("/:id", controller.load);
requests.get("/:id", controller.details);
requests.patch("/:id", controller.edit);
requests.patch("/:id/status", controller.move);
