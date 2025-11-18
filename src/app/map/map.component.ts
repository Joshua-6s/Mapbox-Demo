import {
  Component,
  Inject,
  PLATFORM_ID,
  AfterViewInit,
  ViewEncapsulation,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Map, Marker } from 'mapbox-gl';
import { FoulingZoneService, FoulingZoneFeature } from '../fouling-zone.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-map',
  standalone: true,
  templateUrl: './map.component.html',
  styleUrls: ['./map.component.css'],
  encapsulation: ViewEncapsulation.None,
})
export class MapComponent implements AfterViewInit {
  map!: Map;
  shipMarkers: Record<string, Marker> = {};
  selectedShipId: string | 'ALL' = 'ALL';
  riskFilter: string = 'ALL';
  ships: Array<{
    id: string;
    name: string;
    imo: string;
    vessel: string;
    voyage: string;
    date: string;
    coating: string;
    status: string;
    seaTemp: string;
    idleDays: string;
    destination: string;
    eta: string;
    marker: [number, number];
    segments: Array<{
      id: string;
      risk: string;
      speed: string;
      eta: string;
      coordinates: [number, number][];
    }>;
  }> = [
    {
      id: 'shipA',
      name: 'Demo 1',
      imo: '9876543',
      vessel: 'Demo 1',
      voyage: 'VOY-11',
      date: '26-02-2024',
      coating: 'Nippon Paint',
      status: 'Moving',
      seaTemp: '26.3°C',
      idleDays: '6',
      destination: 'Tokyo',
      eta: '2024-04-08',
      marker: [83.0, 15.0],
      segments: [
        { id: 'S1', risk: 'VeryLow', speed: '12 knots', eta: '3 hours', coordinates: [[80.2707, 13.0827],[83.0,15.0]] },
        { id: 'S2', risk: 'Medium', speed: '10 knots', eta: '5 hours', coordinates: [[83.0,15.0],[90.2,17.5]] },
        { id: 'S3', risk: 'High', speed: '10 knots', eta: '5 hours', coordinates: [[90.2,17.5],[93.2,13]] }
      ]
    },
    {
      id: 'shipB',
      name: 'Demo 2',
      imo: '1234567',
      vessel: 'Demo 2',
      voyage: 'VOY-22',
      date: '27-02-2024',
      coating: 'Marine Coat',
      status: 'Idle',
      seaTemp: '25.1°C',
      idleDays: '2',
      destination: 'Osaka',
      eta: '2024-05-01',
      marker: [91.0, 16.0],
      segments: [
        { id: 'B1', risk: 'Low', speed: '11 knots', eta: '4 hours', coordinates: [[86.0,13.5],[88.0,14.0]] },
        { id: 'B2', risk: 'Medium', speed: '9 knots', eta: '6 hours', coordinates: [[88.0,14.0],[91.0,16.0]] }
      ]
    }
  ];

  buildRouteFeatureCollection(shipId: string): GeoJSON.FeatureCollection<GeoJSON.LineString, any> {
    const ship = this.ships.find(s => s.id === shipId);
    return {
      type: 'FeatureCollection',
      features: ship ? ship.segments.map(seg => ({
        type: 'Feature',
        properties: {
          id: seg.id,
          vessel: ship.vessel,
          voyage: ship.voyage,
          date: ship.date,
          imo: ship.imo,
          risk: seg.risk,
          coating: ship.coating,
          status: ship.status,
          seaTemp: ship.seaTemp,
          idleDays: ship.idleDays,
          destination: ship.destination,
          voyageEnd: ship.eta,
          speed: seg.speed,
          eta: seg.eta,
          segmentName: seg.id
        },
        geometry: { type: 'LineString', coordinates: seg.coordinates }
      })) : []
    };
  }

