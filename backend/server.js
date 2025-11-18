import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

const dataPath = path.join(process.cwd(), 'backend', 'data', 'zones.json');

function loadCollection() {
  if (!fs.existsSync(dataPath)) return { type: 'FeatureCollection', features: [] };
  return JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
}

app.get('/api/fouling-zones', (req, res) => {
  try {
    return res.json(loadCollection());
  } catch (e) {
    return res.status(500).json({ error: 'Failed to load zones' });
  }
});

app.post('/api/fouling-zones', (req, res) => {
  try {
    const body = req.body;
    if (!body || body.type !== 'Feature') {
      return res.status(400).json({ error: 'Feature expected' });
    }
    const collection = loadCollection();
    if (!body.id) body.id = 'zone_' + Date.now();
    body.properties = { ...(body.properties||{}), createdAt: new Date().toISOString() };
    collection.features.push(body);
    fs.writeFileSync(dataPath, JSON.stringify(collection, null, 2));
    return res.status(201).json(body);
  } catch (e) {
    return res.status(500).json({ error: 'Failed to save zone' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log('Backend listening on port ' + PORT));
