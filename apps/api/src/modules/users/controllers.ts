import type { RequestHandler } from "express";
import { paging } from "../../shared/paging.js";
import { activeBody, userId } from "./validators.js";
import * as service from "./service.js";
export const list: RequestHandler = async (req, res) => {
  res.json(await service.list(paging.parse(req.query)));
};
export const change: RequestHandler = async (req, res) => {
  const { active } = activeBody.parse(req.body);
  res.json(await service.change(userId.parse(req.params.id), active));
};
