import { Result, TaggedError } from "better-result";
import type { TeamRepository } from "../repositories/team-repository.ts";

export class TeamNotFoundError extends TaggedError("TeamNotFoundError")<{ id: string }>() {}

export class GetTeam {
  private teams: TeamRepository;

  public constructor(args: { teams: TeamRepository }) {
    this.teams = args.teams;
  }

  public async execute(args: { id: string }) {
    const team = await this.teams.findById({ id: args.id });

    if (!team) {
      return Result.err(new TeamNotFoundError({ id: args.id }));
    }
    return Result.ok(team);
  }
}
