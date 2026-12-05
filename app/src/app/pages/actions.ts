"use server";

import { revalidatePath } from "next/cache";
import { findPageTemplate, isPageId, PAGE_CONTENT_LIMIT, PAGE_TITLE_LIMIT, type PageResult } from "../../lib/pages";
import { createClient } from "../../lib/supabase/server";
import { loadPageWorkspaceIds } from "../../lib/supabase/pages";

export async function savePage(form: FormData): Promise<PageResult> {
  const id = form.get("id") ?? "";
  const rawTitle = form.get("title");
  const content = form.get("content");
  const templateKey = form.get("template_key") ?? "";
  if (typeof id !== "string" || (id !== "" && !isPageId(id))) return { ok: false, error: "ページの指定が不正です。" };
  if (typeof rawTitle !== "string" || !rawTitle.trim() || rawTitle.trim().length > PAGE_TITLE_LIMIT) return { ok: false, error: "タイトルは1〜200文字で入力してください。" };
  if (typeof content !== "string" || content.length > PAGE_CONTENT_LIMIT) return { ok: false, error: "本文は50000文字以内で入力してください。" };
  if (typeof templateKey !== "string" || (templateKey !== "" && !findPageTemplate(templateKey))) return { ok: false, error: "テンプレートの指定が不正です。" };

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { ok: false, error: "ログインし直してから、もう一度お試しください。" };

  const workspaces = await loadPageWorkspaceIds(supabase, user.id);
  if (workspaces.error || !workspaces.ids.length) return { ok: false, error: "ワークスペースを取得できませんでした。再読み込みしてください。" };
  const values = { title: rawTitle.trim(), content };
  const query = id
    ? supabase.from("pages").update(values).eq("id", id).in("workspace_id", workspaces.ids)
    : supabase.from("pages").insert({ ...values, workspace_id: workspaces.ids[0], template_key: templateKey || null });
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "ページを保存できませんでした。入力内容を残しています。もう一度お試しください。" };
  revalidatePath("/pages");
  revalidatePath(`/pages/${data.id}`);
  revalidatePath(`/pages/${data.id}/edit`);
  return { ok: true, id: data.id };
}
