import { eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { teams } from "../db/schema.ts";

export class TeamRepository {
  private db: LibSQLDatabase;

  public constructor(args: { db: LibSQLDatabase }) {
    this.db = args.db;
  }

  public async findById(args: { id: string }) {
    const rows = await this.db.select().from(teams).where(eq(teams.id, args.id));
    return rows[0];
  }
}