  showAllMarkers() {
    // remove route layer/source if exists
    if (this.map.getLayer('routes-layer')) this.map.removeLayer('routes-layer');
    if (this.map.getSource('routes')) this.map.removeSource('routes');
    const card = document.getElementById('route-card');
    if (card) card.style.display = 'none';
    // ensure markers exist
    this.ships.forEach(ship => {
      if (!this.shipMarkers[ship.id]) {
        const el = document.createElement('div');
        el.className = 'ship-marker';
        Object.assign(el.style, {
          width: '30px', height: '30px', backgroundImage: "url('/assets/cargo-ship.png')", backgroundSize: 'contain', backgroundRepeat: 'no-repeat'
        });
        this.shipMarkers[ship.id] = new Marker({ element: el }).setLngLat(ship.marker).addTo(this.map);
      } else {
        this.shipMarkers[ship.id].setLngLat(ship.marker); // reposition if needed
        (this.shipMarkers[ship.id].getElement() as HTMLElement).style.display = 'block';
      }
    });
  }

  selectShip(shipId: string) {
    this.selectedShipId = shipId;
    // Show/hide risk filter dropdown
    const riskSelect = document.getElementById('risk-filter') as HTMLSelectElement | null;
    if (riskSelect) {
      if (shipId === 'ALL') {
        riskSelect.style.display = 'none';
        this.riskFilter = 'ALL';
      } else {
        riskSelect.style.display = 'inline-block';
        riskSelect.value = this.riskFilter;
      }
    }
    if (shipId === 'ALL') {
      this.showAllMarkers();
      return;
    }
    // hide other markers
    Object.keys(this.shipMarkers).forEach(id => {
      const el = this.shipMarkers[id].getElement() as HTMLElement;
      el.style.display = id === shipId ? 'block' : 'none';
    });
    // build routes
    const fc = this.buildRouteFeatureCollection(shipId);
    if (this.map.getLayer('routes-layer')) this.map.removeLayer('routes-layer');
    if (this.map.getSource('routes')) this.map.removeSource('routes');
    this.map.addSource('routes', { type: 'geojson', data: fc });
    this.map.addLayer({
      id: 'routes-layer',
      type: 'line',
      source: 'routes',
      paint: {
        'line-color': [
          'match', ['get', 'risk'],
          'VeryLow', '#2f7a38',
          'Low', '#4caf50',
          'Medium', '#ff9800',
          'High', '#e53935',
          'Critical', '#b71c1c',
          '#007bff'
        ],
        'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 5, 3]
      }
    });
    this.applyRiskFilter();
  }

  applyRiskFilter() {
    if (!this.map.getLayer('routes-layer')) return;
    if (this.riskFilter === 'ALL') {
      this.map.setFilter('routes-layer', null as any);
      return;
    }
    this.map.setFilter('routes-layer', ['==', ['get', 'risk'], this.riskFilter]);
  }

  constructor(@Inject(PLATFORM_ID) private platformId: Object, private zoneService: FoulingZoneService) {}

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.map = new Map({
      accessToken: environment.MAPBOX_TOKEN,
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [80.2707, 13.0827],
      zoom: 3,
    });
    // Projection toggle setup
    const projectionBtn = document.getElementById('projection-toggle') as HTMLButtonElement | null;
    let isGlobe = false; // start in mercator
    const applyProjection = () => {
      if (!projectionBtn) return;
      if (isGlobe) {
        this.map.setProjection('globe');
        if (this.map.getSource('mapbox-dem')) {
          this.map.setTerrain({ source: 'mapbox-dem', exaggeration: 1.2 });
        }
        this.map.setFog({
          color: 'rgba(200, 230, 255, 0.5)',
          'high-color': '#add8e6',
          'horizon-blend': 0.2,
        } as any);
        projectionBtn.textContent = 'Mercator';
      } else {
        this.map.setProjection('mercator');
        this.map.setTerrain(undefined as any);
        this.map.setFog(undefined as any);
        projectionBtn.textContent = 'Globe';
      }
    };
    if (projectionBtn) {
      projectionBtn.disabled = true;
      projectionBtn.textContent = 'Globe';
      this.map.once('load', () => {
        projectionBtn.disabled = false;
        this.map.setProjection('mercator');
      });
      projectionBtn.addEventListener('click', () => {
        if (!this.map.isStyleLoaded()) return;
        isGlobe = !isGlobe;
        applyProjection();
      });
    }

