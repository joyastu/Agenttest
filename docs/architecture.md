1. CORE RUNTIME (generic, same for every agent)
   orchestrator loop · goals/todos · delegation · verification
   budgets · approval for write actions · cost tracking · memory loading

2. TOOL REGISTRY (every tool describes itself)
   id · description · provider (tavily / apialt / linkedin-native / composio)
   sideEffect (read/write) · irreversible · costPerCall · requiresConnection

3. AGENT CONFIG (stored in DB, one row per agent)
   name · instructions · model · allowed tools · subagents · memory kinds · budgets

4. AGENT MEMORY (generic table)
   kind (profile / playbook / insight …) · content · expiresAt · per agent + user

5. OUTPUTS (generic table)
   type (linkedin_post, email, report …) · content · externalId · metrics json