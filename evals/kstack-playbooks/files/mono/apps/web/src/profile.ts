import type { User } from "../../../packages/shared/src/user.ts";

export const profileUrl = (args: { user: User }) => `/users/${args.user.id.toLowerCase()}`;
