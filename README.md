# 10Alytics Help Centre — V3.2

Engineering handover | Static frontend; no build step, dependencies or backend changes.

## Embed on the existing website

Deploy these files to the existing Vercel project. Test a preview branch before merging. Add this single script before the closing `</body>` on the landing page or shared layout:

```html
<script src="https://10alyticssupport.vercel.app/widget-loader.js"
        data-api-url="https://myspace.aiagencylondon.com/webhook/support-chat-v3"
        defer></script>
```

The script infers the widget URL from its own location, creates a floating launcher and isolates the interface inside an iframe. Add it once per page. For a preview, replace the script host with the preview deployment URL.

To connect an existing landing-page Help or Support button to the widget, add the following attribute (the launcher remains available):

```html
<button type="button" data-tenalytics-support-open>Get support</button>
```

An existing JS handler can instead call `window.TenAlyticsSupportWidget.open()` after the loader has loaded. Other methods: `close()`, `toggle()`, `newConversation()` (after iframe load).

Optional configuration (before the loader):

```html
<script>
window.TenAlyticsSupportConfig = {
  widgetUrl: 'https://10alyticssupport.vercel.app/index.html',
  apiUrl: 'https://myspace.aiagencylondon.com/webhook/support-chat-v3',
  accentColor: '#DA6727',
  position: 'right'
};
</script>
<script src="https://10alyticssupport.vercel.app/widget-loader.js" defer></script>
```

## FAQ and chat

Four expandable categories contain 14 curated questions. Selecting a question submits it through the same chat API, preserving follow-up context. The catalogue collapses after sending and can be reopened throughout the conversation. The free-text composer remains available except while a request is processing. The questions are editable in `index.html`: keep each button's `data-question` and visible label aligned. Update the catalogue when verified knowledge changes. Questions are not hardcoded answers; Gemini quota still applies to knowledge-based replies. Human support is a mailto referral, not a live-agent transfer.

## Deployment checks

- Confirm the public n8n V3.1 workflow is active at `/webhook/support-chat-v3` on the configured host and Gemini has available quota. No changes to the n8n workflow are included.
- Allow the Vercel origin in webhook CORS (preview origin for preview tests); allow POST, OPTIONS and Content-Type. If the website uses CSP, permit the Vercel host in script-src and frame-src and the loader's inline style usage according to your policy. Ensure the widget's own CSP/frame-ancestors allows the landing-page origin and connect-src permits the API. Do not weaken security policies globally. No API secrets belong in frontend code.
- Open `/demo.html` on the preview. Check launcher and existing-page button; select a FAQ, ask a follow-up, verify screenshots and source links, try a human referral, refresh, then test mobile. Verify responses against real backend before release.
- Merge only after acceptance; rollback by reverting the frontend commit.

## Files

- `index.html` — Help Centre and FAQ catalogue
- `widget.css` — layout and branding
- `widget.js` — chat, session history, screenshots and retry
- `widget-loader.js` — embed script and host-page button integration
- `demo.html` — integration example
- `10alytics-logo.webp`, `10alytics-logo.png` — original assets

## Operational notes

Existing V3 local storage keys are preserved. Clearing local history does not delete server-side sessions; embedded storage can be partitioned or unavailable depending on browser. Requests time out after 45 seconds. Manual retry can repeat a server request if the original response was lost; no automatic retries. Review rate limiting, session isolation and retention before public rollout. The configured API endpoint is preserved from V3.1; confirm ownership and availability before deploying.
