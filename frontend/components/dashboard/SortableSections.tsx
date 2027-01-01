'use client';

import { useState, useEffect, type ReactNode } from 'react';
import { GripHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    DndContext, closestCenter, KeyboardSensor, MouseSensor, TouchSensor,
    useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { PREF_COOKIES, parseStringList, writeCookie } from '@/lib/prefs';

export type SectionId = 'goals' | 'chart' | 'performers';

const DEFAULT_SECTION_ORDER: SectionId[] = ['goals', 'chart', 'performers'];
const LEGACY_STORAGE_KEY = 'dashboard_section_order';

/** The saved order with sections that no longer exist dropped and new ones appended, so
 *  adding or removing a section never throws away the owner's arrangement. */
export function toSectionOrder(list: string[] | undefined): SectionId[] | undefined {
    if (!list) return undefined;
    const known = list.filter((id, i): id is SectionId =>
        (DEFAULT_SECTION_ORDER as string[]).includes(id) && list.indexOf(id) === i);
    return [...known, ...DEFAULT_SECTION_ORDER.filter(id => !known.includes(id))];
}

function SortableSection({ id, children }: { id: SectionId; children: ReactNode }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={cn("rounded-2xl border border-border bg-card px-4 pb-4 sm:px-5 sm:pb-5", isDragging && "opacity-50 z-50 relative")}
        >
            {/* Only the small grip drags, and on touch only after a long press, so scrolling past a card never moves it. */}
            <div className="flex justify-center">
                <button
                    type="button"
                    {...attributes}
                    {...listeners}
                    aria-label="長按拖曳以調整區塊順序（空白鍵拿起，方向鍵移動）"
                    className="px-4 py-1.5 cursor-grab active:cursor-grabbing touch-none select-none [-webkit-touch-callout:none]"
                >
                    <GripHorizontal className="w-4 h-4 text-muted-foreground/30 hover:text-muted-foreground/60 transition-colors" />
                </button>
            </div>
            {children}
        </div>
    );
}

interface SortableSectionsProps {
    sections: { id: SectionId; render: () => ReactNode }[];
    /** Order read from the cookie on the server; undefined when the cookie was never set. */
    initialOrder?: string[];
}

/** Drag-to-reorder dashboard sections, persisted to a cookie so the server renders the saved order. */
export function SortableSections({ sections, initialOrder }: SortableSectionsProps) {
    const [sectionOrder, setSectionOrder] = useState<SectionId[]>(
        () => toSectionOrder(initialOrder) ?? DEFAULT_SECTION_ORDER,
    );

    // One-time migration of an order saved before prefs moved to cookies.
    useEffect(() => {
        if (initialOrder) return;
        const legacy = toSectionOrder(parseStringList(localStorage.getItem(LEGACY_STORAGE_KEY)));
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        if (!legacy) return;
        writeCookie(PREF_COOKIES.sectionOrder, JSON.stringify(legacy));
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time migration from localStorage, which only exists after hydration
        setSectionOrder(legacy);
    }, [initialOrder]);

    const sensors = useSensors(
        // Mouse, not Pointer: PointerSensor also fires for touch and would start on an 8px scroll.
        useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );

    function handleDragStart() {
        navigator.vibrate?.(15);
    }

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setSectionOrder(prev => {
            const next = arrayMove(prev, prev.indexOf(active.id as SectionId), prev.indexOf(over.id as SectionId));
            writeCookie(PREF_COOKIES.sectionOrder, JSON.stringify(next));
            return next;
        });
    }

    const byId = new Map(sections.map(s => [s.id, s]));

    return (
        // A fixed id: without one dnd-kit numbers aria-describedby from a module-level counter,
        // which the server and each client mount advance differently (hydration mismatch).
        <DndContext id="dashboard-sections" sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <SortableContext items={sectionOrder} strategy={verticalListSortingStrategy}>
                <div className="flex flex-col gap-4">
                    {sectionOrder.map(id => {
                        const section = byId.get(id);
                        if (!section) return null;
                        return (
                            <SortableSection key={id} id={id}>
                                {section.render()}
                            </SortableSection>
                        );
                    })}
                </div>
            </SortableContext>
        </DndContext>
    );
}
