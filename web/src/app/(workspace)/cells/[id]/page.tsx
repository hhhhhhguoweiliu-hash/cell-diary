import type { Metadata } from "next";
import { CellDiaryView } from "./view";
import { findSeedCell } from "@/domain/seed";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const cell = findSeedCell(id);
  return { title: cell?.displayName ?? "Cell Diary", description: cell ? `${cell.cellLine} 的连续培养时间线` : "显微日记 Cell 时间线" };
}

export default async function CellDiaryPage({ params }: Props) {
  const { id } = await params;
  return <CellDiaryView id={id} />;
}
