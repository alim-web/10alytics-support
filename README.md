# 10Alytics Support Widget — V3.1

Static frontend, no build or dependencies required. Preserve the existing Vercel production deployment while testing this package on a GitHub branch (for example `supportbot-v3`).

## Deploy and test
1. Activate/publish Supportbot V3 on the public n8n instance. A local Postman test does not establish that the Railway deployment has V3 installed.
2. Replace the existing frontend files on the test branch with the files in this package. Ensure the main page is named `index.html`. The package references `10alytics-logo.webp` throughout.
3. Open the Vercel preview deployment's `/demo.html`. Its endpoint is configured as `https://myspace.aiagencylondon.com/webhook/support-chat-v3`, preserved from the uploaded frontend. Change it if V3 is hosted elsewhere.
4. If embedding on a separate website, update the host page's `window.TenAlyticsSupportConfig.apiUrl` or script `data-api-url` to the actual public V3 production webhook, and point `widgetUrl` at the preview frontend's `index.html` for testing. The loader intentionally honors the supplied configuration rather than silently overriding V2 integrations.
5. Allow the Vercel widget origin in the n8n webhook/proxy CORS configuration. Verify OPTIONS/preflight and POST work in the browser. Do not put API secrets in the static frontend.
6. Test greetings, email change (relevant images), reset link inbox, clarification followed by `I want to change it`, old-email access follow-up, support referral, HTTP/network failures, reopening separate conversations and mobile layout.
7. After acceptance, merge the test branch and update the live embed config to V3. Keep V2 available for rollback.

Example embed (replace the frontend host):
```html
<script>
window.TenAlyticsSupportConfig = {
  widgetUrl: 'https://YOUR-VERCEL-PROJECT.vercel.app/index.html',
  apiUrl: 'https://myspace.aiagencylondon.com/webhook/support-chat-v3',
  accentColor: '#DA6727',
  position: 'right'
};
</script>
<script src="https://YOUR-VERCEL-PROJECT.vercel.app/widget-loader.js"></script>
```

## Notes
- Supports V3 `images[]`, legacy single image, clickable images and official source links. Images are grouped below the response with step captions; no inline step placement is attempted.
- Basic formatting: bold, HTTP(S)/www/email links, Markdown links and preserved numbered lines. Not a full Markdown renderer; untrusted message HTML is displayed as text.
- V3 has its own local storage keys. Old V2 history is left untouched, not migrated. Clearing V3 local history does not delete server-side session data. Browser storage may be unavailable in some embedded contexts.
- Human referral is not a ticket or live-agent transfer. The composer remains usable.
- Requests have a 45-second browser timeout. No automatic retries (to avoid duplicate processing).
- JS syntax checks passed; live browser and API integration still require verification. Before production, review public webhook rate limiting, session isolation, logging/retention and safe handling of user-submitted personal information.

## Premium UI refresh
- Existing visible wording, backend URL, conversation logic and logo are unchanged from the previous V3 package.
- Updated styles, SVG controls and launcher proportions; mobile panel reserves space for the close launcher so it does not cover the composer.
- Reduced-motion styling and keyboard focus indicators are included.
- Standalone browser preview verified the home screen, menu, chat composer and demo message flow. Embedded/live API testing remains pending because local browser navigation was blocked by the test environment.

## V3.1 interaction update
- Preserves the uploaded default API endpoint and existing local history keys. Verify that the configured host serves the active V3.1 webhook before deployment.
- Adds suggested questions, manual retry without a duplicate local user bubble, screenshot viewer, accessible history buttons and direct support email links.
- Reopens the last active conversation after refresh. Clearing history requires confirmation and affects local storage only.
- Manual retry can repeat a server request if the first response was lost; there is no automatic retry or server-side idempotency guarantee.
