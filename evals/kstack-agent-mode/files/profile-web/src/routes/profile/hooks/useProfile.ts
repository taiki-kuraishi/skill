import { useQuery } from "@tanstack/react-query";

export const useProfile = (args: { userId: string }) => {
  const query = useQuery({
    queryKey: ["profile", args.userId],
    queryFn: async () => {
      const response = await fetch(`/api/users/${args.userId}`);
      return (await response.json()) as { name: string; email: string };
    },
  });
  return { profile: query.data, isPending: query.isPending };
};
