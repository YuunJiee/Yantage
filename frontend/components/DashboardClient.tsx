'use client';

import { useState } from 'react';
import { SWRConfig } from 'swr';
import { SWR_KEYS, useDashboard } from '@/lib/hooks';
import type { Goal, DashboardData, NetWorthForecast } from '@/lib/types';

import { NetWorthHero } from './dashboard/NetWorthHero';
import { SpendingLine } from './dashboard/SpendingLine';
import { CardDueReminders } from './dashboard/CardDueReminders';
import { CashRunway } from './dashboard/CashRunway';
import { PeriodReviewCard } from './dashboard/PeriodReviewCard';
import { SortableSections } from './dashboard/SortableSections';
import { NetWorthTrendChart } from './NetWorthTrendChart';
import { TopPerformersWidget } from './TopPerformersWidget';
import { GoalWidget } from './GoalWidget';
import { GoalDialog } from './GoalDialog';

interface DashboardClientProps {
    /** Server-rendered initial data — avoids a loading flash while SWR takes over for live updates. */
    data: DashboardData;
    /** Also server-fetched, so goals are in the first paint; undefined if that fetch failed. */
    goals?: Goal[];
    forecast?: NetWorthForecast | null;
    /** Layout prefs from cookies; undefined when never set. */
    sectionOrder?: string[];
}

export function DashboardClient({ goals, forecast, ...rest }: DashboardClientProps) {
    // Built here rather than on the server: SWR_KEYS resolve to a different base URL in each environment.
    const fallback: Record<string, unknown> = {};
    if (goals) fallback[SWR_KEYS.goals] = goals;
    if (forecast !== undefined) fallback[SWR_KEYS.forecast] = forecast;
    return (
        <SWRConfig value={{ fallback }}>
            <Dashboard {...rest} />
        </SWRConfig>
    );
}

function Dashboard({ data: initialData, sectionOrder }: Pick<DashboardClientProps, 'data' | 'sectionOrder'>) {
    // Adding a goal lives in ＋ now; editing one still happens from the widget.
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
    const [isGoalDialogOpen, setIsGoalDialogOpen] = useState(false);
    const { dashboard } = useDashboard(initialData);
    const data = dashboard ?? initialData;

    return (
        <div className="mx-auto max-w-2xl px-4 py-6 space-y-4">

            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <NetWorthHero data={data} />
                <div className="mt-4 border-t border-border/60 pt-4 space-y-2 empty:hidden">
                    <SpendingLine />
                    <CashRunway assets={data.assets} />
                    <CardDueReminders />
                </div>
            </div>

            <PeriodReviewCard />

            {/* ── Sortable Sections ──────────────────────────── */}
            <SortableSections initialOrder={sectionOrder} sections={[
                {
                    id: 'goals',
                    render: () => (
                        <GoalWidget
                            dashboardData={data}
                            onEditGoal={(goal) => {
                                setEditingGoal(goal);
                                setIsGoalDialogOpen(true);
                            }}
                            onAddGoal={() => setIsGoalDialogOpen(true)}
                        />
                    ),
                },
                { id: 'chart', render: () => <NetWorthTrendChart /> },
                { id: 'performers', render: () => <TopPerformersWidget assets={data.assets} /> },
            ]} />

            <GoalDialog
                isOpen={isGoalDialogOpen}
                onClose={() => {
                    setIsGoalDialogOpen(false);
                    setEditingGoal(null);
                }}
                initialGoal={editingGoal}
            />
        </div>
    );
}
