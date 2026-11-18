import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 1536 * 1024 * 1024; // 1.5 GB

// Issues a short-lived token so the phone can upload straight to private Blob storage.
// The token is only given for the caller's own project, while it is waiting for its upload.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("Sign in first.");
        const projectId = clientPayload ?? "";
        const { data: project } = await supabase.from("projects").select("id, status, input_file").eq("id", projectId).maybeSingle();
        if (!project || project.status !== "uploading") throw new Error("This project isn't waiting for an upload.");
        if (pathname !== `${user.id}/${projectId}/${project.input_file}`) throw new Error("Unexpected file path.");
        return {
          allowedContentTypes: ["audio/*", "video/*", "application/octet-stream"],
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
