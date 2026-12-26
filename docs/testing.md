# Testing

## Backend

```powershell
cd backend
.venv\Scripts\python -m pytest -n auto --cov
.venv\Scripts\python -m pylint config routing tests
```

Outgoing HTTP is intercepted by `respx`, so a test that forgets to mock a provider
fails instead of calling it. The most important modules to read are:

- `test_risk.py`: every band edge and load rule
- `test_recommendation.py`: each ranking rule in isolation
- `test_checkpoints.py`: weather is read at arrival, not at departure

## Frontend

```powershell
cd frontend
npm run test:coverage
npm run lint
npm run build
```

Tests sit beside the code they cover. MapLibre is replaced by a small fake in
`src/test/fakeMapLibre.ts`, because the test environment has no graphics.

## Site audit

Start the API, then in `frontend`:

```powershell
npm run build
npm run preview
```

In another terminal:

```powershell
npm run audit:site
```

The audit uses Lighthouse with a simulated slow phone. It fails below 95 for
accessibility, best practices and SEO, and below 60 for performance. The
performance floor is lower because the map library is large. To audit the hosted
site, pass its address:

```powershell
npm run audit:site -- https://your-site.vercel.app
```

## Continuous integration

- `ci.yml` runs on every pull request and on pushes to `main`. It lints and tests
  both halves, and builds the frontend.
- `site-audit.yml` runs when a pull request changes the frontend, or by hand with
  any address. The report is attached to the run.
