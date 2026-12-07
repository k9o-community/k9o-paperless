import { createClient, KError } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

const body = {
  data: { name: "Ada" },
  meta: { form_rev: 1, client_record_id: crypto.randomUUID() },
};

try {
  console.log(await paperless.forms.submit({ formId: "visitor", body }));
} catch (err) {
  // 409: the row is stored, and it no longer fits the current form.
  if (!(err instanceof KError) || err.status !== 409) throw err;
  console.log("stored with warnings");
}
