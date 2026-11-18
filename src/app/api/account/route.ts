import { NextResponse } from "next/server";
import { createAdmin, createClient } from "@/lib/supabase/server";

// Deletes the signed-in creator's account. Google Play requires in-app account deletion.
// Database rows go with it (on delete cascade); uploaded files are removed first.
export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const admin = createAdmin();

  const { data: files } = await admin.storage.from("uploads").list(user.id, { limit: 1000 });
  if (files?.length) {
    await admin.storage.from("uploads").remove(files.map((f) => `${user.id}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "Could not delete the account. Try again." }, { status: 500 });

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
