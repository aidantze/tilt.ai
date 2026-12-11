import { useCoinsIndex } from '../api';
import type { WidgetConfig, WidgetDef } from './types';

/** Coin or topic dropdown shown in a widget's header. */
export default function SettingPicker({ def, config, onChange, label }: {
  def: WidgetDef; config: WidgetConfig; onChange: (c: WidgetConfig) => void; label: string;
}) {
  const { data } = useCoinsIndex();
  if (!def.setting) return null;
  const coins = [...(data?.coins ?? [])].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const isTopic = def.setting === 'topic';
  const value = (isTopic ? config.topic : config.coin) ?? (isTopic ? 'ALL' : 'BTC');
  const options: { value: string; label: string }[] = [
    ...(isTopic ? [{ value: 'ALL', label: 'All news' }, { value: 'MARKET', label: 'Market' }] : []),
    ...(def.setting === 'coin-or-market' ? [{ value: 'MARKET', label: 'Market' }] : []),
    ...coins.map((c) => ({ value: c.symbol, label: c.symbol })),
  ];
  if (!options.some((o) => o.value === value)) options.push({ value, label: value });
  return (
    <select
      value={value}
      onChange={(e) => onChange(isTopic ? { ...config, topic: e.target.value } : { ...config, coin: e.target.value })}
      aria-label={`${isTopic ? 'Topic' : 'Coin'} for ${label}`}
      data-no-expand
      data-export-ignore
      className="max-w-[7.5rem] text-xs bg-surface-2 border rounded-md px-1.5 py-1 text-fg focus:outline-none focus:ring-2 focus:ring-accent"
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
