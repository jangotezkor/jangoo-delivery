import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Branch } from '../../types';

interface LiveTrackingMapProps {
  branch?: Branch;
  customerAddress: string;
  courierName?: string;
  orderStatus: string;
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  branch,
  customerAddress,
  courierName,
  orderStatus
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const branchLat = branch?.lat || 40.5847;
    const branchLng = branch?.lng || 71.0425;
    // Offset customer address slightly for realistic Buvayda village distance (~3-4 km)
    const customerLat = branchLat - 0.018;
    const customerLng = branchLng + 0.022;

    // Courier intermediate position based on progress
    const courierProgress = orderStatus === 'delivering' ? 0.65 : orderStatus === 'ready' ? 0.15 : 0.05;
    const courierLat = branchLat + (customerLat - branchLat) * courierProgress;
    const courierLng = branchLng + (customerLng - branchLng) * courierProgress;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [courierLat, courierLng],
        zoom: 13,
        zoomControl: false,
        attributionControl: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18
      }).addTo(map);

      mapInstanceRef.current = map;
      layerGroupRef.current = L.layerGroup().addTo(map);
    }

    const map = mapInstanceRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    // 1. Polyline Route connecting Restaurant -> Courier -> Customer
    const routePoints: L.LatLngExpression[] = [
      [branchLat, branchLng],
      [courierLat, courierLng],
      [customerLat, customerLng]
    ];

    const polyline = L.polyline(routePoints, {
      color: '#10b981',
      weight: 4,
      opacity: 0.85,
      dashArray: '6, 8'
    }).addTo(layer);

    // 2. Branch Pin (Restaurant)
    const branchIcon = L.divIcon({
      className: 'branch-pin',
      html: `
        <div style="background-color: #7AC943; color: white; width: 32px; height: 32px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 16px; box-shadow: 0 4px 10px rgba(0,0,0,0.3); border: 2px solid white;">
          🏪
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
    L.marker([branchLat, branchLng], { icon: branchIcon })
      .bindPopup(`<b>${branch?.nameUz || 'JanGO Buvayda'}</b><br/>Oshxona`)
      .addTo(layer);

    // 3. Customer Destination Pin
    const customerIcon = L.divIcon({
      className: 'customer-pin',
      html: `
        <div style="background-color: #ef4444; color: white; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; box-shadow: 0 4px 10px rgba(239,68,68,0.4); border: 2px solid white;">
          🏠
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
    L.marker([customerLat, customerLng], { icon: customerIcon })
      .bindPopup(`<b>Yetkazish manzili:</b><br/>${customerAddress}`)
      .addTo(layer);

    // 4. Moving Courier Pin
    if (orderStatus === 'delivering' || orderStatus === 'ready') {
      const courierIcon = L.divIcon({
        className: 'courier-pin',
        html: `
          <div style="background: linear-gradient(135deg, #2563eb, #4f46e5); color: white; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 18px; box-shadow: 0 4px 14px rgba(37,99,235,0.5); border: 3px solid white; animation: pulse 1.5s infinite;">
            🛵
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      L.marker([courierLat, courierLng], { icon: courierIcon })
        .bindPopup(`<b>${courierName || 'Kuryer'}</b><br/>Tezlik: ~32 km/soat`)
        .addTo(layer);
    }

    // Auto-fit bounds so all 3 points are visible
    try {
      map.fitBounds(polyline.getBounds(), { padding: [25, 25] });
    } catch {}

  }, [branch, customerAddress, courierName, orderStatus]);

  return (
    <div className="relative w-full h-44 sm:h-52 rounded-2xl overflow-hidden border border-brand-200/80 dark:border-app-border shadow-inner">
      <div ref={mapContainerRef} className="w-full h-full z-0" />
      
      {/* Overlay status pill */}
      <div className="absolute bottom-2.5 left-2.5 z-10 px-3 py-1 bg-white/90 dark:bg-app-surface/90 backdrop-blur-md rounded-xl border border-gray-200 dark:border-app-border shadow-md flex items-center space-x-1.5 text-xs font-bold text-gray-800 dark:text-app-text">
        <span className="w-2 h-2 rounded-full bg-brand-500" />
        <span>Jonli Buvayda GPS Radari</span>
      </div>
    </div>
  );
};
