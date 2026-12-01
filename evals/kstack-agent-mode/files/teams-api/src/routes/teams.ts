import { Hono } from "hono";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { TeamRepository } from "../repositories/team-repository.ts";
import { GetTeam } from "../use-cases/get-team.ts";

export const teamsRoute = new Hono<{ Variables: { db: LibSQLDatabase } }>().get("/:id", async (c) => {
  const getTeam = new GetTeam({ teams: new TeamRepository({ db: c.get("db") }) });
  const result = await getTeam.execute({ id: c.req.param("id") });

  if (result.isErr()) {
    return c.json({ error: "team not found" }, 404);
  }
  return c.json(result.value, 200);
});
