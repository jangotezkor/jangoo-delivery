import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Branch, Order } from '../../types';

/** Builds an element with static inline styles; text always goes through textContent (never parsed as HTML). */
function el(tag: string, style: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (style) node.setAttribute('style', style);
  if (text !== undefined) node.textContent = text;
  return node;
}

interface DispecherMapProps {
  branches: Branch[];
  activeOrders: Order[];
  selectedOrderId?: string;
  onSelectOrder?: (orderId: string) => void;
}

/** Stable pseudo-position (a hash of the id) for orders without coordinates, so a marker never jumps between polls. */
function fallbackPosition(id: string): [number, number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return [40.5847 + ((h % 5) - 2) * 0.012, 71.0425 + ((Math.floor(h / 5) % 7) - 3) * 0.015];
}

interface OrderMarker {
  marker: L.Marker;
  iconKey: string;
}

export const DispecherMap: React.FC<DispecherMapProps> = ({
  branches,
  activeOrders,
  selectedOrderId,
  onSelectOrder
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  // Markers live between renders: re-drawing everything would close the open popup
  const branchMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const orderMarkersRef = useRef<Map<string, OrderMarker>>(new Map());
  const selectRef = useRef(onSelectOrder);
  selectRef.current = onSelectOrder;

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Initialize Leaflet map centered on Buvayda tumani
    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [40.5847, 71.0425],
        zoom: 12,
        zoomControl: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      mapInstanceRef.current = map;
      markersLayerRef.current = L.layerGroup().addTo(map);
    }

    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    // 1. Branch markers: created once, updated in place
    const seenBranches = new Set<string>();
    branches.forEach(branch => {
      seenBranches.add(branch.id);
      const lat = branch.lat || 40.5847;
      const lng = branch.lng || 71.0425;
      const branchPopup = el('div', 'font-family: sans-serif; padding: 4px;');
      branchPopup.appendChild(el('h4', 'margin: 0; font-weight: 800; font-size: 13px; color: #111;', String(branch.nameUz ?? '')));
      branchPopup.appendChild(el('p', 'margin: 4px 0 0 0; font-size: 11px; color: #666;', String(branch.addressUz ?? '')));
      branchPopup.appendChild(el('span', 'display: inline-block; margin-top: 4px; font-size: 10px; font-weight: 700; color: #7AC943;', 'Ochiq ✓'));

      const existing = branchMarkersRef.current.get(branch.id);
      if (existing) {
        existing.setLatLng([lat, lng]);
        existing.setPopupContent(branchPopup);
        return;
      }
      const branchBadge = el(
        'div',
        'background-color: #7AC943; color: white; width: 36px; height: 36px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; box-shadow: 0 4px 12px rgba(122,201,67,0.4); border: 2px solid white;',
        '🏪',
      );
      const branchIcon = L.divIcon({
        className: 'custom-branch-marker',
        html: branchBadge,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      const marker = L.marker([lat, lng], { icon: branchIcon }).addTo(markersLayer);
      marker.bindPopup(branchPopup);
      branchMarkersRef.current.set(branch.id, marker);
    });
    for (const [id, m] of branchMarkersRef.current) {
      if (!seenBranches.has(id)) {
        markersLayer.removeLayer(m);
        branchMarkersRef.current.delete(id);
      }
    }

    // 2. Order markers: only changed ones are touched; the open popup stays open
    const seenOrders = new Set<string>();
    activeOrders.forEach(order => {
      seenOrders.add(order.id);
      const [baseLat, baseLng] =
        order.lat != null && order.lng != null ? [order.lat, order.lng] : fallbackPosition(order.id);
      const isSelected = order.id === selectedOrderId;
      const isDelayed = order.isDelayed || false;

      const markerBg = isDelayed
        ? '#ef4444' // Red for delayed
        : order.status === 'delivering'
        ? '#3b82f6' // Blue for courier in transit
        : '#f59e0b'; // Amber for cooking / ready

      // Customer name, address and ids are user-controlled: textContent only
      const popup = el('div', 'font-family: sans-serif; padding: 4px; min-width: 160px;');
      const head = el('div', 'display: flex; justify-content: space-between; align-items: center;');
      head.appendChild(el('strong', 'color: #111; font-size: 12px;', `#${order.id}`));
      head.appendChild(el('span', `font-size: 10px; font-weight: 800; color: ${markerBg}; text-transform: uppercase;`, String(order.status)));
      popup.appendChild(head);
      const who = el('p', 'margin: 4px 0 2px 0; font-size: 11px; color: #333;');
      who.appendChild(el('strong', '', 'Mijoz:'));
      who.appendChild(document.createTextNode(` ${order.customerName || 'Mijoz'}`));
      popup.appendChild(who);
      popup.appendChild(el('p', 'margin: 0; font-size: 11px; color: #666;', String(order.address ?? '')));
      popup.appendChild(el('p', 'margin: 4px 0 0 0; font-size: 11px; font-weight: 700; color: #059669;', `${Number(order.total || 0).toLocaleString('ru-RU')} so'm`));

      const iconKey = `${markerBg}|${order.status === 'delivering'}|${isSelected}|${isDelayed}`;
      const makeIcon = () => {
        const orderBadge = el(
          'div',
          `background-color: ${markerBg}; color: white; width: ${isSelected ? '38px' : '32px'}; height: ${isSelected ? '38px' : '32px'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 900; box-shadow: 0 4px 12px rgba(0,0,0,0.3); border: ${isSelected ? '3px solid #7AC943' : '2px solid white'}; ${isDelayed ? 'animation: pulse 1.5s infinite;' : ''}`,
          order.status === 'delivering' ? '🛵' : '📍',
        );
        return L.divIcon({
          className: 'custom-order-marker',
          html: orderBadge,
          iconSize: [32, 32],
          iconAnchor: [16, 16]
        });
      };

      const existing = orderMarkersRef.current.get(order.id);
      if (existing) {
        const cur = existing.marker.getLatLng();
        if (cur.lat !== baseLat || cur.lng !== baseLng) existing.marker.setLatLng([baseLat, baseLng]);
        if (existing.iconKey !== iconKey) {
          existing.marker.setIcon(makeIcon());
          existing.iconKey = iconKey;
        }
        existing.marker.setPopupContent(popup);
        return;
      }
      const marker = L.marker([baseLat, baseLng], { icon: makeIcon() }).addTo(markersLayer);
      marker.on('click', () => {
        selectRef.current?.(order.id);
      });
      marker.bindPopup(popup);
      orderMarkersRef.current.set(order.id, { marker, iconKey });
    });
    for (const [id, m] of orderMarkersRef.current) {
      if (!seenOrders.has(id)) {
        markersLayer.removeLayer(m.marker);
        orderMarkersRef.current.delete(id);
      }
    }
  }, [branches, activeOrders, selectedOrderId]);

  // Selecting an order from the list (or a click on its marker) keeps its popup open
  useEffect(() => {
    if (!selectedOrderId) return;
    const m = orderMarkersRef.current.get(selectedOrderId)?.marker;
    if (m && !m.isPopupOpen()) m.openPopup();
  }, [selectedOrderId]);

  // Leaflet keeps the map alive until the page goes away: free it on unmount
  useEffect(() => {
    const branchMarkers = branchMarkersRef.current;
    const orderMarkers = orderMarkersRef.current;
    return () => {
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      branchMarkers.clear();
      orderMarkers.clear();
    };
  }, []);

  return (
    <div className="relative w-full h-[460px] lg:h-[580px] rounded-3xl overflow-hidden border border-gray-200 dark:border-slate-800 shadow-md">
      <div ref={mapContainerRef} className="w-full h-full z-10" />

      {/* Map Legend Overlay */}
      <div className="absolute top-3 left-3 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm text-[11px] font-bold space-y-1">
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#7AC943]" />
          <span className="text-gray-800 dark:text-slate-200">Restoran Filiali</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          <span className="text-gray-800 dark:text-slate-200">Yo'ldagi Kuryer</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-red-600 dark:text-red-400">Kechikkan (Xavf 🚨)</span>
        </div>
      </div>

      {/* Map Control Buttons */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col space-y-1.5">
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.zoomIn()}
          className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 text-gray-800 dark:text-white shadow-md flex items-center justify-center font-black text-sm active:scale-95 border border-gray-200 dark:border-slate-700"
          title="Kattalashtirish"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.zoomOut()}
          className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 text-gray-800 dark:text-white shadow-md flex items-center justify-center font-black text-sm active:scale-95 border border-gray-200 dark:border-slate-700"
          title="Kichiklashtirish"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.setView([40.5847, 71.0425], 12)}
          className="w-8 h-8 rounded-xl bg-emerald-600 text-white shadow-md flex items-center justify-center text-xs active:scale-95"
          title="Buvayda markaziga qaytish"
        >
          🎯
        </button>
      </div>
    </div>
  );
};
