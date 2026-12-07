# Paperless

Paperless turns a form you design into a record in one of your project's collections. You build forms in the Console and fill them from the Console, a public page or a mobile app. Each submission is checked against the form and written as one row. It connects to no external system.

## Contents

1. [Quick start](#1-quick-start)
2. [What it does and does not do](#2-what-it-does-and-does-not-do)
3. [Requirements](#3-requirements)
4. [Install and configure](#4-install-and-configure)
5. [Troubleshooting](#5-troubleshooting)
6. [What it stores and where it sends data](#6-what-it-stores-and-where-it-sends-data)
7. [Limits](#7-limits)
8. [Placeholders](#8-placeholders)
9. [Where to go next](#9-where-to-go-next)

## 1. Quick start

Install Paperless from the extension catalogue in project `<project-slug>` and approve its permissions ([section 4](#4-install-and-configure)). Paperless declares no settings. You need the `PROJECT_EDITOR` role or higher ([section 3](#3-requirements)). Then create a form with one `text` field and write to the collection `<collection-slug>`:

Install the SDK:

```sh
bun add @k9o/core
```

`docs/snippets/illustrative/create-a-form.ts`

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
  title: "Visitor",
  target: process.env.K9O_COLLECTION_SLUG,
  pages: [{ sections: [{ fields: [{ key: "name", type: "text", label: "Name", required: true, max: 100 }] }] }],
};

const form = await paperless.forms.create({ body: { doc } });
console.log(form);
```

With curl:

`docs/snippets/illustrative/create-a-form.sh`

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```sh
curl -X POST "<gateway-url>/@<project-slug>/extensions/paperless/api/forms" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "doc": {
      "v": 2,
      "id": "visitor",
      "title": "Visitor",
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

A 201 answer carries the stored form, described under [`POST /forms`](api-reference.md#post-forms).

Submitting a row, and the other calls, are in [usage-guide.md](usage-guide.md). The files are in [snippets/](snippets/illustrative/).

## 2. What it does and does not do

Paperless does:

- Store form definitions (version 2 documents) in its own `forms` table. Each save raises the form's revision by 1.
- Offer 20 field types: `text`, `textarea`, `number`, `date`, `time`, `datetime`, `email`, `phone`, `url`, `select`, `toggle`, `rating`, `signature`, `file`, `photo`, `video`, `audio`, `location`, `table`, `button`.
- Serve a published form as a public web page from a publication an admin creates. The page applies `required`, `hidden`, `readonly`, `default`, `min`, `max` and the email shape, and steps through multi-page forms.
- Check every submission against the published form with one validator, which the server and the mobile app both run.
- Write a valid submission as one row in the form's target collection.
- Accept a submission captured offline against an older form revision, store it, and answer 409 with a list of warnings.
- Report submissions per day for the last 30 days.
- Keep an agent roster, and list the forms the caller can fill, as pending assignments, through `GET /forms/assignments`.

Paperless does not:

- Run form scripts on the server. Scripts are stored as data and run only in the Console designer and the mobile app.
- Receive inbound webhooks.
- Take file bytes. A form's `file`, `photo`, `video` and `audio` fields hold storage references, and the extension API accepts JSON only, up to 1 MiB per request.
- Read or write the `assignments` table: no route does. `GET /forms/assignments` builds its list from the stored forms.
- Run scripts on the public web page. Its content security policy allows no script evaluation, so a form that depends on a script for conditional visibility shows every field with its static rules.
- Offer the `table`, `file`, `photo`, `video`, `audio` and `signature` fields, or a `select` with `multiple`, on the public web page. A `location` field works there only when its column is `json` or `jsonb`: the page takes latitude and longitude (typed, or read from the device) and the capture time, and sends the position nowhere but the form's own submission: it draws no map and has no map link. The platform does not check the shape of that value for an anonymous end user. A public submission is one JSON object of at most 64 KiB with no arrays.

## 3. Requirements

| Item | Value |
|---|---|
| Project | One project on a gateway you operate, reachable at `<gateway-url>` |
| Operator role to design forms | `PROJECT_EDITOR` or higher |
| Operator role to manage the agent roster | `PROJECT_ADMIN` |
| Permissions the extension requests | `collections.read("*")`, `documents.read("*")`, `documents.write("*")`, `files.write("*")`, and read and write on its own tables |
| Runtime for the TypeScript examples | Bun 1.3.13, with the `@k9o/core` package |
| Target collection | One collection per form, chosen in the form's settings |

## 4. Install and configure

Install Paperless from the extension catalogue in the Console, in project `<project-slug>`, and approve the permissions listed in [section 3](#3-requirements).

Paperless declares no settings. Each form carries its own configuration in its definition:

| Form property | Meaning | Range |
|---|---|---|
| `id` | The form's identifier | Set once; a later save with a different id answers 422 `PAPERLESS_FORM_ID_MISMATCH` |
| `title` | Display name | Text |
| `category` | Grouping label | Text |
| `target` | Collection that receives submissions | A collection that exists in the project |
| `pages` | Pages, each with sections, each with fields | 1 to 400 fields in all |
| `start_status` | A status label the form carries | Stored and returned unchanged; Paperless does not apply it to the submissions it writes |

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| 422 `PAPERLESS_CAPTURE_SCHEMA_MISMATCH` | The row does not fit the form | Read `field_errors`; each key names one field and its message |
| 422 `PAPERLESS_FORM_NO_TARGET` | The form names no target collection | Set a target in the form's settings and save |
| 422 `PAPERLESS_FORM_RESERVED_KEY` | A field is keyed `id` | Rename the field key |
| 409 `PAPERLESS_FORM_REV_CONFLICT` | Someone saved after you read the form | Read the form again and reapply your change |
| 409 `PAPERLESS_OFFLINE_SYNC_CONFLICT` | The row was captured on an older revision and no longer fits | The row is stored; read `meta.warnings` and review the record named by `record_id` |
| 409 `K9O_STATE_CONFLICT` with reason `form_published` | The platform refuses to delete a published form | Keep the form |

## 6. What it stores and where it sends data

| Table | Holds |
|---|---|
| `forms` | `form_id`, `title`, `category`, `rev`, `doc` (the form definition), `updated_at` |
| `form_scripts` | The scripts a form references, by content hash |
| `agent_roster` | `project_id`, `agents` (agent extension ids and display names), `updated_at` |
| `assignments` | `assignment_id`, `form_id`, `form_version`, `assignee_kind`, `assignee_user_id`, `assignee_group_id`, `status`, `assigned_by`, `assigned_at`, `due_at` |

No route reads or writes `assignments`. `assignee_user_id` and `assigned_by` hold user identifiers. No other column holds personal data. Submitted answers are written to the target collection you choose, not to a Paperless table.

Paperless calls no vendor API host and sends no data to any host outside your gateway.

## 7. Limits

| Limit | Value |
|---|---|
| Form definition size | 200,000 bytes |
| Fields per form | 400 |
| Options in one option list | 5,000 |
| Table columns | 1 to 30 |
| Table rows | up to 500 |
| `accept` entries on a file field | up to 30 |
| `max_bytes` on a file field | 1 to 524,288,000 |
| `max_seconds` on a video or audio field | 1 to 3,600 |
| `pattern` length | up to 200 characters |
| Value tested against a `pattern` | up to 10,000 characters |
| Extension API request body | 1 MiB |
| Public web page submission | one JSON object, at most 64 KiB, no arrays |
| Analytics window | 30 days |
| Analytics read | 500 rows per page, up to 20 pages |

## 8. Placeholders

| Placeholder | Stands for | Where to find it |
|---|---|---|
| `K9O_GATEWAY_URL` | The TypeScript examples read the `K9O_` environment variables. This one is the value of `<gateway-url>` | As for `<gateway-url>` |
| `K9O_PROJECT_SLUG` | The value of `<project-slug>` | As for `<project-slug>` |
| `K9O_OPERATOR_TOKEN` | The value of `<operator-token>` | As for `<operator-token>` |
| `K9O_COLLECTION_SLUG` | The value of `<collection-slug>` | As for `<collection-slug>` |
| `<gateway-url>` | The base URL of your gateway | The Console's project settings, or your operator |
| `<project-slug>` | The slug of your project | The project's page in the Console |
| `<collection-slug>` | The slug of the collection that receives a form's submissions | The collection's page in the Console |
| `<operator-token>` | An operator session token (`operator-jwt`) for the project, sent as a bearer token. An API token or service token is refused with 403 `principal_not_admitted` | The signed-in Console session of an operator |
| `<client-record-id>` | A lower-case UUID version 4 you mint once per row and resend unchanged | Generate one per row |
| `K9O_AGENT_SLUG` | The value of `<agent-extension-slug>` | As for `<agent-extension-slug>` |
| `<agent-extension-slug>` | The slug of an installed agent extension | The extensions page of your project in the Console |

## 9. Where to go next

- [usage-guide.md](usage-guide.md): design, publish and submit a form. `snippets/illustrative/` holds each of its calls in TypeScript and curl.
- [api-reference.md](api-reference.md): every route, table, error and limit.
