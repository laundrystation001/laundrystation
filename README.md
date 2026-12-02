# Laundry Station

A React and Vite project for the Laundry Station website and counter dashboard. See [PROJECT_PLAN.md](PROJECT_PLAN.md) for project requirements.

## Run locally

Open this folder in VS Code and run these commands in its terminal with Node.js 24.

```sh
npm ci
npm run dev
```

Open the URL shown in the terminal. The home page lists services and both shop locations. Add `/dashboard` to the URL to try the walk-in order form.

1. Select a receiving shop.
2. Enter `Demo Customer` and `0000000001`.
3. Enter a sample service, quantity or weight, and unit price. Use **Add line** for another item.
4. Choose a due date. Try entering an advance and a sample payment method.
5. Select **Preview draft receipt** and check the shop, line totals, and balance.

To check the production build, run:

```sh
npm run build
npm run preview
```

The dashboard is available through the development server only. Its browser storage holds only the selected shop ID. The form previews a draft in memory and clears it on refresh. Orders and customer records require authenticated shared storage in a later stage.
