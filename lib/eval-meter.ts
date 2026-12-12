import { AsyncLocalStorage } from "node:async_hooks";
import { ToolMessage } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { costOf } from "@/lib/tools/registry";

export type EvalMeter = {
  llmCalls: number;
  toolCalls: number;
  invalidParams: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

const meters = new AsyncLocalStorage<EvalMeter>();

export function beginMeter(): EvalMeter {
  const meter: EvalMeter = {
    llmCalls: 0,
    toolCalls: 0,
    invalidParams: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
  };
  meters.enterWith(meter);
  return meter;
}

function textOf(content: unknown): string {
  return typeof content === "string" ? content : "";
}

export function evalMeterMiddleware() {
  return createMiddleware({
    name: "evalMeter",
    wrapModelCall: async (request, handler) => {
      const meter = meters.getStore();
      if (meter) meter.llmCalls += 1;
      const result = await handler(request);
      const usage = (result as { usage_metadata?: { input_tokens?: number; output_tokens?: number } }).usage_metadata;
      if (meter && usage) {
        meter.inputTokens += usage.input_tokens ?? 0;
        meter.outputTokens += usage.output_tokens ?? 0;
      }
      return result;
    },
    wrapToolCall: async (request, handler) => {
      const meter = meters.getStore();
      if (meter) {
        meter.toolCalls += 1;
        meter.costUsd += costOf(request.toolCall.name);
      }
      const result = await handler(request);
      if (meter && ToolMessage.isInstance(result) && textOf(result.content).includes("INVALID_PARAMS")) {
        meter.invalidParams += 1;
      }
      return result;
    },
  });
}
