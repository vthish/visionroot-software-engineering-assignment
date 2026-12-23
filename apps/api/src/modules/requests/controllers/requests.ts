import type { RequestHandler } from "express";
import * as service from "../services/requests.js";
import * as input from "../validators/input.js";
export const list: RequestHandler = async (req, res) => {
  res.json(await service.list(res.locals.user, input.query.parse(req.query)));
};
export const create: RequestHandler = async (req, res) => {
  service.requireCustomer(res.locals.user);
  res
    .status(201)
    .json(await service.create(res.locals.user, input.fields.parse(req.body)));
};
export const load: RequestHandler = async (req, res, next) => {
  res.locals.row = await service.details(
    res.locals.user,
    input.requestId.parse(req.params.id),
  );
  next();
};
export const details: RequestHandler = (_, res) => res.json(res.locals.row);
export const edit: RequestHandler = async (req, res) => {
  const { user, row } = res.locals;
  service.requireEditable(user, row);
  const data = input.editBody.parse(req.body);
  res.json(
    await service.save(
      user,
      row,
      input.revision.parse(req.get("If-Match")),
      data,
    ),
  );
};
export const move: RequestHandler = async (req, res) => {
  const { user, row } = res.locals;
  const data = input.transition.parse(req.body);
  service.requireTransition(user, row, data.status);
  res.json(
    await service.save(
      user,
      row,
      input.revision.parse(req.get("If-Match")),
      data,
    ),
  );
};
