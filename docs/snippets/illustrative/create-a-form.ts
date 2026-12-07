import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

const doc = {
  v: 2,
  id: "visitor",
  title: "Visitor",
  target: process.env.K9O_COLLECTION_SLUG,
  pages: [{ sections: [{ fields: [{ key: "name", type: "text", label: "Name", required: true, max: 100 }] }] }],
};

const form = await paperless.forms.create({ body: { doc } });
console.log(form);
