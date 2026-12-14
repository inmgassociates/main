# MG Associates website

## Run the Gemini-powered chat assistant

1. Install Node.js 20.6 or newer.
2. Copy `.env.example` to `.env`.
3. Open `.env` and replace `YOUR_GOOGLE_AI_STUDIO_API_KEY_HERE` with your Google AI Studio API key. Keep `.env` private; it is excluded from Git.
4. Run `npm start` and open <http://localhost:3000>.

The website and `/api/chat` endpoint must be served by this Node server. Do not open an HTML file directly or publish the API key in browser code. Set `GEMINI_MODEL` in `.env` if you want to use another model available to your API key.

## Connect the contact forms

The homepage and contact-page forms both submit to `/api/contact`. Set `CONTACT_FORM_ENDPOINT` in `.env` to an HTTPS endpoint that accepts a JSON POST with `name`, `email`, `phone`, `service`, `message`, and `privacyConsent` fields. Set `CONTACT_FORM_BEARER_TOKEN` if the endpoint requires a bearer token. Contact submissions return a clear configuration error until an endpoint is set.
