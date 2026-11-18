import { notFound } from "next/navigation";
import { getProject } from "@/lib/data";
import { SAMPLE_PROJECT } from "@/lib/mock";
import { ProjectView } from "./ProjectView";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The sample uses the viewer's chosen language, so it is resolved in the view
  if (id === "sample") return <ProjectView project={SAMPLE_PROJECT} sample />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await getProject(id);
  if (!found) notFound();
  return <ProjectView project={found.project} pack={found.pack ?? undefined} language={found.language} />;
}
