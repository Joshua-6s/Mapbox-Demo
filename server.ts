import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine } from '@angular/ssr';
import express from 'express';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import bootstrap from './src/main.server';

// The Express app is exported so that it can be used by serverless Functions.
export function app(): express.Express {
  const server = express();
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');
  const indexHtml = join(serverDistFolder, 'index.server.html');

  const commonEngine = new CommonEngine();

  server.set('view engine', 'html');
  server.set('views', browserDistFolder);

  // Fouling zones API
  const zonesPath = join(browserDistFolder, '../../fouling-zones.json');
  server.use(express.json());
  server.get('/api/fouling-zones', (req, res) => {
    try {
      if (!fs.existsSync(zonesPath)) {
        return res.json({ type: 'FeatureCollection', features: [] });
      }
      const raw = fs.readFileSync(zonesPath, 'utf-8');
      return res.json(JSON.parse(raw));
    } catch (e) {
      return res.status(500).json({ error: 'Failed to load fouling zones' });
    }
  });
  server.post('/api/fouling-zones', (req, res) => {
    try {
      const body = req.body;
      if (!body || body.type !== 'Feature') {
        return res.status(400).json({ error: 'Feature expected' });
      }
      let collection: any = { type: 'FeatureCollection', features: [] };
      if (fs.existsSync(zonesPath)) {
        collection = JSON.parse(fs.readFileSync(zonesPath, 'utf-8'));
      }
      if (!body.id) body.id = 'zone_' + Date.now();
      body.properties = {
        ...(body.properties || {}),
        createdAt: new Date().toISOString()
      };
      collection.features.push(body);
      fs.writeFileSync(zonesPath, JSON.stringify(collection, null, 2));
      return res.status(201).json(body);
    } catch (e) {
      return res.status(500).json({ error: 'Failed to save fouling zone' });
    }
  });
  // Serve static files from /browser
  server.get('*.*', express.static(browserDistFolder, {
    maxAge: '1y'
  }));

  // All regular routes use the Angular engine
  server.get('*', (req, res, next) => {
    const { protocol, originalUrl, baseUrl, headers } = req;

    commonEngine
      .render({
        bootstrap,
        documentFilePath: indexHtml,
        url: `${protocol}://${headers.host}${originalUrl}`,
        publicPath: browserDistFolder,
        providers: [{ provide: APP_BASE_HREF, useValue: baseUrl }],
      })
      .then((html) => res.send(html))
      .catch((err) => next(err));
  });

  return server;
}

function run(): void {
  const port = process.env['PORT'] || 4000;

  // Start up the Node server
  const server = app();
  server.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

run();
