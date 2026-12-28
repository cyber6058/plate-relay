# Plate Relay

Two lifters. One bar. Fewer plate changes.

[Try the six-turn demo](https://plate-relay.cyber6058.workers.dev/) · [Watch the walkthrough](https://plate-relay.cyber6058.workers.dev/demo.html) · [Privacy](https://plate-relay.cyber6058.workers.dev/privacy)

The public demo works without an account. During Hevy review, use the provided test link in the browser where you want to import a routine. It enables the import button for two hours. You still sign in directly with Hevy and grant read-only access.

Plate Relay is an independent companion for Hevy. It takes one lifter's planned weights from a routine and interleaves them with a partner’s totals. The display tells the person holding the phone exactly which plates to keep, remove and add on each sleeve.

## Try it in 20 seconds

1. Open the demo. A 20 kg bar and two 15 kg plates make 50 kg.
2. Tap **Next**. For 60 kg, leave both 15s alone and add one 5 to each end.
3. Select **Fewest per set**. A single 20 on each side means removing both 15s first. Compare at the same turn.
4. Return to **Relay plan**. The six turns in the sample take 12 plate moves instead of 22. That is a calculated action count, not a measured time saving.
5. In **Edit session**, remove the 5 kg pair or change the plate limit to one. Plan the session again and see how the result changes.

Those screenshots and figures describe the included example. The example works without an account. It never passes itself off as a Hevy import.

## Run locally

Use Node.js 22 or newer. No framework, database, package installation, build step or CDN is needed.

```sh
npm test
npm start
```

Open http://127.0.0.1:8787/. The local server binds to loopback by default. The program can also run on a Cloudflare Worker with static assets.

## Connect to Hevy

Use the [Developer Portal](https://developers.hevy.com/), [authentication guide](https://developers.hevy.com/authentication), [API reference](https://developers.hevy.com/docs) and [Developer Terms](https://developers.hevy.com/terms). Live access requires the operator’s own OAuth app. Do not use or share a personal API key. Use the test access allowed by Hevy and complete the required integration review before opening access to the public.

* Name the app **Plate Relay**. Request only `read-routine`. Scopes are selected in the portal.
* Register the exact redirect URI `https://YOUR-HOST/oauth/callback`. The policy is at `https://YOUR-HOST/privacy`. For local testing, use a loopback callback only if the portal allows it.
* Set the following server-side values. Without a full configuration, or from another origin, the app stays in demo mode.

| Setting | Value |
| --- | --- |
| APP_ORIGIN | Canonical HTTPS origin, no path. Loopback HTTP is accepted for local runs. |
| HEVY_CLIENT_ID | App client ID from Hevy |
| HEVY_CLIENT_SECRET | Confidential OAuth secret. Enter using a secret manager. |
| SUPPORT_EMAIL or SUPPORT_URL | A public project support email address or GitHub issues URL, displayed in the privacy notice |
| HEVY_REVIEW_PATH | During review, set a private 20–80 character lowercase alphanumeric slug. Share the resulting /review/… link only with designated testers. Remove this setting only after approval. |

The browser posts an explicit consent to `/oauth/start`. A random, ten-minute HTTP-only state cookie binds the callback to this browser. The server exchanges the one-time code at Hevy, reads up to five pages of ten routines from `GET /v1/routines`, and immediately discards the tokens and identity fields. No workout, body, profile or modification scope is requested. The UI receives only routine names, exercise titles and set weights. An incomplete exercise or a lift with more than 16 sets is flagged. Enter it manually if necessary. Use total loaded bar weights, including the bar. The optional pounds converter displays its rounding before import.

Importing starts a fresh session. Select the desired exercise, press **Use for lifter A**, check the weights and enter lifter B's targets. Data stays in this tab after import. **Clear import** returns to the demo. To revoke authorization, remove the app under **Apps and AI plugins** in Hevy as well.

### Worker deployment

Deploy only this directory. With an authorized Cloudflare account and Wrangler 4 available, run `wrangler deploy` here. No third-party server library is needed. The Worker reads the public directory through its ASSETS binding. The demo can be published without the values above. Configure the approved origin, public support address and client ID through the Worker dashboard or the interactive secret command. Supply the client secret through the dashboard’s encrypted value control or `wrangler secret put HEVY_CLIENT_SECRET` at an interactive prompt. Keep values out of tracked files, command-line arguments and logs. Worker observability is disabled in this configuration. Review the host's data processing arrangements, ingress logs, disclosure and retention policy before enabling real accounts.

Check `/api/status` on the exact public host. It reports readiness and the public contact address only. It does not test credentials. An actual test needs an eligible user's explicit consent and a Hevy account containing a routine. The callback removes its query from the displayed URL and rejects a mismatched or expired state. Exercise the deny option, a successful read and clearing the import. Do not publish a test user's personal data.

## What is minimized

The solver handles one lifter or two, up to 16 sets each, eight sizes with up to eight pairs each, and a user-selected maximum of one to eight plates per side. A plate goes on both sides as a pair. Each side is loaded largest first, including repeated sizes. It is the user's responsibility to check sleeve space, balance, collars and actual equipment. The drawing is schematic.

For each total, enumerate every valid ordered stack from the selected inventory. Two stacks can share exactly their matching inside prefix. For old and new stack lengths a and b with shared prefix k, the transition costs 2 × (a + b − 2k) individual plate moves. We count loading the empty bar at the start and stop at the final loaded set. We exclude collars and final unloading. The comparison independently selects the fewest plates for each set, using the heavier plate first on a tie.

Dynamic programming finds the minimum across the fixed interleaved sequence. At each turn a prefix tree stores the best preceding cost plus stack length for each inner prefix. The solver checks the prefixes of each new load and records its best predecessor. Ties favor fewer plates across sets. This is exact under the selected constraints. Infeasible weights show nearby feasible totals, never an automatic replacement.

## Validation and attribution

Run `npm test` for the independent exhaustive small-rack comparison over 4,096 sequences, constraints, callback validation, denial, endpoint errors, sanitization, pagination and Worker handling. OAuth tests use synthetic responses and no credentials. The app uses deterministic arithmetic with no external AI calls. An AI coding assistant helped implement and test it. No Hevy data is used to train models.

The local Manrope and Barlow Condensed fonts are distributed under the SIL Open Font License. Both licenses are included in public/fonts. The plate drawings, mark and interface are original to this project. Plate Relay is not operated or endorsed by Hevy.
