import type { StructuredToolInterface } from "@langchain/core/tools";
import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "langchain";
import { toolInputSchemas } from "@/lib/tools/schemas";
import {
  getStoredItem,
  queryStoredResult,
  scopeFrom,
  searchStoredResult,
} from "@/lib/tool-results";

export function resultTools(): StructuredToolInterface[] {
  const query = tool(
    async (args, config: RunnableConfig) => {
      const scope = scopeFrom(config);
      if (!scope) return "Result not found.";
      return queryStoredResult(scope, args);
    },
    {
      name: "result_query",
      description:
        "Read a stored tool result. response_format concise (default) returns key fields, strings cut to 300 characters, and at most 10 items. detailed returns full fields, capped at 8000 characters, with a note on how to page. sort_by, order, filter, and fields narrow the rows.",
      schema: toolInputSchemas.result_query,
    },
  );

  const get = tool(
    async (args, config: RunnableConfig) => {
      const scope = scopeFrom(config);
      if (!scope) return "Result not found.";
      return getStoredItem(scope, args.result_id, args.index, args.response_format);
    },
    {
      name: "result_get",
      description:
        "Read one item from a stored tool result. index starts at 0. response_format concise (default) cuts strings to 300 characters. detailed returns the item, capped at 8000 characters.",
      schema: toolInputSchemas.result_get,
    },
  );

  const search = tool(
    async (args, config: RunnableConfig) => {
      const scope = scopeFrom(config);
      if (!scope) return "Result not found.";
      return searchStoredResult(scope, args.result_id, args.query, args.limit ?? 5);
    },
    {
      name: "result_search",
      description:
        "Search the text of a stored result, including a long page. Returns the best matching chunks. limit is at most 5.",
      schema: toolInputSchemas.result_search,
    },
  );

  return [query, get, search];
}
