curl -X POST "<gateway-url>/@<project-slug>/extensions/paperless/api/forms/visitor/submit" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "data": { "name": "Ada" },
    "meta": { "form_rev": 1, "client_record_id": "<client-record-id>" }
  }'
