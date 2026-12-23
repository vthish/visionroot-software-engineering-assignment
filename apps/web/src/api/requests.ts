import { api } from "./client";
import type { Ticket, Page } from "../types";
export type Content = Pick<
  Ticket,
  "title" | "description" | "category" | "priority"
>;
export type Change = Content | Pick<Ticket, "status">;
export const listRequests = (params: URLSearchParams) =>
  api<Page<Ticket>>(`/requests?${params}`);
export const readRequest = (id: string) => api<Ticket>(`/requests/${id}`);
export function writeRequest(ticket: Ticket | undefined, data: Change) {
  const path = ticket
    ? `/requests/${ticket.id}${"status" in data ? "/status" : ""}`
    : "/requests";
  return api<Ticket>(path, ticket ? "PATCH" : "POST", data, ticket?.version);
}
