# Appointment Booking

This project serves the React/Vite appointment form and a same-origin Node.js
API. Appointment notifications are sent from the API to the configured clinic
receptionist through AiSensy; browser code never receives the AiSensy key or
receptionist number.

## Configure AiSensy

1. Copy `.env.example` to `.env`.
2. Set these server-side values in `.env`:
   - `AISENSY_API_KEY`: the API key from the AiSensy account.
   - `AISENSY_CAMPAIGN_NAME`: the exact name of the approved AiSensy campaign.
   - `RECEPTIONIST_WHATSAPP_NUMBER`: receptionist destination in international
     format, digits only (for example, country code followed by the number).
3. Keep `.env` private. It is ignored by Git. Do not prefix these values with
   `VITE_`.

The approved campaign template should use this copy, replacing the bracketed
values with exactly four body parameters:

```text
NEW APPOINTMENT REQUEST

A patient has requested an appointment.

Patient Name: {{1}}

Mobile Number: {{2}}

Preferred Clinic / Centre: {{3}}

Requested Appointment Date: {{4}}

Status: Patient Requested Appointment - Pending Clinic Confirmation.

Please contact the patient to confirm the appointment.
```

The four body parameters must remain in this order:

1. Patient name
2. Patient mobile number, including country code
3. Preferred clinic / centre
4. Requested appointment date

Branch and appointment date are optional in the form. When either is omitted,
the API sends `Not specified` for that parameter so the approved four-parameter
template never receives an empty or misleading value. The doctor selection is
also optional and remains part of the appointment submission, but is not
included in the approved WhatsApp template parameters.

AiSensy/Meta must approve the template before it can be used. The campaign name
and parameter order must match that approved template. An API acceptance means
AiSensy accepted the notification request; it does not mean the message was
delivered or that the appointment was confirmed.

## Public landing-page details

The landing page uses the supplied clinic phone, address, email, website and
working hours. The phone, email, address and website links open their respective
phone, email, Google Maps and website destinations. Privacy and terms links are
configurable through `VITE_PRIVACY_POLICY_URL` and `VITE_TERMS_URL`. These
`VITE_` values are public and are included in browser assets; until configured,
the page displays placeholders rather than inventing policy URLs.

`PORT` defaults to `3001`. `CLINIC_TIME_ZONE` defaults to `Asia/Kolkata` and
controls server-side validation of the requested appointment date.

## Run locally

Use Node.js 22.12 or newer:

```powershell
npm install
npm run dev
```

Open the Vite URL printed in the terminal. The development command starts both
the frontend and API. For production, build and start the same-origin server:

```powershell
npm run build
npm start
```

The production server serves `dist` and `/api/appointments` from the same
origin. Configure the environment variables in the hosting provider's private
server environment; do not deploy `.env`.

## Verify without sending WhatsApp messages

```powershell
npm test
npm run typecheck
npm run build
```

The API tests stub the AiSensy request and do not send real messages.

## Google Analytics 4

The site uses the official Google tag (`gtag.js`) with the public Vite setting
`VITE_GA_MEASUREMENT_ID`. The placeholder in `.env.example` is not a real
Measurement ID. No GA request is made until a visitor opts in through the
analytics preference banner. Visitors who decline are not tracked.

Tracked events:

- GA4 `page_view` (sent once after consent; automatic page views are disabled).
- `cta_click` with fixed `button_name` and `button_location` values.
- `whatsapp_click` with the link location only. No WhatsApp links currently
  exist on the page; supported WhatsApp URLs will be tracked if added.
- `phone_call_click` with a fixed location only; the telephone number is never
  sent.
- GA4 recommended `generate_lead`, only after the appointment API returns
  success. The idempotency key prevents duplicate conversion events for one
  successful form attempt.

GA4 calculates users, new users, and sessions from its standard collection.
These metrics exclude people who decline optional analytics, block the tag, or
use a browser that prevents it from loading.

The tag disables Google Signals and advertising personalization. It sends a
generic page title and the site origin only; query strings, referrers, form
values, phone numbers, appointment information, and API responses are not
included in GA events. Google Analytics may still process standard request
metadata such as IP addresses; no IP address is added as an event parameter.
Before production, disable **Enhanced Measurement** for the GA4 web stream.
The site sends its own sanitized page view and click events; automatic outbound
click measurement could otherwise include full destination URLs, including
telephone numbers or WhatsApp query strings. Standard GA4 user and session
metrics remain available. Review applicable privacy requirements and the
clinic’s privacy notice before enabling GA4 for production visitors.

### Create the GA4 property and obtain its Measurement ID

1. Sign in at [Google Analytics](https://analytics.google.com/) with the ASCAS
   Google account.
2. Open **Admin** and create or select the ASCAS Analytics account and property.
3. In the property, open **Data streams**, choose **Add stream → Web**, enter
   the public website URL and a stream name, and create the stream.
4. Open the web stream’s **Enhanced Measurement** settings and turn the feature
   off to prevent automatic click/page events from collecting destination URLs
   or duplicating the site’s sanitized page view.
5. Copy the stream’s **Measurement ID**, which starts with `G-`. Do not use an
   API secret or a tag ID that starts with `GTM-`.

### Configure Vercel

1. Open the ASCAS website project in the Vercel dashboard.
2. Go to **Settings → Environment Variables**.
3. Add `VITE_GA_MEASUREMENT_ID` with the GA4 Measurement ID. Select the
   environments where it should be active (at minimum **Production**; optionally
   **Preview** and **Development**).
4. Save the setting and redeploy the frontend. Vite embeds this public ID at
   build time; adding it to Render does not configure the frontend.
5. To test locally, put the actual ID in an ignored `.env.local` file and run
   `npm run dev`. Do not commit the real ID if clinic policy treats it as
   sensitive configuration.
6. After a visitor opts in, verify `page_view`, `cta_click`,
   `phone_call_click`, and `generate_lead` in GA4 **DebugView** or **Realtime**.
   A `whatsapp_click` event requires a WhatsApp link to be present.

If the Measurement ID is blank or still the example placeholder, the site
continues to work and does not load `gtag.js` or show the analytics consent
prompt. Appointment submission and AiSensy notifications do not depend on GA4.
