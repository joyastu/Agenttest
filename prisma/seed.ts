import { ensureTemplates } from "../lib/agents";

ensureTemplates()
  .then(() => {
    console.log("Seeded agent templates.");
  })
  .catch((error: unknown) => {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    console.error(code ? `Seed failed (${code}).` : "Seed failed.");
    process.exit(1);
  });
