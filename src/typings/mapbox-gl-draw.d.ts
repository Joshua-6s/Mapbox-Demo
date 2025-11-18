declare module '@mapbox/mapbox-gl-draw' {
  import type { Map, IControl } from 'mapbox-gl';
  export default class MapboxDraw implements IControl {
    constructor(options?: any);
    onAdd(map: Map): HTMLElement;
    onRemove(map: Map): void;
    add(features: any): any;
    delete(id: string | string[]): any;
    getAll(): any;
    set(features: any): any;
  }
}
