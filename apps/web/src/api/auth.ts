import { api } from "./client";
import type { User } from "../types";
export const session = () => api<User>("/auth/me");
export const logout = () => api<void>("/auth/logout", "POST");
export function authenticate(register: boolean, fields: FormData) {
  return api<User>(
    register ? "/auth/register" : "/auth/login",
    "POST",
    Object.fromEntries(fields),
  );
}
