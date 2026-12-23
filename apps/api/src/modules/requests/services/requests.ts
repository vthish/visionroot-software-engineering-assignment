import type { ServiceRequest, Status } from "@prisma/client";
import { Problem } from "../../../shared/problem.js";
import { canMove, type Actor } from "../models/policy.js";
import type { Content } from "../validators/input.js";
import * as store from "../repositories/requests.js";
export { list } from "../repositories/requests.js";
export function requireCustomer(actor: Actor) {
  if (actor.role !== "USER")
    throw new Problem(403, "Only users can submit requests");
}
export function create(actor: Actor, data: Content) {
  return store.create(actor.id, data);
}
export async function details(actor: Actor, id: string) {
  const row = await store.find(actor, id);
  if (!row) throw new Problem(404, "Request not found");
  return row;
}
export function requireEditable(actor: Actor, row: ServiceRequest) {
  if (actor.id !== row.ownerId || actor.role !== "USER")
    throw new Problem(403, "Only the owner can edit");
  if (row.status !== "PENDING")
    throw new Problem(409, "Only pending requests can be edited");
}
export function requireTransition(
  actor: Actor,
  row: ServiceRequest,
  status: Status,
) {
  if (actor.role === "USER" && status !== "CANCELLED")
    throw new Problem(403, "Only cancellation is available");
  if (!canMove(actor.role, row.ownerId === actor.id, row.status, status))
    throw new Problem(409, "Transition unavailable");
}
export async function save(
  actor: Actor,
  row: ServiceRequest,
  version: number,
  data: Partial<Content> | { status: Status },
) {
  const result = await store.write(actor, row, version, data);
  if (!result)
    throw new Problem(
      409,
      "Request changed. Reopen it for the latest version.",
    );

  return result;
}
