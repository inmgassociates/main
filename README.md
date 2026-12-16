# MG Associates website

## Chat assistant

The chat uses built-in conditional replies for services, consultations, human support, and general questions. It does not use Gemini or require an API key.

Run `npm start` and open <http://localhost:3000> to use the website.

## Connect the contact forms

Both forms submit to the server-side `/api/contact` route, which inserts records into Supabase's `contact_submissions` table. Create the table by running [supabase-schema.sql](./supabase-schema.sql) in the Supabase SQL Editor.

Set `SUPABASE_URL` to your project URL and `SUPABASE_SERVICE_ROLE_KEY` to your service-role key in the private `.env` file. Never put the service-role key in browser code or commit it. The form source is stored as `home` or `contact`; the table also stores the submitted details, privacy consent, and creation time.
