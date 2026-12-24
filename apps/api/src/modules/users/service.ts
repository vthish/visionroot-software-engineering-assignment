import { Problem } from "../../shared/problem.js";
import * as users from "./repository.js";
export { list } from "./repository.js";
export async function change(id: string, active: boolean) {
  const target = await users.find(id);
  if (!target) throw new Problem(404, "User not found");
  if (target.role !== "USER")
    throw new Problem(403, "Administrator accounts are protected");
  return users.update(id, active);
}
