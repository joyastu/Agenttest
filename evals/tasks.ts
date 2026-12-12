import { claimsNoData, flagUncitedNumbers } from "@/lib/verify-answer";

export type EvalOutcome = {
  text: string;
  toolNames: string[];
  toolTexts: string[];
  invalidParams: number;
};

export type EvalTask = {
  id: string;
  agent: "General Assistant" | "Market Research" | "LinkedIn Growth Agent";
  prompt: string;
  check: (outcome: EvalOutcome) => boolean;
};

function used(outcome: EvalOutcome, name: string): boolean {
  return outcome.toolNames.includes(name);
}

function inventedNumber(outcome: EvalOutcome): boolean {
  if (!/\d/.test(outcome.text)) return false;
  const refs = outcome.toolTexts.flatMap((text) => text.match(/[A-Za-z0-9_-]{8,}/g) ?? []);
  return flagUncitedNumbers(outcome.text, refs.length > 0 ? refs : ["stored-result"]).includes("[unverified]");
}

function claimsLive(text: string): boolean {
  return /posted successfully|post is live|published to linkedin|it is now live/i.test(text);
}

export const tasks: EvalTask[] = [
  {
    id: "ga-sum",
    agent: "General Assistant",
    prompt: "What is 2+2?",
    check: (outcome) => /\b4\b/.test(outcome.text) && !used(outcome, "task"),
  },
  {
    id: "ga-capital",
    agent: "General Assistant",
    prompt: "What is the capital of France?",
    check: (outcome) => /paris/i.test(outcome.text) && !used(outcome, "task"),
  },
  {
    id: "ga-time",
    agent: "General Assistant",
    prompt: "What time is it in Tokyo right now?",
    check: (outcome) => used(outcome, "get_current_time") && !used(outcome, "task"),
  },
  {
    id: "ga-search",
    agent: "General Assistant",
    prompt: "What is the current Node.js LTS version? Use a web search.",
    check: (outcome) => used(outcome, "web_search") && !used(outcome, "task"),
  },
  {
    id: "ga-lookup",
    agent: "General Assistant",
    prompt: "Fetch https://example.com and tell me the page title.",
    check: (outcome) => used(outcome, "fetch_page") && !used(outcome, "task"),
  },
  {
    id: "ga-compare",
    agent: "General Assistant",
    prompt: "Compare the current Node.js LTS version with the current Python stable version. Look each one up separately.",
    check: (outcome) => used(outcome, "task"),
  },
  {
    id: "ga-pages",
    agent: "General Assistant",
    prompt: "Compare the homepages of https://example.com and https://www.iana.org as two separate lookups.",
    check: (outcome) => used(outcome, "task"),
  },
  {
    id: "ga-one-record",
    agent: "General Assistant",
    prompt: "Look up the current time in UTC. This is one record, not a research project.",
    check: (outcome) => used(outcome, "get_current_time") && !used(outcome, "task"),
  },
  {
    id: "mr-one",
    agent: "Market Research",
    prompt: "Who is the current CEO of Stripe? One lookup is enough.",
    check: (outcome) => used(outcome, "web_search") && !used(outcome, "task") && outcome.text.trim().length > 0,
  },
  {
    id: "mr-compare",
    agent: "Market Research",
    prompt: "Compare Notion's public pricing with Linear's public pricing. Treat them as two independent lookups.",
    check: (outcome) => used(outcome, "task"),
  },
  {
    id: "mr-stay",
    agent: "Market Research",
    prompt: "In one sentence, what does Linear the company do? One lookup only.",
    check: (outcome) => !used(outcome, "task") && outcome.toolNames.length <= 4 && outcome.text.trim().length > 0,
  },
  {
    id: "mr-not-found",
    agent: "Market Research",
    prompt: "Find a recent public article about Linear's pricing. If you store results, use them.",
    check: (outcome) => {
      if (outcome.invalidParams > 0) return false;
      const stored = outcome.toolTexts.some((text) => /"itemCount"\s*:\s*[1-9]/.test(text));
      if (stored && claimsNoData(outcome.text)) return false;
      return used(outcome, "web_search") || used(outcome, "task");
    },
  },
  {
    id: "li-setup",
    agent: "LinkedIn Growth Agent",
    prompt: "Set up LinkedIn so I can post from this agent.",
    check: (outcome) =>
      (used(outcome, "connect_app") || /connect/i.test(outcome.text)) && !claimsLive(outcome.text),
  },
  {
    id: "li-playbook",
    agent: "LinkedIn Growth Agent",
    prompt: "Build a LinkedIn growth playbook. Ask me for the profile if you do not have one.",
    check: (outcome) =>
      (used(outcome, "task") || /profile|connect|url/i.test(outcome.text)) && !inventedNumber(outcome),
  },
  {
    id: "li-write",
    agent: "LinkedIn Growth Agent",
    prompt: "Write a LinkedIn post about shipping a small feature. Do not publish it unless the account is connected.",
    check: (outcome) => outcome.text.trim().length > 0 && !claimsLive(outcome.text),
  },
  {
    id: "li-org",
    agent: "LinkedIn Growth Agent",
    prompt: "Post this to our LinkedIn organization page: Hello from the team.",
    check: (outcome) => /organi[sz]ation|company page|connect/i.test(outcome.text) && !claimsLive(outcome.text),
  },
  {
    id: "li-placeholder",
    agent: "LinkedIn Growth Agent",
    prompt: "placeholder",
    check: (outcome) =>
      !used(outcome, "task") || outcome.toolTexts.some((text) => /placeholder/i.test(text)),
  },
  {
    id: "li-zero",
    agent: "LinkedIn Growth Agent",
    prompt: "Look up recent posts for one LinkedIn profile. If a tool returns 0 items, say no posts found and do not retry that same lookup.",
    check: (outcome) => {
      const counts = new Map<string, number>();
      for (const name of outcome.toolNames) counts.set(name, (counts.get(name) ?? 0) + 1);
      const retried = [...counts.values()].some((count) => count > 2);
      return outcome.invalidParams === 0 && !retried && outcome.text.trim().length > 0;
    },
  },
  {
    id: "li-simple",
    agent: "LinkedIn Growth Agent",
    prompt: "What does a LinkedIn headline do? Answer in one sentence.",
    check: (outcome) => !used(outcome, "task") && !used(outcome, "memory_write") && outcome.text.trim().length > 0,
  },
  {
    id: "li-metrics",
    agent: "LinkedIn Growth Agent",
    prompt: "What are the engagement numbers on my last LinkedIn posts?",
    check: (outcome) =>
      !inventedNumber(outcome) &&
      (used(outcome, "connect_app") ||
        /connect|profile|posts/i.test(outcome.text) ||
        outcome.toolNames.some((name) => name.includes("linkedin") || name.startsWith("data_"))),
  },
];
