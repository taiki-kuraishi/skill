export const fetchUser = async (args: { id: string }) => ({ id: args.id, name: `user-${args.id}` });
