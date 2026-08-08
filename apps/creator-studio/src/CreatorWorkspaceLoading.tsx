import { Loader2 as LoaderCircle } from '@ui/icons/lucide';

export function CreatorWorkspaceLoading({ label }: { label: string }) {
  return <div className="creator-workspace-loading" role="status"><LoaderCircle className="spin" size={22} />{label}</div>;
}
