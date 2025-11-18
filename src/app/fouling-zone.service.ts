import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { BehaviorSubject } from 'rxjs';

export interface FoulingZoneFeature extends GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon> {
  properties: {
    id?: string;
    extent: 'VeryLow' | 'Low' | 'Medium' | 'High' | 'Critical';
    description?: string;
    createdAt?: string;
  } & Record<string, any>;
}

@Injectable({ providedIn: 'root' })
export class FoulingZoneService {
  private _zones$ = new BehaviorSubject<FoulingZoneFeature[]>([]);
  zones$ = this._zones$.asObservable();

  async loadZones() {
  const res = await fetch(environment.API_BASE + '/api/fouling-zones');
    if (!res.ok) return;
    const data = await res.json();
    if (data && Array.isArray(data.features)) {
      this._zones$.next(data.features as FoulingZoneFeature[]);
    }
  }

  async createZone(feature: FoulingZoneFeature) {
  const res = await fetch(environment.API_BASE + '/api/fouling-zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feature)
    });
    if (res.ok) {
      const saved = await res.json();
      this._zones$.next([...this._zones$.value, saved]);
    } else {
      console.error('Failed to save zone');
    }
  }

  async deleteZone(id: string) {
    const res = await fetch(environment.API_BASE + '/api/fouling-zones/' + encodeURIComponent(id), {
      method: 'DELETE'
    });
    if (res.status === 204) {
      this._zones$.next(this._zones$.value.filter(z => (z as any).id !== id));
    } else if (res.status === 404) {
      console.warn('Zone not found for deletion:', id);
    } else {
      console.error('Failed to delete zone');
    }
  }
}
