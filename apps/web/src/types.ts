export type User = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "USER";
  active: boolean;
};
export type Ticket = {
  id: string;
  version: number;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  owner: Pick<User, "name" | "email">;
  ownerId: string;
  updatedAt: string;
  createdAt: string;
};
export type Page<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};
