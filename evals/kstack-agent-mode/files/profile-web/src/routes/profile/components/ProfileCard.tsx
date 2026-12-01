import { useProfile } from "../hooks/useProfile.ts";

export const ProfileCard = (props: { userId: string; onEdit: () => void }) => {
  const { profile, isPending } = useProfile({ userId: props.userId });

  if (isPending || !profile) {
    return <div className="h-16 w-80 animate-pulse rounded border" />;
  }
  return (
    <div className="flex w-80 items-center gap-3 rounded border p-3">
      <div className="flex flex-col">
        <span className="whitespace-nowrap font-bold">{profile.name}</span>
        <span className="text-sm text-gray-500">{profile.email}</span>
      </div>
      <button type="button" className="ml-auto rounded border px-2" onClick={props.onEdit}>
        編集
      </button>
    </div>
  );
};
