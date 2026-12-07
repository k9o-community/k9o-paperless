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
