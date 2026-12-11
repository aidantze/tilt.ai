import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, LayoutGrid, Lock, Plus, RotateCcw } from 'lucide-react';
import { useAuth } from '../app/auth';
import { useToast } from '../components/ui/Toast';
import DataFreshness from '../components/DataFreshness';
import AddWidgetModal from '../widgets/AddWidgetModal';
import DashboardGrid from '../widgets/DashboardGrid';
import ExpandedWidget from '../widgets/ExpandedWidget';
import { WIDGET_BY_TYPE } from '../widgets/catalog';
import { buildDashboard, dashboardStore, DEFAULT_PUBLIC, useDashboard } from '../widgets/store';
import type { WidgetConfig, WidgetInstance } from '../widgets/types';

function MemberDashboard() {
  const { instances, layouts } = useDashboard();
  const [editMode, setEditMode] = useState(false);
  const [adding, setAdding] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const notify = useToast();
  const expanded = instances.find((i) => i.id === expandedId) ?? null;

  const add = (type: string) => {
    dashboardStore.add(type);
    setAdding(false);
    notify(`Added “${WIDGET_BY_TYPE[type].title}”.`);
  };
  const remove = useCallback((id: string) => {
    const inst = dashboardStore.get().instances.find((i) => i.id === id);
    dashboardStore.remove(id);
    if (inst) notify(`Removed “${WIDGET_BY_TYPE[inst.type].title}”.`);
  }, [notify]);

  return (
    <>
      <PageTop
        subtitle={editMode ? 'Drag widgets to move them, drag a corner to resize, or press ✕ to remove.' : 'Your dashboard. Click any widget to see it full screen.'}
        actions={editMode ? (
          <>
            <button type="button" onClick={() => { dashboardStore.reset(); notify('Layout reset.'); }} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium hover:bg-surface-2">
              <RotateCcw size={16} aria-hidden="true" /> Reset
            </button>
            <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border-2 border-emerald-500 text-sm font-semibold hover:bg-emerald-500/10">
              <Plus size={16} aria-hidden="true" /> Add widget
            </button>
            <button type="button" onClick={() => setEditMode(false)} aria-pressed className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">
              <Check size={16} aria-hidden="true" /> Done
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setEditMode(true)} aria-pressed={false} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-semibold hover:bg-surface-2">
            <LayoutGrid size={16} aria-hidden="true" /> Edit layout
          </button>
        )}
      />
      {instances.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed p-12 text-center">
          <p className="font-semibold">Your dashboard is empty.</p>
          <button type="button" onClick={() => { setEditMode(true); setAdding(true); }} className="mt-4 inline-flex items-center gap-1.5 bg-accent text-on-accent font-semibold px-4 py-2 rounded-lg">
            <Plus size={16} aria-hidden="true" /> Add a widget
          </button>
        </div>
      ) : (
        <DashboardGrid
          instances={instances}
          layouts={layouts}
          editMode={editMode}
          onLayoutsChange={dashboardStore.setLayouts}
          onRemove={remove}
          onConfigChange={dashboardStore.setConfig}
          onExpand={setExpandedId}
        />
      )}
      <AddWidgetModal open={adding} onClose={() => setAdding(false)} onAdd={add} />
      <ExpandedWidget
        type={expanded?.type ?? null}
        config={expanded?.config ?? {}}
        onConfigChange={expanded ? (c) => dashboardStore.setConfig(expanded.id, c) : undefined}
        onClose={() => setExpandedId(null)}
      />
    </>
  );
}

function PublicDashboard() {
  const initial = useMemo(() => buildDashboard(DEFAULT_PUBLIC), []);
  const [instances, setInstances] = useState<WidgetInstance[]>(initial.instances);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const setConfig = (id: string, config: WidgetConfig) => setInstances((xs) => xs.map((i) => (i.id === id ? { ...i, config } : i)));
  const expanded = instances.find((i) => i.id === expandedId) ?? null;
  return (
    <>
      <PageTop
        subtitle="Today’s crypto market at a glance. Click any widget to see it full screen."
        actions={(
          <Link to="/login?next=%2Fdashboard" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-semibold hover:bg-surface-2">
            <Lock size={16} aria-hidden="true" /> Log in to customise
          </Link>
        )}
      />
      <DashboardGrid instances={instances} layouts={initial.layouts} editMode={false} onConfigChange={setConfig} onExpand={setExpandedId} />
      <ExpandedWidget
        type={expanded?.type ?? null}
        config={expanded?.config ?? {}}
        onConfigChange={expanded ? (c) => setConfig(expanded.id, c) : undefined}
        onClose={() => setExpandedId(null)}
      />
    </>
  );
}

function PageTop({ subtitle, actions }: { subtitle: string; actions: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-3xl font-extrabold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <p className="mt-1 2xl:hidden"><DataFreshness /></p>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export default function DashboardPage() {
  const { isLoggedIn } = useAuth();
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {isLoggedIn ? <MemberDashboard /> : <PublicDashboard />}
    </div>
  );
}
