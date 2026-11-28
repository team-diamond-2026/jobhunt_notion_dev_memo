import { redirect } from "next/navigation";
import type { NotePage, PageSummary } from "../pages";
import { createClient } from "./server";

export async function pageContext() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return { supabase, user };
}

export async function loadPages(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const workspaces = await loadPageWorkspaceIds(supabase, userId);
  if (workspaces.error) return { pages: [], error: "ページ一覧を取得できませんでした。時間をおいて再読み込みしてください。" };
  if (!workspaces.ids.length) return { pages: [], error: null };
  const { data, error } = await supabase.from("pages")
    .select("id, title, template_key, created_at, updated_at")
    .in("workspace_id", workspaces.ids).order("updated_at", { ascending: false });
  return { pages: (data ?? []) as PageSummary[], error: error ? "ページ一覧を取得できませんでした。時間をおいて再読み込みしてください。" : null };
}

export async function loadPage(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string) {
  const workspaces = await loadPageWorkspaceIds(supabase, userId);
  if (workspaces.error) return { page: null, error: "ページを取得できませんでした。時間をおいて再読み込みしてください。" };
  if (!workspaces.ids.length) return { page: null, error: null };
  const { data, error } = await supabase.from("pages")
    .select("id, title, content, template_key, created_at, updated_at")
    .eq("id", id).in("workspace_id", workspaces.ids).maybeSingle();
  return { page: data as NotePage | null, error: error ? "ページを取得できませんでした。時間をおいて再読み込みしてください。" : null };
}

export async function loadPageWorkspaceIds(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data, error } = await supabase.from("workspaces").select("id")
    .eq("user_id", userId).order("created_at", { ascending: true });
  return { ids: (data ?? []).map((workspace) => workspace.id as string), error };
}
