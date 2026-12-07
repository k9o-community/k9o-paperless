# Paperless API reference

Every route requires an operator session token (`operator-jwt`); an API token or service token is refused with 403 `principal_not_admitted`. The Needs row of each entry gives the minimum role. Routes mount at `<gateway-url>/@<project-slug>/extensions/paperless/api`. Request and response bodies are JSON. In the SDK, `k9o.extensions.get("paperless")` returns a handle with one `group.verb` method per route; each takes `{ formId, slug, query, body }`, as the route has them, and returns the response body. The host refuses a request body over 1 MiB. The gateway adds `version: 2` to every JSON success body. It answers 401 for a missing or invalid token and 403 for a caller below the minimum role, before the extension runs.

## Functions

### `bff`

Serves every route listed under Routes and webhooks.

| | |
|---|---|
| Called by | the gateway, for each operator request to a route below |
| Needs | the route's own role; acts in the project named in the request path |
| Idempotent | per route; each entry states it |
| Limits | runtime `bun`, tier `sandbox`; request body 1 MiB |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| route request | object | yes | none | Method, path parameters, query, body and the caller's token claims; each route lists its own fields |

**Output**

| Field | Type | Notes |
|---|---|---|
| route answer | JSON object | Each route lists its own fields |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_METHOD_NOT_ALLOWED` | 405 | The method is not offered on the path | Use a method in the `allow` response header; a retry with the same method fails |
| `BFF_INTERNAL` | 500 | An unexpected failure; the body names no cause | Retry once; if it fails again, report it to the gateway operator |

## Routes and webhooks

Paperless receives no inbound webhooks.

### `GET /form-config`

SDK method: `config.get`.

Returns the starter form templates, conditional-logic presets and reference data sets the designer offers.

| | |
|---|---|
| Called by | operator (the designer, the mobile app) |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | 1 MiB request body |

**Input**: none.

**Output**

| Field | Type | Notes |
|---|---|---|
| `templates` | array of object | `{ id, name, schema }`; `schema` is a partial form document without `v` and `id` |
| `conditional_logic` | object | Rule presets keyed by name; each rule is `{ id, condition }` |
| `reference_sets` | object | Data sets keyed by name; each is `{ id, values }` |
| `config_version` | integer | Always `1` |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `BFF_INTERNAL` | 500 | An unexpected failure | Retry once |

**Example**: [read-form-config.ts](snippets/illustrative/read-form-config.ts), [read-form-config.sh](snippets/illustrative/read-form-config.sh)

### `GET /applets`

SDK method: `applets.get`.

Returns every stored form in one bundle for the mobile app.

| | |
|---|---|
| Called by | operator (the mobile app) |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | reads at most 200 forms |

**Input**: none.

**Output**

| Field | Type | Notes |
|---|---|---|
| `v` | integer | Always `2` |
| `forms` | object | Form document by form id |
| `revs` | object | Current integer revision by form id |
| `options` | object | Option lists that two or more forms hold with identical content, listed once by slug. A form's own list of the same slug wins. A client inlines the shared lists into each form |
| `scripts` | object | Script bodies by content hash, merged across forms |

**Errors**: only the platform errors in the Errors section.

**Example**: [read-the-form-bundle.ts](snippets/illustrative/read-the-form-bundle.ts), [read-the-form-bundle.sh](snippets/illustrative/read-the-form-bundle.sh)

### `GET /forms`

SDK method: `forms.list`.

Lists the forms in the project as an index, not the documents.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | reads at most 200 forms |

**Input**: none.

**Output**

| Field | Type | Notes |
|---|---|---|
| `forms` | array of object | `{ id, title, category?, rev, updated_at }` |
| `categories` | array of string | The distinct `category` labels, ignoring blanks, in first-seen order |

**Errors**: only the platform errors in the Errors section.

**Example**: [list-forms.ts](snippets/illustrative/list-forms.ts), [list-forms.sh](snippets/illustrative/list-forms.sh)

### `POST /forms`

SDK method: `forms.create`.

Creates a form from a version 2 form document. A create never overwrites an existing form.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_EDITOR` |
| Idempotent | no (a repeat with the same `doc.id` answers 409; a document with no id gets a new UUID each call) |
| Limits | form document 200,000 bytes; 400 fields; option list 1 to 5,000 entries; request body 1 MiB |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `doc` | object | yes | none | The form document, described below. The form id is `doc.id`; with no id the extension mints a UUID |
| `scripts` | object | no | none | Script body by content hash. Each key is the first 12 hexadecimal characters of the SHA-256 of the body's UTF-8 text. Each body is a string |

