import { createClient, KError } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

const slug = process.env.K9O_AGENT_SLUG as string;
const current = (await paperless.roster.get()) as { agents: { extension_slug: string }[] };

// A put replaces the whole roster, so send the stored entries with the new one.
const agents = [
  ...current.agents.filter((agent) => agent.extension_slug !== slug),
  { extension_slug: slug, display_name: "Intake assistant" },
];

try {
  console.log(await paperless.roster.put({ body: { agents } }));
} catch (err) {
  // 503: the deployment does not enforce agent limits, and nothing is saved.
  if (!(err instanceof KError) || err.status !== 503) throw err;
  console.log("roster not saved");
}
