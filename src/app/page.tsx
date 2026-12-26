import type { Metadata } from "next";
import { DocumentWorkspace } from "@/components/workspace/DocumentWorkspace";
import { getAboutPage } from "@/lib/content";

export function generateMetadata(): Metadata {
  const about = getAboutPage();
  return {
    title: about.title,
    description: about.summary,
  };
}

export default function HomePage() {
  const about = getAboutPage();
  return <DocumentWorkspace post={about} />;
}
