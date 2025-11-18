import { Component, AfterViewInit, ViewEncapsulation, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FoulingZoneService } from '../fouling-zone.service';
import { Map } from 'mapbox-gl';
import MapboxDraw from '@mapbox/mapbox-gl-draw';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.css'],
  encapsulation: ViewEncapsulation.None
})
export class AdminComponent implements AfterViewInit {
  map!: Map;
  draw!: MapboxDraw;
  pendingFeature: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> | null = null;
  extent: 'VeryLow' | 'Low' | 'Medium' | 'High' | 'Critical' = 'Medium';
  // Removed description per request
  description = '';
  zones: any[] = [];
  private syncing = false;

  constructor(private zoneService: FoulingZoneService, @Inject(PLATFORM_ID) private platformId: Object) {}

  ngAfterViewInit(): void {
  if (!isPlatformBrowser(this.platformId)) return; // SSR guard: skip all DOM / map init when server rendering
    this.map = new Map({
      accessToken: environment.MAPBOX_TOKEN,
      container: 'admin-map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [80.2707, 13.0827],
      zoom: 3
    });
    this.draw = new MapboxDraw({
      displayControlsDefault: false,
      controls: { polygon: true, trash: true },
      defaultMode: 'draw_polygon'
    });
    this.map.addControl(this.draw, 'top-left');

    this.map.on('load', () => {
      this.zoneService.loadZones();
      this.zoneService.zones$.subscribe(z => {
        this.zones = z;
        this.renderZonesOnMap();
        this.syncDrawWithZones();
      });
    });

    this.map.on('draw.create', (e: any) => this.handleDraw(e));
    this.map.on('draw.update', (e: any) => this.handleDraw(e));
    this.map.on('draw.delete', async (e: any) => {
      if (this.syncing) return; // ignore our own sync deletions
      const removed = e.features || [];
      for (const f of removed) {
        const id = f.id;
        if (id && this.zones.find(z => z.id === id)) {
          await this.zoneService.deleteZone(id as string);
          await this.zoneService.loadZones();
        }
      }
    });
  }

  handleDraw(e: any) {
    const feature = e.features?.[0];
    if (!feature) return;
    if (feature.geometry.type !== 'Polygon' && feature.geometry.type !== 'MultiPolygon') return;
    this.pendingFeature = feature;
  this.extent = 'Medium';
  }

  discard() {
    if (this.pendingFeature) {
      this.draw.delete(this.pendingFeature.id as string);
    }
    this.pendingFeature = null;
  }

  async saveZone() {
    if (!this.pendingFeature) return;
    const toSave = {
      type: 'Feature',
      geometry: this.pendingFeature.geometry,
      properties: { extent: this.extent, description: this.description }
    } as any;
    await this.zoneService.createZone(toSave);
    this.pendingFeature = null;
    this.refresh();
  }

  async refresh() {
    await this.zoneService.loadZones();
    const existing = this.zoneService['zones$'];
  }

  async deleteZone(zone: any) {
    const id = (zone as any).id;
    if (!id) return;
    await this.zoneService.deleteZone(id);
    // Optionally remove feature from map draw if exists
    try {
      if (this.draw && this.draw.getAll) {
        const all = this.draw.getAll();
        all.features.forEach((f: any) => { if (f.id === id) this.draw.delete(id); });
      }
    } catch {}
    await this.zoneService.loadZones();
  }

  private renderZonesOnMap() {
    if (!this.map) return;
    const sourceId = 'admin-fouling-zones';
    const layerFill = 'admin-fouling-zones-fill';
    const layerOutline = 'admin-fouling-zones-outline';
    const fc: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: this.zones as any };
    if (this.map.getLayer(layerFill)) this.map.removeLayer(layerFill);
    if (this.map.getLayer(layerOutline)) this.map.removeLayer(layerOutline);
    if (this.map.getSource(sourceId)) this.map.removeSource(sourceId);
    this.map.addSource(sourceId, { type: 'geojson', data: fc });
    this.map.addLayer({
      id: layerFill,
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
      id: layerOutline,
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

  private syncDrawWithZones() {
    if (!this.draw) return;
    this.syncing = true;
    try {
      const existing = this.draw.getAll();
      const existingIds = new Set(existing.features.map((f: any) => f.id));
      // remove any draw features not in zones (user deleted via list previously)
      existing.features.forEach((f: any) => {
        if (!this.zones.find(z => z.id === f.id)) {
          this.draw.delete(f.id);
        }
      });
      // add any zone features missing in draw
      const toAdd = this.zones.filter(z => !existingIds.has(z.id));
      if (toAdd.length) {
        this.draw.add({ type: 'FeatureCollection', features: toAdd as any });
      }
    } catch {}
    this.syncing = false;
  }
}
