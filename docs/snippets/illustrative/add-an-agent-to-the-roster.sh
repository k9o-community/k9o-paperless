curl -X PUT "<gateway-url>/@<project-slug>/extensions/paperless/api/agent-roster" \
  -H "Authorization: Bearer <operator-token>" \
  -H "Content-Type: application/json" \
  -d '{ "agents": [{ "extension_slug": "<agent-extension-slug>", "display_name": "Intake assistant" }] }'
