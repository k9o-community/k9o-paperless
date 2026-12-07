# Paperless usage guide

The placeholders in the examples are listed in [Placeholders](README.md#8-placeholders). The TypeScript examples use `k9o.extensions.get("paperless")` from `@k9o/core`; a refused call throws `KError`, whose `status` is the HTTP status.

## Design a form and submit one row

**Goal.** Create a form with one text field, save it, submit a row, and see the row in the target collection.

**Before you start.**
- Paperless is installed in project `<project-slug>`.
- You hold the `PROJECT_EDITOR` role or higher.
- A collection exists to receive submissions. It has a text column named `name`.

**Steps.**
1. Open the Paperless page in the Console and choose New form.
2. Set the id to `visitor`, the title to `Visitor`, and the target to your collection's slug.
3. Add a `text` field with key `name`, mark it required, and set `max` to 100.
4. Save. The form is stored at revision 1.
5. Open the form and submit `name` = `Ada`.

**Call it.**

`docs/snippets/illustrative/submit-a-row.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

const result = await paperless.forms.submit({ formId: "visitor", body: { data: { name: "Ada" } } });
console.log(result);
```

With curl:

`docs/snippets/illustrative/submit-a-row.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X POST "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor/submit" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{ "data": { "name": "Ada" } }'
```

**Check.**
- `GET /forms/visitor` through the extension's API on `<gateway-url>` answers 200 with `rev` 1.
- The target collection holds one row with `name` = `Ada`.

**When it goes wrong.**
- 422 `PAPERLESS_FORM_NO_TARGET`: the form has no target. Set one and save.
- 422 `PAPERLESS_FORM_COLUMN_NOT_FOUND`: the collection has no column `name`. The message names the column and the collection. Add the column, or map the field to a column the collection has.
- 422 `PAPERLESS_CAPTURE_SCHEMA_MISMATCH`: the row does not fit. `field_errors` names each field and its message.

**Next.** Change a form without losing a colleague's edit, below.

## Change a form without overwriting a colleague

**Goal.** Update a form so that a concurrent save is refused instead of overwritten.

**Before you start.**
- The form exists.
- You hold `PROJECT_EDITOR` or higher.

**Steps.**
1. Read the form with `GET /forms/:formId`. Note `rev`.
2. Send `PUT /forms/:formId` with the changed `doc` and `if_rev` set to the `rev` you read. A save with no `if_rev` is unconditional and overwrites whatever is stored.
3. A 200 answer carries the new `rev`, which is the old one plus 1.

**Call it.**

`docs/snippets/illustrative/update-a-form.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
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
  title: "Visitor log",
  target: process.env.K9O_COLLECTION_SLUG,
  pages: [{ sections: [{ fields: [{ key: "name", type: "text", label: "Name", required: true, max: 100 }] }] }],
};

const current = (await paperless.forms.get({ formId: "visitor" })) as { rev: number };
const saved = await paperless.forms.update({ formId: "visitor", body: { if_rev: current.rev, doc } });
console.log(saved);
```

With curl:

`docs/snippets/illustrative/update-a-form.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X PUT "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "if_rev": 1,
    "doc": {
      "v": 2,
      "id": "visitor",
      "title": "Visitor log",
      "target": "<collection-slug>",
      "pages": [
        {
          "sections": [
            {
              "fields": [{ "key": "name", "type": "text", "label": "Name", "required": true, "max": 100 }]
            }
          ]
        }
      ]
    }
  }'
```

**Check.** The answer's `rev` is one higher than the `if_rev` you sent.

**When it goes wrong.**
- 409 `PAPERLESS_FORM_REV_CONFLICT`: another save landed first. Read the form again and reapply your change.
- 409 `PAPERLESS_FORM_TARGET_LOCKED`: the form's target collection is set once. Keep the stored target, or create a new form to write to another collection.
- 422 `PAPERLESS_FORM_ID_MISMATCH`: the `doc.id` differs from the id in the path.

**Next.** Handle a row captured on an older revision, below.

## Handle a row captured on an older revision

**Goal.** Accept a submission from a phone that filled the form before it changed.

**Before you start.**
- The bundle from `GET /applets` carries `revs`, the current revision of each form.
- The app stamps each row with the revision it was filled under, in `meta.form_rev` of the request body. The row's answers are in `data`.
- You hold `PROJECT_EDITOR` or higher.

**Steps.**
1. The app sends `POST /forms/:formId/submit` with `data` and `meta.form_rev` set. It may also send `meta.client_record_id`, a lower-case UUID version 4 that it keeps for the row.
2. If the stamp equals the current revision, or the row still fits the current form, the server answers 201.
3. If the stamp is older and the row no longer fits, the server stores the row and answers 409 `PAPERLESS_OFFLINE_SYNC_CONFLICT`.

**Call it.**

`docs/snippets/illustrative/submit-an-older-revision.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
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
```

With curl:

`docs/snippets/illustrative/submit-an-older-revision.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X POST "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor/submit" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "data": { "name": "Ada" },
    "meta": { "form_rev": 1, "client_record_id": "<client-record-id>" }
  }'
```

**Check.**
- The 409 body holds `record_id` and `meta.warnings`, one `{ field, message }` entry per problem. Answers to fields the form no longer has are left out of the stored row and named in the warnings.
- A resend of the same row with the same `meta.client_record_id` answers 200 with `created` set to `false`, and stores nothing new.

**When it goes wrong.**
- A row with no stamp, or a stamp at the current revision, that does not fit is refused with 422 `PAPERLESS_CAPTURE_SCHEMA_MISMATCH` and nothing is stored.
- 422 `PAPERLESS_CLIENT_RECORD_ID_INVALID`: `meta.client_record_id` is not a lower-case UUID version 4.

**Next.** Read forms, assignments and submission counts, below.

## Read forms, assignments and submission counts

**Goal.** See which forms exist, which ones you can fill, and how many rows each one has collected.

**Before you start.**
- Paperless is installed in project `<project-slug>`.
- The form `visitor` exists.
- You hold `PROJECT_MEMBER` or higher.

**Steps.**
1. List the forms.
2. Read one form with its scripts and revision.
3. List the forms you can fill.
4. Read the counts for one form.

**Call it.**

`docs/snippets/illustrative/list-forms.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.forms.list());
```

With curl:

`docs/snippets/illustrative/list-forms.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/forms" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/read-a-form.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.forms.get({ formId: "visitor" }));
```

With curl:

`docs/snippets/illustrative/read-a-form.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/list-pending-assignments.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.assignments.list({ query: { status: "pending" } }));
```

With curl:

`docs/snippets/illustrative/list-pending-assignments.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/assignments?status=pending" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/read-form-analytics.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.analytics.get({ formId: "visitor" }));
```

With curl:

`docs/snippets/illustrative/read-form-analytics.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/analytics/forms/visitor" \
  -H "Authorization: Bearer <operator-token>"
```

**Check.** The list holds the form `visitor`, and its `submissions.total` equals the number of documents in its target collection.

**When it goes wrong.**
- 404 `PAPERLESS_FORM_NOT_FOUND`: no form has the id. List the forms and use an id from the list.
- `truncated` is `true`: the read stopped at 10,000 rows, so the counts are a lower bound.

**Next.** Fill option lists from a collection, below.

## Load designer data and option lists

**Goal.** Read the templates the designer offers, turn a collection into an option list, and load every form for an offline client.

**Before you start.**
- Paperless is installed in project `<project-slug>`.
- The collection `<collection-slug>` has a column named `name`.
- You hold `PROJECT_EDITOR` or higher.

**Steps.**
1. Read the form templates and reference data.
2. Read the collection as `[value, label]` pairs and copy them into the `options` of a form.
3. Read the bundle of all forms.

**Call it.**

`docs/snippets/illustrative/read-form-config.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.config.get());
```

With curl:

`docs/snippets/illustrative/read-form-config.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/form-config" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/read-collection-options.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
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
```

With curl:

`docs/snippets/illustrative/read-collection-options.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/collections/<collection-slug>/options?value_field=id&label_field=name" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/read-the-form-bundle.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.applets.get());
```

With curl:

`docs/snippets/illustrative/read-the-form-bundle.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/applets" \
  -H "Authorization: Bearer <operator-token>"
```

**Check.** The options answer holds `pairs`, and the bundle holds each form id in `forms` and `revs`.

**When it goes wrong.**
- 400 `PAPERLESS_COLLECTION_OPTIONS_INVALID`: a name is empty or invalid. Correct it.
- 404 `COLLECTION_NOT_FOUND`: the collection does not exist.
- `notes` is not empty: rows were skipped, and each note says why.

**Next.** Add an agent to the roster, below.

## Add an agent to the roster

**Goal.** List an installed agent extension in the project roster without dropping the agents already there.

**Before you start.**
- Paperless is installed in project `<project-slug>`.
- An agent extension is installed.
- You hold `PROJECT_ADMIN`.

**Steps.**
1. Read the roster.
2. Send every stored entry together with the new one. A put replaces the whole roster. The curl command sends one entry, so add the stored entries to its `agents` array.

**Call it.**

`docs/snippets/illustrative/read-the-agent-roster.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: process.env.K9O_GATEWAY_URL,
  projectSlug: process.env.K9O_PROJECT_SLUG,
  apiKey: process.env.K9O_OPERATOR_TOKEN,
});
const paperless = k9o.extensions.get("paperless");

console.log(await paperless.roster.get());
```

With curl:

`docs/snippets/illustrative/read-the-agent-roster.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl "<gateway-url>/@<project-slug>/extensions/paperless/api/agent-roster" \
  -H "Authorization: Bearer <operator-token>"
```

`docs/snippets/illustrative/add-an-agent-to-the-roster.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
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
```

With curl:

`docs/snippets/illustrative/add-an-agent-to-the-roster.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X PUT "<gateway-url>/@<project-slug>/extensions/paperless/api/agent-roster" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{ "agents": [{ "extension_slug": "<agent-extension-slug>", "display_name": "Intake assistant" }] }'
```

**Check.** Reading the roster again shows the new entry and the earlier ones.

**When it goes wrong.**
- 422 `PAPERLESS_ROSTER_INVALID`: the `errors` array lists each problem.
- 503 `PAPERLESS_AGENT_SCOPE_UNSUPPORTED`: the deployment does not enforce agent limits. The operator upgrades the platform, then you save again.

**Next.** Remove a form, below.

## Remove a form

**Goal.** Delete a form that is no longer used. Rows already written to its target collection stay.

**Before you start.**
- Paperless is installed in project `<project-slug>`.
- The form is not published.
- You hold `PROJECT_EDITOR` or higher.

**Steps.**
1. Delete the form.

**Call it.**

`docs/snippets/illustrative/delete-a-form.ts`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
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
```

With curl:

`docs/snippets/illustrative/delete-a-form.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X DELETE "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor" \
  -H "Authorization: Bearer <operator-token>"
```

**Check.** The answer holds `deleted` set to `true`, and the form is gone from the list.

**When it goes wrong.**
- 409 `K9O_STATE_CONFLICT` with reason `form_published`: the platform refuses to delete a published form. Keep the form.
- 404 `PAPERLESS_FORM_NOT_FOUND`: the form is already gone.

**Next.** Publish a form as a public web page, below.

## Publish a form as a public web page

**Goal.** Let end users without an account fill a form on a web page.

**Before you start.**
- The form is saved.
- It uses only fields the public page accepts: not `table`, `file`, `photo`, `video`, `audio`, `signature`, or a `select` with `multiple`. A `location` field is accepted when its column is `json` or `jsonb`.
- You hold the role that creates publications in the Console. Publishing a form to anonymous visitors is an approvable action.

**Steps.**
1. In the Console, create a publication from the Paperless public-form template.
2. Bind it to the form's target collection and choose the fields the page may submit.
3. Open the page address the publication shows.

**Check.** The page lists the granted fields. A valid submission adds one row to the target collection.

**When it goes wrong.**
- A field you expected is missing: it is not in the publication's field grant, its type is not offered on the public page, or it is a select with no options.
- The page says "This form cannot be submitted online.": a required field is unavailable on the public page. Grant the field, or make it optional in the form.
- A field that a script shows or hides always shows: scripts do not run on the public page. A field's own `hidden` setting still applies.
- The submission is refused as too large: a public submission is one JSON object of at most 64 KiB.

**Next.** Embed the page in your own site, below.

## Embed the public page in your own site

**Goal.** Show the public form inside a page on a site you control.

**Before you start.**
- A publication exists and its page opens on its own.
- You hold the project admin role.

**Steps.**
1. Add the origin of your site (scheme, host and port, no path) to the extension's `frameAncestors` with `PUT /extensions-admin/paperless/public-settings` on the project.
2. Put the publication's page address in an `iframe` on your site.

**Check.** The form shows inside your page. In the browser console there is no message that the framing was refused.

**When it goes wrong.**
- The frame is blank and the console says the framing was refused: the origin is not in `frameAncestors`. With no origins set, the page cannot be framed anywhere.
- `frameAncestors` takes up to 20 origins of at most 300 characters.

**Next.** Change a form without losing a colleague's edit, above. See [api-reference.md](api-reference.md) for every route, table and error.
