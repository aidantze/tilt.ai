/** Scheduled (UTC): asks GitHub to run the hourly pipeline job. See ../scheduler/dispatch.ts.
 * Keep the time in step with the matching cron line in .github/workflows/pipeline.yml. */
import { dispatchPipeline } from '../scheduler/dispatch';

declare const process: { env: Record<string, string | undefined> };

export default async () => {
  const result = await dispatchPipeline('hourly', process.env);
  (result.ok ? console.log : console.warn)(`pipeline-hourly: ${result.note}`);
};

export const config = { schedule: '23 * * * *' };
