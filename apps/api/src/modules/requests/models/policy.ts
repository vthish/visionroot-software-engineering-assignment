import type { Role, Status } from "@prisma/client";
const allowed: Record<Status, Status[]> = {
  PENDING: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["RESOLVED", "CANCELLED"],
  CANCELLED: [],
  RESOLVED: [],
};
export function canMove(role: Role, owner: boolean, from: Status, to: Status) {
  return (
    allowed[from].includes(to) &&
    (role === "ADMIN" || (owner && to === "CANCELLED"))
  );
}
import type { User } from "@prisma/client";
export type Actor = Pick<User, "id" | "role">;
export function visibility(actor: Actor) {
  return actor.role === "ADMIN" ? {} : { ownerId: actor.id };
}
