# Qeda demo

A tiny app to show a deploy on [Qeda](https://qeda.io), from GitHub to a live URL, in about a minute.

- **One file, one dependency** (`pg`): fast build, nothing to configure.
- **PostgreSQL detected automatically**: Qeda sees `pg` in `package.json` and offers a database. The visit counter and the guestbook then survive redeploys.
- **Live configuration**: change `APP_NAME`, `ACCENT_COLOR` or `APP_LANG` (`fr` / `en`) in the project variables, redeploy, and the page follows.
- **`/healthz`** for health checks, **`/api/info`** for a JSON summary (which pod served the request, uptime, database).

Run it locally:

```bash
npm install
npm start            # http://localhost:3000, in memory
DATABASE_URL=postgresql://user:pass@localhost:5432/demo npm start
```

## Demo script (5 minutes)

1. Qeda dashboard → New project → Deploy from GitHub → pick this repo.
2. Qeda detects Node.js and suggests PostgreSQL: keep it, deploy.
3. Open the URL: the page shows the pod that served it and "PostgreSQL connected".
4. Sign the guestbook, refresh: the counter goes up.
5. Variables → set `APP_NAME` to the client's name and `ACCENT_COLOR` to their colour → redeploy.
6. Logs and metrics tabs: show the requests coming in.
