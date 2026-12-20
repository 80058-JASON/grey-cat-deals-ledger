import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Every Monday 9:00 PT (17:00 UTC) — the same moment the next Build Break
// prize box opens, the cat reports what free money dies this week.
crons.weekly(
  "weekly expiry digest",
  { dayOfWeek: "monday", hourUTC: 17, minuteUTC: 0 },
  internal.deals.buildWeeklyDigest,
  { owner: "demo" },
);

export default crons;
