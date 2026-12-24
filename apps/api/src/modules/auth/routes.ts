import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { protect } from "../../middleware/access.js";
import * as controller from "./controllers.js";
export const auth = Router();
auth.use(
  ["/register", "/login"],
  rateLimit({
    windowMs: 60000,
    limit: 30,
    message: { code: 429, message: "Please wait a minute before trying again" },
  }),
);

auth.post("/register", controller.signup);
auth.post("/login", controller.login);
auth.get("/me", protect, controller.me);
auth.post("/logout", protect, controller.logout);
