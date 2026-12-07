import { createClient, KError } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

try {
  console.log(await paperless.forms.delete({ formId: "visitor" }));
} catch (err) {
  // 409: the form is published, and the platform keeps it.
  if (!(err instanceof KError) || err.status !== 409) throw err;
  console.log("form is published");
}
