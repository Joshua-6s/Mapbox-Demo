const  express=require('express');
const fs =require('node:fs');
const path=require('node:path');
const cors=require('cors');

const app = express();
// Expanded CORS: allow Angular dev origin, common methods, credentials off (adjust if needed)
app.use(cors({
		origin: ['http://localhost:4200'],
		methods: ['GET','POST','PUT','DELETE','OPTIONS'],
		allowedHeaders: ['Content-Type','Authorization'],
}));
// Manual preflight handling middleware (Express 5 path-to-regexp dislikes wildcard in app.options)
app.use((req,res,next)=>{
	if(req.method==='OPTIONS') {
		res.header('Access-Control-Allow-Origin','http://localhost:4200');
		res.header('Access-Control-Allow-Methods','GET,POST,PUT,DELETE,OPTIONS');
		res.header('Access-Control-Allow-Headers','Content-Type,Authorization');
		return res.sendStatus(204);
	}
	next();
});
app.use(express.json());

// Resolve data path relative to this file location to avoid duplicated 'server' segments
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
	fs.mkdirSync(dataDir, { recursive: true });
}
const dataPath = path.join(dataDir, 'zones.json');

function loadCollection() {
	if (!fs.existsSync(dataPath)) return { type: 'FeatureCollection', features: [] };
	return JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
}

function saveCollection(collection) {
	fs.writeFileSync(dataPath, JSON.stringify(collection, null, 2));
}

// List zones
app.get('/api/fouling-zones', (req, res) => {
	try {
		return res.json(loadCollection());
	} catch (e) {
		return res.status(500).json({ error: 'Failed to load zones' });
	}
});

// Create zone
app.post('/api/fouling-zones', (req, res) => {
	try {
		const body = req.body;
		if (!body || body.type !== 'Feature') {
			return res.status(400).json({ error: 'Feature expected', received: body });
		}
		if (!body.geometry || !body.geometry.type || !['Polygon','MultiPolygon'].includes(body.geometry.type)) {
			return res.status(400).json({ error: 'Polygon or MultiPolygon geometry required' });
		}
		const collection = loadCollection();
		if (!body.id) body.id = 'zone_' + Date.now();
		body.properties = { ...(body.properties||{}), createdAt: new Date().toISOString() };
		collection.features.push(body);
		saveCollection(collection);
		return res.status(201).json(body);
	} catch (e) {
		console.error('Zone save failed:', e);
		return res.status(500).json({ error: 'Failed to save zone', message: e.message });
	}
});

// Update zone
app.put('/api/fouling-zones/:id', (req, res) => {
	try {
		const { id } = req.params;
		const body = req.body;
		const collection = loadCollection();
		const idx = collection.features.findIndex(f => f.id === id);
		if (idx === -1) return res.status(404).json({ error: 'Zone not found' });
		collection.features[idx].properties = { ...(collection.features[idx].properties||{}), ...(body.properties||{}), updatedAt: new Date().toISOString() };
		if (body.geometry) collection.features[idx].geometry = body.geometry;
		saveCollection(collection);
		return res.json(collection.features[idx]);
	} catch (e) {
		return res.status(500).json({ error: 'Failed to update zone' });
	}
});

// Delete zone
app.delete('/api/fouling-zones/:id', (req, res) => {
	try {
		const { id } = req.params;
		const collection = loadCollection();
		const before = collection.features.length;
		collection.features = collection.features.filter(f => f.id !== id);
		if (collection.features.length === before) return res.status(404).json({ error: 'Zone not found' });
		saveCollection(collection);
		return res.status(204).send();
	} catch (e) {
		return res.status(500).json({ error: 'Failed to delete zone' });
	}
});

const PORT = process.env.PORT || 5100;
app.listen(PORT, () => console.log('Fouling zone server running on ' + PORT));
