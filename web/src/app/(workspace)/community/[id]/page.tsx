import { CommunityPostView } from "@/components/community-board";

export const metadata = { title: "实验交流 · 显微日记" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CommunityPostView key={id} postId={id} />;
}
