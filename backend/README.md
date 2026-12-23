# Garderobe backend

This service owns the business rules for the local marketplace. Next.js calls it with the
signed-in user's access token, which the service forwards to Supabase so that row level
security still applies. The service never uses a service-role key.

## Layout

| Folder | Holds |
|---|---|
| `src/garderobe/domain/` | Pure rules with no input or output |
| `src/garderobe/services/` | One class for each group of use cases |
| `src/garderobe/repositories/` | Protocols, together with their Supabase implementations |
| `src/garderobe/providers/` | Outside services, which is Stripe Identity alone so far |
| `src/garderobe/api/` | FastAPI routes, authentication, rate limits and error mapping |

## Settings

The service stops at start-up with a clear message when a required setting is missing.

| Variable | Required | Meaning |
|---|---|---|
| `SUPABASE_URL` | yes | The project address, or `NEXT_PUBLIC_SUPABASE_URL` when this is unset |
| `SUPABASE_ANON_KEY` | yes | The anon or publishable key, or `NEXT_PUBLIC_SUPABASE_ANON_KEY` when this is unset; a service-role key is refused |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Shared rate limits; without them each process counts on its own |
| `SUPABASE_TIMEOUT_SECONDS` | no | The limit for one Supabase call, which defaults to 5 |
| `STRIPE_IDENTITY_KEY`, `STRIPE_IDENTITY_WEBHOOK_SECRET`, `IDENTITY_RETURN_URL` | no, but all together | The optional ID check, which reports `available: false` without them |
| `IDENTITY_ALLOW_LIVE` | no | Must be `true` before the service starts with a live Stripe key |
| `ENABLE_DOCS` | no | Serves `/docs` when set to `true` |

### Optional ID check

A person shows their ID and selfie to Stripe, never to this service. The key is a restricted one
that starts with `rk_test_`, and it decides the mode. It needs these permissions:

- write access to Verification Sessions
- read access to Identity Verification Results
- read access to Recent Detailed Verification Results, without which no check can pass

Stripe sends `identity.verification_session.verified` and
`identity.verification_session.requires_input` to `/api/webhooks/stripe/identity` in Next.js.
`IDENTITY_RETURN_URL` must end in `/account?id_check=returned`, such as
`https://garderobe.example/account?id_check=returned`. The account page uses that ending to know
that the person has come back. The service stops at start-up when it is different.

`CONSENT_VERSION` in `src/garderobe/domain/identity.py` names the only consent wording that the
service accepts. A test compares it with `components/garderobe/identity/consent.ts`, so the two
change together. `STRIPE_LOG` must stay unset, because it prints personal details.

## Run

```bash
cd backend
uv sync --all-groups
export SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<local anon key>
uv run uvicorn garderobe.main:create_app --factory --reload --port 8001
```

Next.js reads the address from `BACKEND_URL`, which is `http://localhost:8001` in development.

## Test

```bash
cd backend
uv run ruff check .
uv run ruff format --check .
uv run mypy
uv run pytest
uv run --all-groups python -m pytest -c ../pipeline/pytest.ini ../pipeline/tests
```

The tests make no network calls. The last command covers the vision service with a mocked
model, so it does not need torch.

## Integration tests

These tests run the API against a local Supabase, with real accounts, migrations and photos.
Ordinary `pytest` leaves them out. They refuse any address that is not local.

```bash
supabase start
eval "$(supabase status -o env)"
cd backend
export API_URL ANON_KEY SERVICE_ROLE_KEY
uv run pytest -m integration
uv run python -m tests.integration.measure
```

The last command adds 2,000 listings and prints the response time of the busiest reads, with
the Supabase calls behind each one. `supabase db reset` removes what it added. Supabase Auth
allows 30 sign-ins every five minutes, and one run of the suite uses 10.

## Deploy

The service deploys with the website as one Vercel project, which the root `vercel.json` describes.
Vercel Services is in beta.

- **The service is private.** No public rewrite points at it, so only the website can reach it.
- **The address is automatic.** The binding sets `BACKEND_URL` on the website for each deployment,
  so nobody sets that variable in the Vercel dashboard. It is missing during builds and in
  `proxy.ts`, which means that neither can call the service.
- **Both services share the project's variables.** Supabase and Upstash need nothing new. The
  project's service-role key is also present, although this service never reads it.
- **Both services run in Singapore.** The database is there too, and `regions` in `vercel.json`
  keeps them together. Every page makes several database calls, so distance adds up.
- **`backend/main.py` is the entry file.** Vercel needs a ready-made `app`, whereas uvicorn uses
  the factory.

`vercel dev --local` runs both services with the same binding. It does not pass the root
`.env.local` to this service, so export the two Supabase settings first.

## Container

The image is a fallback for hosting the service somewhere else.


```bash
docker build -t garderobe-backend backend
docker run -p 8001:8001 -e SUPABASE_URL -e SUPABASE_ANON_KEY garderobe-backend
```
