# Laundry Station

A React and Vite project for the Laundry Station website and counter dashboard. See [PROJECT_PLAN.md](PROJECT_PLAN.md) for project requirements.

## Run locally

Open this folder in VS Code and run these commands in its terminal with Node.js 24.

```sh
npm ci
npm run dev
```

Open the URL shown in the terminal. The home page lists services and both shop locations. Add `/dashboard` to the URL to test the counter dashboard's shop selector. Select a shop and refresh to check that the browser remembers it.

To check the production build, run:

```sh
npm run build
npm run preview
```

The dashboard is available through the development server only. Its browser storage holds only the selected shop ID. Orders and customer records require authenticated shared storage in a later stage.