**Output** (status 201)

| Field | Type | Notes |
|---|---|---|
| `id` | string | The form id |
| `rev` | integer | `1` |
| `updated_at` | ISO 8601 timestamp | The save time |
| `doc` | object | The stored document; option lists no field uses are dropped |
| `scripts` | object | The stored scripts; only scripts a field handler references are kept |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_INVALID` | 400 | `doc` is missing or not an object; `scripts` is not an object of strings | Correct the body; a retry with the same body fails |
| `PAPERLESS_FORM_INVALID` | 422 | The document fails validation; the message lists every problem | Correct the document; a retry with the same body fails |
| `PAPERLESS_FORM_EXISTS` | 409 | A form with the id exists | Use another id, or update with `PUT /forms/:formId` |

**Example**: [create-a-form.ts](snippets/illustrative/create-a-form.ts), [create-a-form.sh](snippets/illustrative/create-a-form.sh)

#### Form document

The schema is closed: an unknown key at any level is refused.

| Key | Type | Required | Notes |
|---|---|---|---|
| `v` | integer | yes | Must be `2` |
| `id` | string | no | Set from the path id on `PUT`; from `doc.id`, else a minted UUID, on `POST`. Identifier, 1 to 63 characters |
| `title` | string | yes | Up to 500 characters |
| `about`, `category`, `start_status` | string | no | Up to 500 characters each |
| `target` | string | no | Slug of the collection that receives submissions; identifier, up to 63 characters |
| `display` | object | no | `title`, `subtitle`, `image`, `icon`; each a string |
| `pages` | array of object | yes | At least 1. Each page is `{ title?, sections }` with at least 1 section. Each section is `{ title?, fields }` |
| `options` | object | no | Option lists by slug. Each is an ordered array of `[value, label]` string pairs, 1 to 5,000 entries, with a non-empty value that is unique within the list. Every list a field names must be present |

A form holds at most 400 fields in all and serialises to at most 200,000 bytes. Field keys are identifiers of up to 63 characters and are unique within the form; a `button` is exempt from the uniqueness rule because it collects nothing. A field `label` is up to 2,000 characters. A handler in `on` is the content hash of a script, and the hash must be a key of `scripts`.

A form's `target` is set once. A later save that names another collection, or none, answers 409 `PAPERLESS_FORM_TARGET_LOCKED`.

#### Field types

| Type | Stored value | Settings |
|---|---|---|
| `text`, `textarea`, `email`, `phone`, `url` | string; `email` must have an address shape; `url` must be an `http` or `https` URL | `min` (whole number, 0 or more), `max` (whole number, 1 or more) as lengths; `pattern`; `pattern_message` (up to 200 characters); `default` |
| `number` | number | `min`, `max`, `decimals` (0 to 10), `step` (above 0; the value is `min`, or 0, plus a whole number of steps) |
| `rating` | whole number | `min`, `max` (default 1 and 5) |
| `date` | `YYYY-MM-DD`; the server also accepts a longer string that starts with a valid date and continues with `T` or a space | `min`, `max` |
| `time` | `HH:MM` or `HH:MM:SS`, 24-hour | `min`, `max` |
| `datetime` | ISO 8601 with a UTC offset (`Z` or `+HH:MM`); a value with no offset is refused | `min`, `max` |
| `select` | string, or array of strings with `multiple`; each must be an option value | `options`, or `parent_field` with `options_by_parent` (a single-choice parent select; both together); `max_items` (1 or more); `display` (`radio`) |
| `toggle` | boolean | `states` (`on` and `off`, each `{ value, label }`; the two values differ) |
| `photo` | string (storage reference) | `max_width`, `max_height` (whole pixels, 1 or more), `crop`, `accept`, `max_bytes` |
| `file` | string (storage reference) | `accept` (1 to 30 entries, each an extension such as `.pdf` or a media type such as `image/*`), `max_bytes` (1 to 524,288,000) |
| `video`, `audio` | string (storage reference) | `accept`, `max_bytes`, `max_seconds` (1 to 3,600) |
| `signature` | string (storage reference) | none |
| `location` | `{ latitude, longitude, captured_at? }`: two numbers (latitude -90 to 90, longitude -180 to 180) and, when known, the capture time (ISO 8601 with an offset) | none |
| `table` | array of row objects keyed by column key; a row with no value in any cell is dropped | `columns` (1 to 30, with unique keys; column types `text`, `number`, `date`, `time`, `datetime`, `select`, `toggle`), `min_rows` (0 or more; 1 when the table is required and `min_rows` is unset), `max_rows` (1 to 500). A submission of more than 1,000 rows is refused |
| `button` | nothing | `on.click` |

Every field may also carry `required`, `hidden`, `readonly`, `hint`, `default` and the handlers `on.change`, `on.validate` and `on.click`. A table column takes `key`, `type`, `label`, `hint`, `required`, `default`, `min`, `max`, `decimals`, `options`, `pattern`, `pattern_message` and `step`. A `hidden` field is not demanded when empty, and a `default` fills an empty value. A `pattern` is a regular expression the whole value must match: at most 200 characters, no back-references, no repeated group that itself repeats. A value longer than 10,000 characters does not match.

### `GET /forms/:formId`

SDK method: `forms.get`.

Returns one form with its scripts and revision.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | 1 MiB request body |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `formId` (path) | string | yes | none | The form id |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `id` | string | The form id |
| `rev` | integer | The current revision |
| `updated_at` | ISO 8601 timestamp | The last save time |
| `doc` | object | The form document |
| `scripts` | object | Script body by content hash; data for the client, never run by the server |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_NOT_FOUND` | 404 | No form has the id | Check the id with `GET /forms`; a retry succeeds only after the form exists |

**Example**: [read-a-form.ts](snippets/illustrative/read-a-form.ts), [read-a-form.sh](snippets/illustrative/read-a-form.sh)

### `PUT /forms/:formId`

SDK method: `forms.update`.

Replaces a form's document and scripts and raises its revision by 1.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_EDITOR` |
| Idempotent | no (each save raises `rev` by 1) |
| Limits | form document 200,000 bytes; 400 fields; request body 1 MiB |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `formId` (path) | string | yes | none | The form id. It is authoritative |
| `doc` | object | yes | none | The form document. If `doc.id` is present it must equal the path id |
| `scripts` | object | no | none | As in `POST /forms` |
| `if_rev` | integer | no | none | The revision last read, 0 or more. With it, a different current revision answers 409. Without it, the save is unconditional |

**Output** (status 200): as `POST /forms`, with `rev` one higher than the stored revision. A save with no `if_rev` for an id that does not exist creates the form at `rev` 1; with `if_rev` it answers 409.

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_INVALID` | 400 | `doc` is missing or not an object; `scripts` is not an object of strings; `if_rev` is not a non-negative integer | Correct the body; a retry with the same body fails |
| `PAPERLESS_FORM_INVALID` | 422 | The document fails validation | Correct the document |
| `PAPERLESS_FORM_ID_MISMATCH` | 422 | `doc.id` differs from the path id | Send the path id, or omit `doc.id` |
| `PAPERLESS_FORM_TARGET_LOCKED` | 409 | The stored form has a target and the document names another, or none | Keep the stored target; create a new form to write to another collection |
| `PAPERLESS_FORM_REV_CONFLICT` | 409 | `if_rev` differs from the current revision | Read the form again, reapply the change and send the new `rev`; the retry can succeed |

**Example**: [update-a-form.ts](snippets/illustrative/update-a-form.ts), [update-a-form.sh](snippets/illustrative/update-a-form.sh)

### `DELETE /forms/:formId`

SDK method: `forms.delete`.

Deletes a form and its scripts. Rows already written to the target collection stay.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_EDITOR` |
| Idempotent | no (a second call answers 404) |
| Limits | 1 MiB request body |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `formId` (path) | string | yes | none | The form id |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `deleted` | boolean | Always `true` |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_NOT_FOUND` | 404 | No form has the id | None; the form is already gone |
| `K9O_STATE_CONFLICT` | 409 | `context.reason` is `form_published`: the platform refuses to delete a published form | Keep the form; a retry fails while the form is published |

**Example**: [delete-a-form.ts](snippets/illustrative/delete-a-form.ts), [delete-a-form.sh](snippets/illustrative/delete-a-form.sh)

### `POST /forms/:formId/submit`

SDK method: `forms.submit`.

Checks a row against the form and writes one row to the form's target collection.

| | |
|---|---|
| Called by | operator (the Console, the mobile app) |
| Needs | `PROJECT_EDITOR`, and the platform's write permission on the target collection |
| Idempotent | yes when `meta.client_record_id` is sent (key: that id, which becomes the row's `id`); no otherwise |
| Limits | request body 1 MiB; table fields up to 500 rows |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `formId` (path) | string | yes | none | The form id |
| `data` | object | yes | none | Field values by key. An unknown key is refused. A key `id` is refused |
| `meta.form_rev` | integer | no | none | The form revision the row was filled under (the bundle's `revs`) |
| `meta.client_record_id` | string | no | none | A UUID version 4 in lower case, minted once per row; a resend carries the same value |

**Output**

| Case | Status | Body |
|---|---|---|
| The row fits and was created | 201 | `{ ok: true, record_id, created: true }` |
| A resend of a stored row (same `meta.client_record_id`) | 200 | `{ ok: true, record_id, created: false }` |
| The row does not fit and `meta.form_rev` is older than the form's `rev` | 409 | `PAPERLESS_OFFLINE_SYNC_CONFLICT`; the row is stored without the fields the form no longer has; `record_id` and `meta.warnings` (`{ field, message }` each) and `meta.form_rev` (the current revision) are in the body |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_NOT_FOUND` | 404 | No form has the id | Check the id |
| `PAPERLESS_CLIENT_RECORD_ID_INVALID` | 422 | `meta.client_record_id` is not a lower-case UUID version 4 | Send a valid id |
| `PAPERLESS_CAPTURE_SCHEMA_MISMATCH` | 422 | The row does not fit the form, at the current revision or with no `meta.form_rev`; `field_errors` holds one message per field key (`""` is the body itself); nothing is stored | Correct the row; a retry with the same row fails |
| `PAPERLESS_OFFLINE_SYNC_CONFLICT` | 409 | See Output | The row is stored; review `meta.warnings`; do not resend as a new row |
| `PAPERLESS_FORM_NO_TARGET` | 422 | The form names no target collection | Set a target and save the form; then retry |
| `PAPERLESS_FORM_RESERVED_KEY` | 422 | A field is keyed `id` | Rename the field key; then retry |
| `PAPERLESS_FORM_TARGET_NOT_FOUND` | 422 | The target collection does not exist | Create the collection; then retry |
| `PAPERLESS_FORM_COLUMN_NOT_FOUND` | 422 | A field is mapped to a column the target collection does not have; the message names the column and the collection | Add the column or change the field; then retry |

Clients tell the 422 answers apart by `code`, not by status. Other platform refusals pass through with their code (see Errors).

**Example**: [submit-a-row.ts](snippets/illustrative/submit-a-row.ts), [submit-a-row.sh](snippets/illustrative/submit-a-row.sh), [submit-an-older-revision.ts](snippets/illustrative/submit-an-older-revision.ts), [submit-an-older-revision.sh](snippets/illustrative/submit-an-older-revision.sh)

### `GET /analytics/forms/:formId`

SDK method: `analytics.get`.

Counts the documents in the form's target collection: in total, by `status`, by day for the last 30 days, and against the form's required fields.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | window 30 days (UTC); reads 500 rows per page and stops after 20 pages, 10,000 rows |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `formId` (path) | string | yes | none | The form id |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `form_id` | string | The form id |
| `target` | string or null | The collection read; `null` when the form names none |
| `generated_at` | ISO 8601 timestamp | When the rollup ran |
| `submissions.total` | integer | Documents read |
| `submissions.by_status` | object | Count per document `status`; `unspecified` when a document has none |
| `submissions.last_30_days` | object | `from` and `to` (first and last UTC day), `total`, and `by_day`: one `{ date, count }` per day, oldest first, zero-filled |
| `submissions.undated` | integer | Documents with no readable `created_at` or `createdAt`; counted in `total`, in no day |
| `completion` | object | `complete`, `incomplete` and `rate` (`null` with no documents). A document is complete when every required, visible, value-bearing field has a value |
| `truncated` | boolean | `true` when the read stopped at 20 pages; the counts are then a lower bound |

A collection shared by several forms counts all of its documents. The extension keeps no view or event data, so there are no view counts.

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_FORM_NOT_FOUND` | 404 | No form has the id | Check the id |

A target collection that does not exist yields zero documents, not an error.

**Example**: [read-form-analytics.ts](snippets/illustrative/read-form-analytics.ts), [read-form-analytics.sh](snippets/illustrative/read-form-analytics.sh)

### `GET /collections/:slug/options`

SDK method: `collections.options`.

Returns a collection's rows as `[value, label]` pairs for the designer to copy into a form option list.

| | |
|---|---|
| Called by | operator (the designer) |
| Needs | `PROJECT_EDITOR` |
| Idempotent | yes (read only) |
| Limits | 5,000 pairs; reads 500 rows per page, up to 20 pages; slug and field names up to 63 characters |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `slug` (path) | string | yes | none | Collection slug; identifier, up to 63 characters |
| `value_field` (query) | string | no | `id` | Document field that carries the value; identifier, up to 63 characters |
| `label_field` (query) | string | no | `name` | Document field that carries the label; identifier, up to 63 characters |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `pairs` | array of `[string, string]` | In row order. A row with a missing or empty value, a missing label or a repeated value is skipped |
| `notes` | array of string | Why rows were skipped, or that the read stopped before the end of the collection |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_COLLECTION_OPTIONS_INVALID` | 400 | `slug`, `value_field` or `label_field` is empty, or is not a valid name; nothing is read | Correct the name; a retry with the same name fails |
| `COLLECTION_NOT_FOUND` | 404 | The collection does not exist | Check the slug; a retry succeeds after the collection exists |

**Example**: [read-collection-options.ts](snippets/illustrative/read-collection-options.ts), [read-collection-options.sh](snippets/illustrative/read-collection-options.sh)

### `GET /forms/assignments`

SDK method: `assignments.list`.

Returns the forms the caller can fill, as the caller's inbox.

| | |
|---|---|
| Called by | operator (the Console inbox) |
| Needs | `PROJECT_MEMBER` |
| Idempotent | yes (read only) |
| Limits | reads at most 200 forms; `assigned_to` up to 63 characters |

The route reads the stored forms. It does not read the `assignments` table. A form is fillable when it names a target collection and has at least one field that collects a value. Each fillable form comes back as one `pending` assignment to the caller, with `assignment_id` and `form_id` set to the form id, `form_version` the form's revision as a string, `assigned_by` set to `system` and `assigned_at` the form's last save time.

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `status` (query) | string | no | none | `pending`, `in_progress`, `submitted` or `expired`; any other value is ignored |
| `assigned_to` (query) | string | no | none | Matches only the caller's own id; an empty value is ignored |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `assignments` | array of object | `{ assignment_id, form_id, form_version, assignee: { kind, id }, status, assigned_by, assigned_at, due_at? }` |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `K9O_INVALID_CHARACTER` | 400 | `assigned_to` is not a valid identifier of up to 63 characters | Correct the value; a retry with the same value fails |
| `PAPERLESS_UNAUTHENTICATED` | 401 | The request carries no operator subject | Sign in again; a retry with a valid token can succeed |

**Example**: [list-pending-assignments.ts](snippets/illustrative/list-pending-assignments.ts), [list-pending-assignments.sh](snippets/illustrative/list-pending-assignments.sh)

### `GET /agent-roster`

SDK method: `roster.get`.

Returns the project's agent roster.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (read only) |
| Limits | one roster per project |

**Input**: none.

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `agents` | array of object | The roster entries; empty when none is saved |
| `updated_at` | ISO 8601 timestamp or null | `null` when none is saved |

**Errors**: only the platform errors in the Errors section.

**Example**: [read-the-agent-roster.ts](snippets/illustrative/read-the-agent-roster.ts), [read-the-agent-roster.sh](snippets/illustrative/read-the-agent-roster.sh)

### `PUT /agent-roster`

SDK method: `roster.put`.

Replaces the roster after validating it.

| | |
|---|---|
| Called by | operator |
| Needs | `PROJECT_ADMIN` |
| Idempotent | yes (the same body leaves the same roster) |
| Limits | request body 1 MiB |

**Input**

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `agents` | array of object | yes | none | A body with no array is treated as an empty roster. Each entry is below |
| `agents[].extension_slug` | string | yes | none | Identifier, up to 63 characters; unique in the roster |
| `agents[].display_name` | string | yes | none | One line of text, up to 200 characters |
| `agents[].scope_constraints` | object | no | none | Keys `collections` and `views` (each a non-empty array of string) and `record_types` (a non-empty array of `{ collection, field, values }`, one per collection, narrowing that collection's rows to those whose `field` is one of `values`; no value is empty) |
| `agents[].end_users` | object | no | none | `allowed` (must be `true`), `groups` and `roles` (arrays of identifier of up to 63 characters). Without it the agent is for operators only |

**Output** (status 200)

| Field | Type | Notes |
|---|---|---|
| `ok` | boolean | `true` |
| `agents` | array of object | The saved entries |

**Errors**

| Code | Status | When | What to do |
|---|---|---|---|
| `PAPERLESS_ROSTER_INVALID` | 422 | The roster fails validation; the body's `errors` array lists each problem | Correct the entries; a retry with the same body fails |
| `PAPERLESS_AGENT_SCOPE_UNSUPPORTED` | 503 | The platform deployment does not enforce agent limits. Nothing is saved; saving an empty roster still works | The operator upgrades the platform, then saves again |

**Example**: [add-an-agent-to-the-roster.ts](snippets/illustrative/add-an-agent-to-the-roster.ts), [add-an-agent-to-the-roster.sh](snippets/illustrative/add-an-agent-to-the-roster.sh)

### `POST /public/form`

The template a publication instantiates. It has no handler: an admin creates the publication, and the platform serves the page and performs the insert, so no Paperless code runs on this path.

| | |
|---|---|
| Called by | an anonymous end user, through a publication |
| Needs | a publication that binds the form's target collection and a field grant |
| Idempotent | no (the template declares no key) |
| Limits | one JSON object of at most 64 KiB, with no arrays |

**Input**: the fields in the publication's field grant. The page applies `required`, `hidden`, `readonly`, `default`, `min`, `max`, `pattern`, `step` and the email shape, and steps through multi-page forms. Form scripts do not run. A page with a required field it cannot offer shows "This form cannot be submitted online." and no inputs.

Not submittable on the public page: `table`, `file`, `photo`, `video`, `audio`, `signature`, a `select` with `multiple`, and `button` (collects nothing). A `location` field is submittable when its column is `json` or `jsonb`; the page sends `{ latitude, longitude, captured_at }` and the platform does not validate that shape for an anonymous caller.

**Output** and **Errors**: answered by the platform, not by Paperless.

Embedding: the page is framed only by the origins in the install's `frameAncestors`; with none set it cannot be framed. `PUT` and `GET /extensions-admin/paperless/public-settings` on the project read and write `{ frameAncestors, submitCorsOrigins }`, each up to 20 origins of at most 300 characters.

## Tables

Every table is in the extension's own schema for the project. No code expires a row.

### `forms`

One row per form. The platform publishes a form by reading `title` and `doc` from this row.

| Column | Type | Null | Default | Meaning |
|---|---|---|---|---|
| `form_id` | text | no | none | Primary key; the form id |
| `title` | text | no | empty string | Form title |
| `category` | text | yes | none | Grouping label |
| `rev` | integer | no | `1` | Revision; raised by 1 on each save |
| `doc` | jsonb | no | `{}` | The form document |
| `id` | text | no | generated from `form_id` | The key the publish contract names; never written |
| `updated_at` | timestamptz | no | `now()` | Last save |

Indexes: the primary key on `form_id`. Read by the form, bundle, submit, analytics and inbox routes; written by `POST`, `PUT` and `DELETE /forms`. Removed with the form. A read returns at most 200 rows.

### `form_scripts`

One row per form; the script bodies its handlers bind, stored as data and never run by the server.

| Column | Type | Null | Default | Meaning |
|---|---|---|---|---|
| `form_id` | text | no | none | Primary key; the form id |
| `scripts` | jsonb | no | `{}` | Script body by content hash |
| `updated_at` | timestamptz | no | `now()` | Last save |

Indexes: the primary key. Written by `POST` and `PUT /forms`; read by `GET /forms/:formId` and `GET /applets`; removed with the form. A read returns at most 200 rows.

### `agent_roster`

One row per project.

| Column | Type | Null | Default | Meaning |
|---|---|---|---|---|
| `project_id` | text | no | none | Primary key; the value `project` |
| `agents` | jsonb | no | `[]` | The roster entries |
| `updated_at` | timestamptz | no | `now()` | Last save |

Indexes: the primary key. Read by `GET /agent-roster` and written by `PUT /agent-roster`, both `PROJECT_ADMIN`. A read returns 1 row.

### `assignments`

The table exists. No route reads or writes it, so it holds no rows and scopes no form. `GET /forms/assignments` builds its list from the stored forms.

| Column | Type | Null | Default | Meaning |
|---|---|---|---|---|
| `assignment_id` | text | no | none | Primary key |
| `form_id` | text | no | none | The form |
| `form_version` | integer | no | none | The form revision |
| `assignee_kind` | text | no | none | `user` or `group` |
| `assignee_user_id` | text | yes | none | Set when the kind is `user`; a user identifier |
| `assignee_group_id` | text | yes | none | Set when the kind is `group` |
| `status` | text | no | `pending` | `pending`, `in_progress`, `submitted` or `expired` |
| `assigned_by` | text | no | none | An opaque member id or `system`; a user identifier |
| `assigned_at` | timestamptz | no | `now()` | When it was assigned |
| `due_at` | timestamptz | yes | none | Optional due time |

Exactly one of the two assignee columns is set, the one that matches the kind. Indexes: the primary key; `assignments_form` on `form_id`; `assignments_user` on `assignee_user_id` where it is set; `assignments_group` on `assignee_group_id` where it is set. No route reads or writes this table.

## Settings

Paperless declares no settings of its own. The platform holds these two for the public page of the install. Read and write them with `GET` and `PUT /extensions-admin/paperless/public-settings` on the project.

| Setting | Type | Default | Range | Who can change it | Meaning |
|---|---|---|---|---|---|
| `frameAncestors` | array of string | none | up to 20 origins of at most 300 characters | project admin | Origins that may frame the public page; with none set it cannot be framed |
| `submitCorsOrigins` | array of string | none | up to 20 origins of at most 300 characters | project admin | Origins allowed to submit across origins |

## Errors

Where an error carries a `reason`, it is in `context.reason`.

| Code | Status | Reasons and meaning | Retry can succeed |
|---|---|---|---|
| `PAPERLESS_UNAUTHENTICATED` | 401 | `GET /forms/assignments` received no operator subject | Yes, with a valid token |
| `PAPERLESS_METHOD_NOT_ALLOWED` | 405 | The method is not offered on the path; the `allow` header lists the methods that are | Yes, with a listed method |
| `PAPERLESS_FORM_ID_REQUIRED` | 400 | The path has no form id | Yes, with an id |
| `PAPERLESS_FORM_NOT_FOUND` | 404 | No form has the id | Only after the form exists |
| `PAPERLESS_FORM_EXISTS` | 409 | A form with the id exists | Yes, with another id |
| `PAPERLESS_FORM_ID_MISMATCH` | 422 | `doc.id` differs from the path id | Yes, with matching ids |
| `PAPERLESS_FORM_INVALID` | 400, 422 | 400: `doc` missing or not an object, `scripts` not an object of strings, `if_rev` not a non-negative integer. 422: the document fails validation (unknown key, `v` not 2, an id or key that is not a valid identifier, a field over its limit, a duplicate field key, an option list that is empty, repeated or too long, a missing option list, a handler with no script, a script whose key is not the hash of its body, a size or field-count limit exceeded) | No; change the body |
| `PAPERLESS_FORM_REV_CONFLICT` | 409 | `if_rev` differs from the current revision | Yes, after reading the form again |
| `PAPERLESS_FORM_TARGET_LOCKED` | 409 | The form's target collection is set once; a save that names another, or none, is refused | No; create a new form |
| `PAPERLESS_FORM_NO_TARGET` | 422 | The form names no target collection | Yes, after a target is set |
| `PAPERLESS_FORM_RESERVED_KEY` | 422 | A field is keyed `id` | Yes, after the key is renamed |
| `PAPERLESS_FORM_TARGET_NOT_FOUND` | 422 | The form's target collection does not exist in the project | Yes, after the collection exists |
| `PAPERLESS_FORM_COLUMN_NOT_FOUND` | 422 | A field is mapped to a column the target collection does not have | Yes, after the column exists |
| `PAPERLESS_CAPTURE_SCHEMA_MISMATCH` | 422 | The row does not fit the form; `field_errors` names each field | No; change the row |
| `PAPERLESS_OFFLINE_SYNC_CONFLICT` | 409 | The row was captured on an older revision and no longer fits; it is stored; `record_id` and `meta.warnings` are in the body | No; the row is stored |
| `PAPERLESS_CLIENT_RECORD_ID_INVALID` | 422 | `meta.client_record_id` is not a lower-case UUID version 4 | Yes, with a valid id |
| `PAPERLESS_COLLECTION_OPTIONS_INVALID` | 400 | `slug`, `value_field` or `label_field` is empty or is not a valid name | Yes, with valid names |
| `COLLECTION_NOT_FOUND` | 404 | The collection named in `GET /collections/:slug/options` does not exist | Only after the collection exists |
| `PAPERLESS_ROSTER_INVALID` | 422 | The roster fails validation; `errors` lists each problem | No; change the roster |
| `PAPERLESS_AGENT_SCOPE_UNSUPPORTED` | 503 | The platform deployment does not enforce agent limits, so the roster is not saved | Yes, after the operator upgrades the platform |
| `K9O_INVALID_CHARACTER` | 400 | `assigned_to` is not a valid identifier | Yes, with a valid value |
| `K9O_STATE_CONFLICT` | 409 | The platform refuses the change. Reason `form_published`: the form to delete is published | Yes, after the form is unpublished |
| `K9O_NOT_FOUND` | 404 | The platform has no such object | Only after the object exists |
| `K9O_EXTENSION_PERMISSION_DENIED` | 403 | The extension lacks a permission for the call | Only after the permission is granted |
| `BFF_INTERNAL` | 500 | An unexpected failure; the body names no cause | Possibly; retry once |

Any other platform code (`K9O_*`) keeps its code and answers 500.
