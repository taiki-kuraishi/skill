type Session = { user?: { name: string } };

export const login = (args: { session: Session }) => ({
  status: 200,
  body: `hello ${args.session.user!.name}`,
});
