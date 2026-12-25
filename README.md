# OverZone

PUBG Mobile esports tools: draw on Erangel, Miramar and Rondo, and on top of tournament videos. A one-person project for the community. Live at https://overzone.vercel.app: every push to `main` goes online.

- `npm run dev`: work on the site at http://localhost:3000
- `npm run build`, then `npm start`: the real, fast version
- `npm run lint`, `npx tsc --noEmit` and `node scripts/check-board.mjs`: checks
- `node scripts/make-tiles.mjs`: makes the map tiles again (needs internet)

Code notes: [docs/NOTES.md](docs/NOTES.md). The site finds its own address on Vercel; set `NEXT_PUBLIC_SITE_URL` only for an own domain.

## Security scan (OWASP ZAP)

Run after each deploy, against the live site (needs Docker). It only reads the site, nothing is changed.

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://overzone.vercel.app
```

Warnings about `script-src 'unsafe-inline'` are known: Next.js needs it until a nonce-based CSP is added.
