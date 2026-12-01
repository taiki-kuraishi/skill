import { Hono } from "hono";
import { teamsRoute } from "./routes/teams.ts";

const app = new Hono().route("/teams", teamsRoute);

export type AppType = typeof app;
export default app;
