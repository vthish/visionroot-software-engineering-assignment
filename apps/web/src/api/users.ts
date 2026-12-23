import { api } from "./client";
import type { User, Page } from "../types";
export const listUsers = (page: number) =>
  api<Page<User>>(`/users?page=${page}`);
export const changeAccess = (user: User) =>
  api<User>(`/users/${user.id}/active`, "PATCH", { active: !user.active });
