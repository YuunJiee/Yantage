import { cookies } from "next/headers";
import { fetchDashboardData, fetchForecast, fetchGoals, fetchSetting } from "@/lib/api";
import { DashboardClient } from "@/components/DashboardClient";
import { DashboardLoadError } from "@/components/dashboard/DashboardLoadError";
import { PREF_COOKIES, parseStringList } from "@/lib/prefs";

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  // Everything the first paint shows is fetched here so nothing appears or moves after hydration.
  // Only the dashboard itself is required; the rest fall back to client-side fetching.
  const optional = <T,>(p: Promise<T>) => p.catch(() => undefined);
  let results;
  try {
    results = await Promise.all([
      fetchDashboardData(),
      optional(fetchGoals()),
      optional(fetchForecast()),
      optional(fetchSetting('visible_categories')),
      cookies(),
    ]);
  } catch (error) {
    console.error("Dashboard server-side fetch failed:", error);
    return (
      <div className="flex h-screen items-center justify-center">
        <DashboardLoadError />
      </div>
    );
  }
  const [data, goals, forecast, visibleCategories, jar] = results;

  return (
    <DashboardClient
      data={data}
      goals={goals}
      forecast={forecast}
      visibleCategoriesRaw={visibleCategories?.value}
      sectionOrder={parseStringList(jar.get(PREF_COOKIES.sectionOrder)?.value)}
      collapsedCategories={parseStringList(jar.get(PREF_COOKIES.collapsed)?.value)}
    />
  );
}
