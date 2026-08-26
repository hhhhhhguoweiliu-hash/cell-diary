import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicDiaryView } from "./view";
import { findSeedDiary } from "@/domain/seed";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ grant?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const cell = findSeedDiary(id);
  return cell ? { title: `${cell.cellLine} Cell Diary`, description: `${cell.displayName} 的授权培养时间线`, robots: { index: cell.visibility === "public", follow: false } } : { title: "Cell Diary" };
}

export default async function PublicDiaryPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!findSeedDiary(id)) notFound();
  return <PublicDiaryView diaryId={id} presentedGrant={query.grant ?? ""} />;
}
