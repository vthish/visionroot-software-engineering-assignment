import { it, expect } from "vitest";
import { canMove } from "../../src/modules/requests/models/policy.js";
import { Status } from "@prisma/client";
for (const from of Object.values(Status))
  for (const to of Object.values(Status)) {
    it(`${from} to ${to} across all roles`, () => {
      const cancel =
        ["PENDING", "IN_PROGRESS"].includes(from) && to === "CANCELLED";
      expect(canMove("USER", false, from, to)).toBe(false);
      expect(canMove("USER", true, from, to)).toBe(cancel);
      expect(canMove("ADMIN", false, from, to)).toBe(
        cancel ||
          (from === "PENDING" && to === "IN_PROGRESS") ||
          (from === "IN_PROGRESS" && to === "RESOLVED"),
      );
    });
  }
