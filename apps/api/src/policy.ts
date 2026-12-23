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
