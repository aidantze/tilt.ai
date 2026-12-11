/** Scheduled (UTC): asks GitHub to run the daily pipeline job. See ../scheduler/dispatch.ts.
 * Keep the time in step with the matching cron line in .github/workflows/pipeline.yml. */
import { dispatchPipeline } from '../scheduler/dispatch';

declare const process: { env: Record<string, string | undefined> };

export default async () => {
  const result = await dispatchPipeline('daily', process.env);
  (result.ok ? console.log : console.warn)(`pipeline-daily: ${result.note}`);
};

export const config = { schedule: '41 0 * * *' };
