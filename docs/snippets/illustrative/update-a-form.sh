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
