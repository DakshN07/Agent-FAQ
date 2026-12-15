import { redirect } from "next/navigation";

/**
 * Legacy route — the old mock analytics-assistant screen has been replaced by
 * the real RAG pipeline console at /dashboard/ai-console.
 */
export default function AIAdminAssistantRedirect() {
  redirect("/dashboard/ai-console");
}
