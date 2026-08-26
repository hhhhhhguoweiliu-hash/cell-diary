import type { Metadata } from "next";
import { LabView } from "./view";
import { createSeedState } from "@/domain/seed";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const lab = createSeedState().labs.find((item) => item.id === id);
  return { title: lab?.name ?? "课题组" };
}

export default async function LabPage({ params }: Props) {
  const { id } = await params;
  return <LabView id={id} />;
}
