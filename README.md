# Madison Dynasty

Read-only companion site for our Sleeper dynasty league. Live data comes from the public [Sleeper API](https://docs.sleeper.com) in the browser.

```sh
npm install
npm run players   # one-time: writes public/players.json (trimmed Sleeper player list)
npm run dev       # http://localhost:3000
npm test          # pick-table unit tests
npm run build     # static site in out/
```

## Deploying (GitHub Pages)

1. Push this folder to a GitHub repo on the `main` branch.
2. In the repo: **Settings → Pages → Source: GitHub Actions**.
3. `.github/workflows/deploy.yml` builds and publishes on every push and once a day (to refresh player data). It sets the base path to the repo name automatically.

## "Login"

The first screen asks for a team name (or Sleeper username) or `guest`. It's not real auth: the choice is stored in the browser's localStorage and only tailors the view (your team card on standings, "My Team" tab, highlights on trades and the pick board). Use the "switch" pill in the header to change it.
