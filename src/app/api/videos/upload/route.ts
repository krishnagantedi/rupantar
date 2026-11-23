import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// A short-lived token so the browser or the app can upload a finished video straight to private storage,
// only under the signed-in creator's own folder
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Sign in first.");
        if (!pathname.startsWith(`videos/${user.id}/`) || !pathname.endsWith(".mp4")) throw new Error("Unexpected file path.");
        return { allowedContentTypes: ["video/mp4"], maximumSizeInBytes: 400 * 1024 * 1024, addRandomSuffix: false, allowOverwrite: true };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
