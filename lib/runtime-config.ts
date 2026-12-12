// One cap for every subagent. A report is about 1500 tokens; 3000 leaves room to call tools and then submit_report.
export const SUBAGENT_MAX_TOKENS = 3000;

export const REPORT_MAX_WORDS = 150;

// Clear tool results only after the prompt is large, and drop a big slice at once so the cached prefix stays stable.
export const CONTEXT_CLEAR_TRIGGER_TOKENS = 30_000;
export const CONTEXT_CLEAR_KEEP = 3;
export const CONTEXT_CLEAR_AT_LEAST = 10_000;
