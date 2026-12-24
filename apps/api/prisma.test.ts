process.env.NODE_ENV = "test";
export default (await import("./prisma.config.js")).default;
