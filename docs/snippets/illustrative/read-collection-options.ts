import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

const options = await paperless.collections.options({
  slug: process.env.K9O_COLLECTION_SLUG as string,
  query: { value_field: "id", label_field: "name" },
});
console.log(options);
