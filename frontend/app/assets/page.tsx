import { cookies } from "next/headers";
import { fetchDashboardData, fetchSetting } from "@/lib/api";
import { AssetsClient } from "@/components/AssetsClient";
import { DashboardLoadError } from "@/components/dashboard/DashboardLoadError";
import { PREF_COOKIES, parseStringList } from "@/lib/prefs";

export const dynamic = 'force-dynamic';

export default async function AssetsPage() {
  // Fetched on the server like the home page, so the list is in the first paint.
  let results;
  try {
    results = await Promise.all([
      fetchDashboardData(),
      fetchSetting('visible_categories').catch(() => undefined),
      cookies(),
    ]);
  } catch (error) {
    console.error("Assets server-side fetch failed:", error);
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <DashboardLoadError />
      </div>
    );
  }
  const [data, visibleCategories, jar] = results;
  return (
    <AssetsClient
      data={data}
      visibleCategoriesRaw={visibleCategories?.value}
      collapsedCategories={parseStringList(jar.get(PREF_COOKIES.collapsed)?.value)}
    />
  );
}