    // Main load handler
    this.map.on('load', () => {
      this.showAllMarkers();
      // Load fouling zones from API then render
  this.zoneService.loadZones();
  this.zoneService.zones$.subscribe(z => this.addOrUpdateFoulingZones(z));
    
      this.map.addSource('riskZone', {
  type: 'geojson',
  data: {
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "coordinates": [
          [
            82.78605942007277,
            12.764747360090425
          ],
          [
            82.56301313072623,
            12.925481908572635
          ],
          [
            82.57271079548104,
            13.27495681593355
          ],
          [
            82.82485007908963,
            13.41649346139998
          ],
          [
            82.94122205613917,
            13.642778383712738
          ],
          [
            83.0963846922055,
            13.736999999998744
          ],
          [
            83.49398894712687,
            13.736999999998744
          ],
          [
            83.94977919057249,
            13.661625724463804
          ],
          [
            83.99826751434409,
            13.19943680461985
          ],
          [
            83.9303838544497,
            12.88767123576163
          ],
          [
            83.70350063294427,
            12.618208904669473
          ],
          [
            83.45136132071855,
            12.229916487359745
          ],
          [
            83.12912820509769,
            12.18336201293478
          ],
          [
            82.78971000261811,
            12.798786561887496
          ],
          [
            83.13882593376775,
            12.798786561887496
          ],
          [
            82.97396563294774,
            12.846065709674605
          ]
        ],
        "type": "LineString"
      }
    }
  ]
}
});
this.map.addLayer({
  id: 'riskZone-fill',
  type: 'fill',
  source: 'riskZone',
  paint: {
    'fill-color': '#E1AE60',
    'fill-opacity': 0.8
  }
});

this.map.addSource('riskZone2', {
  type: 'geojson',
  data:{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "coordinates": [
          [
            [
              86.56043026118857,
              20.044837881244987
            ],
            [
              87.72415003168942,
              19.442421502771765
            ],
            [
              85.9494797139086,
              19.743913247857733
            ],
            [
              86.79317421528873,
              19.3783962044336
            ],
            [
              93.33909792435333,
              19.085389600596386
            ],
            [
              92.62147073254437,
              20.24513458985085
            ],
            [
              91.62261126286472,
              21.522641396068835
            ],
            [
              90.84679808253156,
              21.820043837193438
            ],
            [
              89.43093902842327,
              21.648887025750042
            ],
            [
              87.61747571939355,
              21.450451706648778
            ],
            [
              86.56043026118857,
              20.044837881244987
            ]
          ]
        ],
        "type": "Polygon"
      }
    }
  ]
}
});
this.map.addLayer({
  id: 'riskZone-fill1',
  type: 'fill',
  source: 'riskZone2',
  paint: {
    'fill-color': '#ff0000',
    'fill-opacity': 0.4
  }
});

