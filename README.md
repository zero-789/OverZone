# OverZone

PUBG Mobile esports tools, in 7 languages. A one-person project for the community. Live at https://overzone.vercel.app: every push to `main` goes online.

- **Maps**: draw on Erangel, Miramar and Rondo, with your own teams and players
- **Map Feed**: draw on top of tournament videos
- **Stats**: read match result screenshots, then compare players and see charts
- **Motivation**: quotes and music
- **Saved**: your maps and strategies, with a ZIP backup

Log in with Google or a one-time code by email.

## Run and check

- `npm run dev`: work on the site at http://localhost:3000
- `npm run build`, then `npm start`: the real, fast version
- `npm run lint`, `npx tsc --noEmit` and the four `node scripts/check-*.mjs` files (board, stats, motivation, languages): checks
- `node scripts/make-tiles.mjs`: makes the map tiles again (needs internet)

Code notes: [docs/NOTES.md](docs/NOTES.md). The site finds its own address on Vercel; set `NEXT_PUBLIC_SITE_URL` only for an own domain.

## Security scan (OWASP ZAP)

Run after each deploy, against the live site (needs Docker). It only reads the site, nothing is changed.

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://overzone.vercel.app
```

Warnings about `script-src 'unsafe-inline'` are known: Next.js needs it until a nonce-based CSP is added.
