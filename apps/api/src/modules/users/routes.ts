import { Router } from "express";
import { admin } from "../../middleware/access.js";
import { list, change } from "./controllers.js";
export const users = Router();
users.use(admin);
users.get("/", list);
users.patch("/:id/active", change);