this.map.addSource('riskZone3', {
  type: 'geojson',
  data:{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [
              81.89672179637432,
              15.250991315228648
            ],
            [
              81.85428061018065,
              15.24897578654603
            ],
            [
              81.81225055481683,
              15.242948726449015
            ],
            [
              81.77103870686962,
              15.232968520134563
            ],
            [
              81.73104407735829,
              15.219131836127206
            ],
            [
              81.6926536856644,
              15.20157267321343
            ],
            [
              81.65623875990177,
              15.180461040327728
            ],
            [
              81.62215110321877,
              15.15600128333328
            ],
            [
              81.59071966333255,
              15.128430076294807
            ],
            [
              81.56224733994705,
              15.098014098260174
            ],
            [
              81.53700806166701,
              15.065047419710854
            ],
            [
              81.5152441606479,
              15.029848625674681
            ],
            [
              81.49716406958919,
              14.9927577049907
            ],
            [
              81.48294036184869,
              14.954132737354254
            ],
            [
              81.47270815150108,
              14.914346411537514
            ],
            [
              81.46656386614453,
              14.873782409568353
            ],
            [
              81.46456440123663,
              14.832831692657859
            ],
            [
              81.46672666076644,
              14.791888725297154
            ],
            [
              81.47302748518968,
              14.751347674205409
            ],
            [
              81.48340396380708,
              14.711598618715145
            ],
            [
              81.49775412518379,
              14.673023808742263
            ],
            [
              81.51593799581241,
              14.635994005723619
            ],
            [
              81.5377790140349,
              14.600864940832526
            ],
            [
              81.56306578326895,
              14.567973923421881
            ],
            [
              81.59155414584143,
              14.537636631015173
            ],
            [
              81.62296955621989,
              14.510144110288243
            ],
            [
              81.65700973015451,
              14.485760016379235
            ],
            [
              81.69334754419658,
              14.464718115552149
            ],
            [
              81.73163415824588,
              14.447220073740468
            ],
            [
              81.77150233219568,
              14.433433550833431
            ],
            [
              81.81256990639027,
              14.423490617758988
            ],
            [
              81.85444341448179,
              14.417486510486162
            ],
            [
              81.89672179637432,
              14.415478732036947
            ],
            [
              81.93900017826687,
              14.417486510486162
            ],
            [
              81.98087368635838,
              14.423490617758988
            ],
            [
              82.02194126055295,
              14.433433550833431
            ],
            [
              82.06180943450276,
              14.447220073740468
            ],
            [
              82.10009604855205,
              14.464718115552149
            ],
            [
              82.13643386259413,
              14.485760016379235
            ],
            [
              82.17047403652877,
              14.510144110288243
            ],
            [
              82.20188944690723,
              14.537636631015173
            ],
            [
              82.23037780947969,
              14.567973923421881
            ],
            [
              82.25566457871375,
              14.600864940832526
            ],
            [
              82.27750559693625,
              14.635994005723619
            ],
            [
              82.29568946756484,
              14.673023808742263
            ],
            [
              82.31003962894157,
              14.711598618715145
            ],
            [
              82.32041610755897,
              14.751347674205409
            ],
            [
              82.3267169319822,
              14.791888725297154
            ],
            [
              82.32887919151202,
              14.832831692657859
            ],
            [
              82.32687972660412,
              14.873782409568353
            ],
            [
              82.32073544124756,
              14.914346411537514
            ],
            [
              82.31050323089994,
              14.954132737354254
            ],
            [
              82.29627952315946,
              14.9927577049907
            ],
            [
              82.27819943210075,
              15.029848625674681
            ],
            [
              82.25643553108164,
              15.065047419710854
            ],
            [
              82.23119625280158,
              15.098014098260174
            ],
            [
              82.20272392941611,
              15.128430076294807
            ],
            [
              82.17129248952986,
              15.15600128333328
            ],
            [
              82.13720483284688,
              15.180461040327728
            ],
            [
              82.10078990708425,
              15.20157267321343
            ],
            [
              82.06239951539037,
              15.219131836127206
            ],
            [
              82.02240488587901,
              15.232968520134563
            ],
            [
              81.98119303793182,
              15.242948726449015
            ],
            [
              81.939162982568,
              15.24897578654603
            ],
            [
              81.89672179637432,
              15.250991315228648
            ]
          ]
        ]
      }
    }
  ]
}
});
this.map.addLayer({
  id: 'riskZone-fill2',
  type: 'fill',
  source: 'riskZone3',
  paint: {
    'fill-color': '#ff0000',
    'fill-opacity': 0.4
  }
});
this.map.addSource('riskZone4', {
  type: 'geojson',
  data:{
      "type": "Feature",
      "properties": {},
      "geometry": {
        "coordinates": [
          [
            93.22665126482411,
            12.609199300654964
          ],
          [
            93.16474932147003,
            13.551827169295606
          ],
          [
            93.36223982052087,
            14.408893726318254
          ],
          [
            94.01701594233998,
            15.055225263107275
          ],
          [
            95.19920427362075,
            15.340962781874197
          ],
          [
            95.8688508559602,
            15.819531109606729
          ],
          [
            96.57106334559774,
            16.34186378912392
          ],
          [
            96.87495982860548,
            16.74285479038754
          ],
          [
            96.88681096002784,
            17.08389782890687
          ],
          [
            97.20868478827595,
            16.633233056967498
          ],
          [
            97.50013339793605,
            15.949414522504682
          ],
          [
            97.72596281915531,
            15.288594292953618
          ],
          [
            97.75375506644082,
            14.716415829931833
          ],
          [
            97.93903446140155,
            14.099082339545674
          ],
          [
            98.01506520647371,
            13.52587037685349
          ],
          [
            98.05268221461836,
            13.186050971905175
          ],
          [
            97.90805811107441,
            12.596460745208432
          ],
          [
            97.72399844323797,
            12.177309505592532
          ],
          [
            97.87415252899086,
            11.704985744548736
          ],
          [
            97.71288002407465,
            10.963281145443474
          ],
          [
            96.61163175352368,
            10.847547006831022
          ],
          [
            95.69815230807183,
            11.103631309001173
          ],
          [
            94.18849725188653,
            11.10681023869114
          ],
          [
            93.54597497581938,
            11.556306540524375
          ],
          [
            93.26969003306783,
            12.650945085996966
          ]
        ],
        "type": "LineString"
      }
    }
});
this.map.addLayer({
  id: 'riskZone-fill4',
  type: 'fill',
  source: 'riskZone4',
  paint: {
    'fill-color': '#48926A',
    'fill-opacity': 0.8
  }
});
      // Terrain source for globe mode (optional)
      if (!this.map.getSource('mapbox-dem')) {
        this.map.addSource('mapbox-dem', {
          type: 'raster-dem',
          url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
          tileSize: 512,
          maxzoom: 14,
        });
      }

      // Single-color "heatmap" effect using circle layer (three buckets)
      if (!this.map.getSource('heatPoints')) {
        this.map.addSource('heatPoints', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [85.27, 13.08] }, properties: { bucket: 'high', intensity: 0.9 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [81.0, 15.0] }, properties: { bucket: 'medium', intensity: 0.6 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [98.0, 14.0] }, properties: { bucket: 'high', intensity: 1.0 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [82.27, 13.08] }, properties: { bucket: 'low', intensity: 0.8 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [83.0, 15.0] }, properties: { bucket: 'medium', intensity: 0.5 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.0, 14.0] }, properties: { bucket: 'high', intensity: 0.95 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.1, 14.0] }, properties: { bucket: 'high', intensity: 0.92 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.3, 14.0] }, properties: { bucket: 'high', intensity: 0.97 } }
            ]
          }
        });
        this.map.addLayer({
          id: 'heat-disks',
          type: 'circle',
          source: 'heatPoints',
          paint: {
            // Single solid color per bucket (no radial gradient) with soft outer edge via blur
            'circle-color': [
              'match', ['get', 'bucket'],
              'low', '#2f7a38',        // green
              'medium', '#ff9800',     // orange
              'high', '#e53935',       // red
              '#888'
            ],
            // Radius scales with zoom & intensity but stays uniform color
            'circle-radius': [
              'interpolate', ['linear'], ['zoom'],
              0, ['*', 12, ['get', 'intensity']],
              5, ['*', 28, ['get', 'intensity']],
              8, ['*', 42, ['get', 'intensity']]
            ],
            'circle-opacity': 0.75,
            'circle-blur': 0.6
          }
        });
      }
    });
    const shipSelect = document.getElementById('ship-select') as HTMLSelectElement | null;
    shipSelect?.addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      this.selectShip(value);
    });
    const riskSelect = document.getElementById('risk-filter') as HTMLSelectElement | null;
    riskSelect?.addEventListener('change', (e) => {
      this.riskFilter = (e.target as HTMLSelectElement).value;
      this.applyRiskFilter();
    });
    const card = document.getElementById('route-card') as HTMLDivElement;
    const setText = (id: string, value: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    let hoveredId: string | null = null;

    this.map.on('mouseenter', 'routes-layer', () => {
      this.map.getCanvas().style.cursor = 'pointer';
    });

    this.map.on('mousemove', 'routes-layer', (e) => {
      const feature = e.features?.[0];
      if (!feature) return;

      const id = feature.properties?.['id'];
      if (id && id !== hoveredId) {
        if (hoveredId) {
          this.map.setFeatureState(
            { source: 'routes', id: hoveredId },
            { hover: false }
          );
        }
        hoveredId = id;
        this.map.setFeatureState({ source: 'routes', id }, { hover: true });
      }

      const p: any = feature.properties;
      card.style.display = 'block';
      setText('card-vessel', p.vessel);
      setText('card-imo', `IMO: ${p.imo}`);
      setText('card-voyage', p.voyage);
      setText('card-date', p.date);
      const riskEl = document.getElementById('card-risk');
      if (riskEl) {
        riskEl.textContent = p.risk;
        riskEl.className = 'pill pill--' + p.risk;
      }
      setText('card-coating', p.coating);
      setText('card-status', p.status);
      setText('card-sea-temp', p.seaTemp);
      setText('card-idle', p.idleDays);
      setText('card-destination', p.destination);
      setText('card-eta', p.voyageEnd);
      const mapEl = document.getElementById('map');
      if (mapEl) {
        const rect = mapEl.getBoundingClientRect();
        const cardWidth = 340;
        const cardHeight = 260; // approximate height
        let left = e.point.x + 20; // offset
        let top = e.point.y + 20;
        // prevent overflow right
        if (left + cardWidth > rect.width) left = e.point.x - cardWidth - 20;
        // prevent overflow bottom
        if (top + cardHeight > rect.height) top = e.point.y - cardHeight - 20;
        card.style.left = left + 'px';
        card.style.top = top + 'px';
      }
    });

    this.map.on('mouseleave', 'routes-layer', () => {
      if (hoveredId) {
        this.map.setFeatureState(
          { source: 'routes', id: hoveredId },
          { hover: false }
        );
        hoveredId = null;
      }
      card.style.display = 'none';
      this.map.getCanvas().style.cursor = '';
    });
  // (Removed duplicate legacy heatmap code)

  }

  private addOrUpdateFoulingZones(features: FoulingZoneFeature[]) {
    const sourceId = 'foulingZones';
    const fc: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: features as any };
    if (this.map.getSource(sourceId)) {
      (this.map.getSource(sourceId) as any).setData(fc);
    } else {
      this.map.addSource(sourceId, { type: 'geojson', data: fc });
      this.map.addLayer({
        id: 'foulingZones-fill',
        type: 'fill',
        source: sourceId,
        paint: {
          'fill-color': [
            'match', ['get', 'extent'],
            'VeryLow', '#2f7a38',
            'Low', '#4caf50',
            'Medium', '#ff9800',
            'High', '#e53935',
            'Critical', '#b71c1c',
            '#888'
          ],
          'fill-opacity': 0.35
        }
      });
      this.map.addLayer({
        id: 'foulingZones-outline',
        type: 'line',
        source: sourceId,
        paint: {
          'line-color': [
            'match', ['get', 'extent'],
            'VeryLow', '#1f4d23',
            'Low', '#357a38',
            'Medium', '#cc7a00',
            'High', '#a32727',
            'Critical', '#7a1212',
            '#444'
          ],
          'line-width': 2
        }
      });
    }
  }
}
