# Cloud Agent Task Board

A small dependency-free web app for demonstrating basic cloud-agent environment
setup workflows.

## Run locally

Start a static file server from the repository root:

```bash
python3 -m http.server 4173
```

Then open <http://localhost:4173> in a browser.

## Record a demo

With the local server running on port 4173, record the basic app workflow:

```bash
node scripts/record-demo.mjs
```

The script drives Chrome through the DevTools protocol and writes the demo to
`/opt/cursor/artifacts/basic-app-demo.mp4`.
