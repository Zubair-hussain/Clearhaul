# Deployment

Deploy the backend first, because the frontend needs its address. The live site is
[demo.zubairhussain.xyz](https://demo.zubairhussain.xyz).

## 1. Backend on Render

1. Push the repository to GitHub.
2. In Render, choose **New**, then **Blueprint**, and select the repository.
   Render reads `render.yaml`.
3. Leave `CORS_ALLOWED_ORIGINS` and `OPEN_METEO_API_KEY` empty.
   `DJANGO_SECRET_KEY` is generated.
4. When the deploy finishes, open `https://<your-service>.onrender.com/api/health`.
   It should show `"status":"ok"` and the commit that is running.

## 2. Frontend on Vercel

1. In `frontend/vercel.json`, set the `/api` rewrite to your Render address.
2. In Vercel, choose **Add New**, then **Project**, and import the repository.
3. Set **Root Directory** to `frontend`. The rest comes from `vercel.json`.
4. Deploy, then plan a trip on the site to confirm that everything works.

The browser only talks to the Vercel site, which passes `/api` requests on to
Render. Any domain you add to the Vercel project therefore works straight away,
with no settings to change in Render.

## 3. Your own domain

Add the domain in the Vercel project under **Settings**, then **Domains**, and
create the DNS record it shows. Redeploy once, so the SEO tags and the sitemap use
the new address.

## Settings

| Variable | Where | Purpose |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Render | Required in production |
| `CORS_ALLOWED_ORIGINS` | Render | Only for sites that call the API directly, separated by commas |
| `CORS_ALLOWED_ORIGIN_REGEXES` | Render | Optional pattern for Vercel previews |
| `OPEN_METEO_API_KEY` | Render | Optional, raises the forecast limit |
| `LOG_LEVEL`, `LOG_DIR` | Render | Optional logging settings |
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
  addresses, so others can use the limit up. The API then switches to the US
  National Weather Service, which needs no key. A paid Open-Meteo key avoids this.
- The API runs as one process because its cache is in memory. To scale out, move
  the cache to Redis first.

## Troubleshooting

| Problem | Cause |
| --- | --- |
| "Could not reach the server" or a server error on the hosted site | The API is still waking, or the rewrite in `vercel.json` has the wrong address |
| The API does not start | `DJANGO_SECRET_KEY` is not set |
