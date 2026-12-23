import express from "express";
export const app = express();
app.disable("x-powered-by");
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
