import {
  Component,
  Inject,
  PLATFORM_ID,
  AfterViewInit,
  ViewEncapsulation,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Map, Marker } from 'mapbox-gl';
import MapboxDraw from '@mapbox/mapbox-gl-draw';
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
  draw!: MapboxDraw;
  currentExtent: 'VeryLow' | 'Low' | 'Medium' | 'High' | 'Critical' = 'Medium';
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
  }

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {}

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.map = new Map({
      accessToken: environment.MAPBOX_TOKEN,
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [80.2707, 13.0827],
      zoom: 3,
    });

    // Initialize draw for user-defined fouling risk polygons
    this.draw = new MapboxDraw({
      displayControlsDefault: false,
      controls: { polygon: true, trash: true },
      defaultMode: 'draw_polygon'
    });
    this.map.addControl(this.draw, 'top-left');

    this.map.on('load', () => {
      // show markers only at start
      this.showAllMarkers();
      const el = document.createElement('div');
      el.className = 'ship-marker';
      // inline critical styles to avoid any missing CSS
      
      this.map.addSource('riskZone', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [86.8, 12.5], // P1
                [89.0, 12.7], // P2
                [88.1, 14.3], // P3
                [85.9, 14.1], // P4
                [86.8, 12.5], // CLOSE
              ],
            ],
          },
        },
      });
      // routes-layer added above

      this.map.addLayer({
        id: 'riskZone-layer',
        type: 'fill',
        source: 'riskZone',
        paint: {
          'fill-color': '#ff0000',
          'fill-opacity': 0.3,
        },
      });
      // add optional raster-dem for terrain when in globe mode (requires Mapbox account enabling)
      if (!this.map.getSource('mapbox-dem')) {
        this.map.addSource('mapbox-dem', {
          type: 'raster-dem',
          url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
          tileSize: 512,
          maxzoom: 14,
        });
      }
    });
    const projectionBtn = document.getElementById('projection-toggle') as HTMLButtonElement | null;
    let isGlobe = false; // false => mercator, true => globe
    const applyProjection = () => {
      if (!projectionBtn) return; // safety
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
        projectionBtn.textContent = 'Mercator'; // next click returns to Mercator
      } else {
        this.map.setProjection('mercator');
        this.map.setTerrain(undefined as any);
        this.map.setFog(undefined as any);
        projectionBtn.textContent = 'Globe'; // next click goes to Globe
      }
    };
    if (projectionBtn) {
      // Prevent early clicks before style load (first click no-op issue)
      projectionBtn.disabled = true;
      // Ensure initial label reflects action (start in Mercator -> show 'Globe')
      projectionBtn.textContent = 'Globe';
      this.map.once('load', () => {
        projectionBtn.disabled = false;
        // enforce starting projection explicitly
        this.map.setProjection('mercator');
      });
      projectionBtn.addEventListener('click', () => {
        // Guard: if style not yet loaded, ignore (should be rare after disabling until load)
        if (!this.map.isStyleLoaded()) return;
        isGlobe = !isGlobe;
        applyProjection();
      });
    }
    const shipSelect = document.getElementById('ship-select') as HTMLSelectElement | null;
    shipSelect?.addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      this.selectShip(value);
    });
    const riskSelect = document.getElementById('risk-select') as HTMLSelectElement | null;
    riskSelect?.addEventListener('change', (e) => {
      this.currentExtent = (e.target as HTMLSelectElement).value as any;
      // update extent property of selected draw feature (if any) or future ones
      const all = this.draw.getAll();
      all.features.forEach((f: any) => {
        if (f.properties && f.properties.extent) {
          this.draw.setFeatureProperty(f.id, 'extent', f.properties.extent); // keep existing
        }
      });
      this.applyRiskStyle();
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
    // Add heatmap after style load if not already added
    this.map.on('load', () => {
      if (!this.map.getSource('heatPoints')) {
        this.map.addSource('heatPoints', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [85.27, 13.08] }, properties: { intensity: 0.8 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [81.0, 15.0] }, properties: { intensity: 0.5 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [98.0, 14.0] }, properties: { intensity: 1.0 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [80.27, 13.08] }, properties: { intensity: 0.3 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [83.0, 15.0] }, properties: { intensity: 0.6 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.0, 14.0] }, properties: { intensity: 1.0 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.1, 14.0] }, properties: { intensity: 1.0 } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [90.3, 14.0] }, properties: { intensity: 1.0 } }

            ]
          }
        });
        this.map.addLayer({
          id: 'heatmap-layer',
          type: 'heatmap',
          source: 'heatPoints',
          paint: {
            'heatmap-weight': ['get', 'intensity'],
            'heatmap-intensity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.5,
              5, 1.0,
              8, 2.0
            ],
            'heatmap-radius': [
              'interpolate', ['linear'], ['zoom'],
              0, 10,
              5, 30,
              8, 50
            ],
            'heatmap-opacity': [
              'interpolate', ['linear'], ['zoom'],
              0, 0.9,
              6, 0.8,
              10, 0.6
            ],
            'heatmap-color': [
              'interpolate', ['linear'], ['heatmap-density'],
              0.0, 'rgba(0,255,0,0)',
              0.2, 'rgba(0,255,0,0.6)',
              0.4, 'rgba(255,255,0,0.7)',
              0.6, 'rgba(255,165,0,0.8)',
              0.8, 'rgba(255,69,0,0.9)',
              1.0, 'rgba(255,0,0,1)'
            ]
          }
        });
      }
    });

  // Draw events for fouling risk polygons
  this.map.on('draw.create', e => this.handleDrawCreate(e));
  this.map.on('draw.update', e => this.handleDrawUpdate(e));
  this.map.on('draw.delete', e => this.handleDrawDelete(e));

  }

  private applyRiskStyle() {
    const sourceId = 'draw-risk-polys';
    const data = this.draw.getAll();
    // propagate extent property to features
    data.features = data.features.map((f: any) => ({
      ...f,
      properties: { ...(f.properties||{}), extent: f.properties?.extent || this.currentExtent }
    }));
    if (this.map.getSource(sourceId)) {
      (this.map.getSource(sourceId) as any).setData(data);
    } else {
      this.map.addSource(sourceId, { type: 'geojson', data });
      this.map.addLayer({
        id: sourceId + '-fill',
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
            '#007bff'
          ],
          'fill-opacity': 0.25
        }
      });
      this.map.addLayer({
        id: sourceId + '-outline',
        type: 'line',
        source: sourceId,
        paint: {
          'line-color': [
            'match', ['get', 'extent'],
            'VeryLow', '#2f7a38',
            'Low', '#4caf50',
            'Medium', '#ff9800',
            'High', '#e53935',
            'Critical', '#b71c1c',
            '#007bff'
          ],
          'line-width': 2
        }
      });
    }
  }

  private handleDrawCreate(e: any) {
    // newly created features get currentExtent
    e.features.forEach((f: any) => {
      this.draw.setFeatureProperty(f.id, 'extent', this.currentExtent);
    });
    this.applyRiskStyle();
  }
  private handleDrawUpdate(_e: any) {
    this.applyRiskStyle();
  }
  private handleDrawDelete(_e: any) {
    this.applyRiskStyle();
  }
}
