# Deployment

Deploy the backend first, because the frontend needs its address.

## 1. Backend on Render

1. Push the repository to GitHub.
2. In Render, choose **New**, then **Blueprint**, and select the repository.
   Render reads `render.yaml`.
3. Leave `CORS_ALLOWED_ORIGINS` and `OPEN_METEO_API_KEY` empty for now.
   `DJANGO_SECRET_KEY` is generated.
4. When the deploy finishes, open `https://<your-service>.onrender.com/api/health`.
   It should show `{"status":"ok"}`.

## 2. Frontend on Vercel

1. Choose **Add New**, then **Project**, and import the repository.
2. Set **Root Directory** to `frontend`. The rest comes from `vercel.json`.
3. Add the environment variable `VITE_API_URL` with the Render address, without a
   slash at the end.
4. Deploy, and note the address Vercel gives you.

## 3. Connect them

In Render, set `CORS_ALLOWED_ORIGINS` to the Vercel address, for example
`https://clearhaul.vercel.app`, and save. Render restarts the service.

Plan a trip on the hosted site to confirm that everything works.

## Settings

| Variable | Where | Purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Render | Required in production |
| `CORS_ALLOWED_ORIGINS` | Render | Sites allowed to call the API, separated by commas |
| `CORS_ALLOWED_ORIGIN_REGEXES` | Render | Optional pattern for Vercel previews |
| `OPEN_METEO_API_KEY` | Render | Optional, raises the forecast limit |
| `LOG_LEVEL`, `LOG_DIR` | Render | Optional logging settings |
| `VITE_API_URL` | Vercel | Address of the API |
| `VITE_SITE_URL` | Vercel | Only for a custom domain. Used in SEO tags and the sitemap |

`VITE_` variables are read at build time, so redeploy after changing them.

## Good to know

- Render's free plan sleeps when idle, and the first request can then take about a
  minute. `.github/workflows/keep-awake.yml` calls `/api/health` every five minutes
  to prevent this. Change the address there if the service moves.
- GitHub can delay scheduled runs, so still open the site a few minutes before a demo.
- A workspace gets 750 free hours a month, shared by all its free services. Staying
  awake uses up to 744. If the hours run out, Render suspends every free service
  until the next month. To stop the checks, disable the workflow on GitHub.
- Free Open-Meteo limits apply per address, and Render's free services share
  addresses. If the forecast is often busy, add a key.
- The API runs as one process because its cache is in memory. To scale out, move
  the cache to Redis first.

## Troubleshooting

| Problem | Cause |
| --- | --- |
| "Could not reach the server" on the hosted site | `CORS_ALLOWED_ORIGINS` does not match the site address exactly, or the API is still waking |
| Requests go to the Vercel address and fail | `VITE_API_URL` was missing when the site was built |
| The API does not start | `DJANGO_SECRET_KEY` is not set |
