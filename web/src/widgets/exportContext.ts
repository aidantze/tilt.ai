import { createContext, useContext, useEffect, useRef } from 'react';
import type { Table } from '../lib/csv';

/** What a widget offers for "Download CSV", "Copy data" and "Ask TILT-ee". */
export interface WidgetExport {
  table?: Table;
  /** Compact JSON sent to TILT-ee with the widget's picture. */
  json?: unknown;
}

export type ExportSink = (data: WidgetExport) => void;
export const WidgetExportContext = createContext<ExportSink>(() => {});

/** Called by a widget to publish its current data to its frame. */
export function useWidgetExport(data: WidgetExport | null | undefined) {
  const sink = useContext(WidgetExportContext);
  const last = useRef<WidgetExport | null | undefined>(null);
  useEffect(() => {
    if (data && data !== last.current) {
      last.current = data;
      sink(data);
    }
  }, [data, sink]);
}
