# Fouling Zone Admin Setup

## Backend
Run the separate Node backend that stores fouling zones:

```
node backend/server.js
```

Default port: 5000. Adjust `environment.API_BASE` if you change the port.

## Frontend
Start Angular dev server:

```
npm start
```

Navigate to `/admin` for drawing zones. Draw a polygon then fill out extent & description and click Save.

## Data
Stored in `backend/data/zones.json` as GeoJSON FeatureCollection. Each saved feature gets an `id` and `createdAt` timestamp.

## Colors
Extent values map to colors:
- VeryLow / Low: green hues
- Medium: orange
- High / Critical: red hues

## Troubleshooting
- 404 or NG04002 for `/api/fouling-zones`: ensure backend is running on `API_BASE`.
- `document is not defined`: Mapbox code ran during SSR; verify platform guard in components.
- CORS issues: backend enables `cors()`; verify matching origin.

## Future Improvements
- PUT / DELETE endpoints for editing & removing zones
- Auth guard for `/admin`
- Legend component on user map
- Bulk import/export of zones
