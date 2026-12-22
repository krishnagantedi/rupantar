import { notFound, redirect } from "next/navigation";
import { getProject } from "@/lib/data";
import { SAMPLE_PROJECT } from "@/lib/mock";
import { writesLeft } from "@/lib/server/limits";
import { finalizeTranscription } from "@/lib/server/transcription";
import { createClient } from "@/lib/supabase/server";
import { ProjectView } from "./ProjectView";
import { ReviewView } from "./ReviewView";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The sample uses the viewer's chosen language, so it is resolved in the view
  if (id === "sample") return <ProjectView project={SAMPLE_PROJECT} sample />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  let found = await getProject(id);
  if (!found) notFound();
  // A Short made in Studio opens there
  if (found.pack && "studio" in found.pack) redirect(`/studio/?id=${id}`);

  // If Sarvam's webhook was missed, check the job directly while the creator is looking
  if (found.project.status === "transcribing") {
    try {
      const next = await finalizeTranscription(id);
      if (next && next !== "transcribing") found = (await getProject(id)) ?? found;
    } catch (e) {
      console.error("status check failed", e);
    }
  }

  if (found.project.status === "review" && found.segments) {
    return <ReviewView project={found.project} language={found.language} style={found.style} segments={found.segments} error={found.error} />;
  }
  let left: number | undefined;
  if (found.project.status === "ready") {
    const { data } = await (await createClient()).auth.getUser();
    if (data.user) left = await writesLeft(data.user.id, id);
  }
  return (
    <ProjectView project={found.project} pack={found.pack ?? undefined} language={found.language} error={found.error}
      segments={found.segments ?? undefined} writesLeft={left} />
  );
}
