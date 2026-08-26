import type { Metadata } from "next";
import { HelpCaseView } from "./view";
import { createSeedState } from "@/domain/seed";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = createSeedState().helpCases.find((help) => help.id === id);
  return { title: item ? `Help · ${item.question}` : "Help Case" };
}

export default async function HelpCasePage({ params }: Props) {
  const { id } = await params;
  return <HelpCaseView id={id} />;
}
