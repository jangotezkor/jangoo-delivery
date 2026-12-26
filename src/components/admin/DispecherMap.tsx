import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { Branch, Order } from '../../types';
import { isLate, useMinuteNow } from './orderLate';

/** Builds an element with static inline styles; text always goes through textContent (never parsed as HTML). */
function el(tag: string, style: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (style) node.setAttribute('style', style);
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface LiveCourier {
  courierId: string;
  name: string;
  phone?: string | null;
  lat: number;
  lng: number;
  speed?: number;
  status: string;
  updatedAt: number;
}

interface DispecherMapProps {
  branches: Branch[];
  couriers?: LiveCourier[];
  activeOrders: Order[];
  estimatedMinutes?: number;
  selectedOrderId?: string;
  onSelectOrder?: (orderId: string) => void;
}

interface OrderMarker {
  marker: L.Marker;
  iconKey: string;
  popupKey: string;
}

const STATUS_UZ: Record<string, string> = {
  received: 'Yangi',
  cooking: 'Pishmoqda',
  ready: 'Tayyor',
  delivering: "Yo'lda",
  completed: 'Yakunlangan',
  cancelled: 'Bekor qilingan',
};

export const DispecherMap: React.FC<DispecherMapProps> = ({
  branches,
  activeOrders,
  couriers = [],
  selectedOrderId,
  onSelectOrder,
  estimatedMinutes
}) => {
  const now = useMinuteNow();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  // Markers live between renders: re-drawing everything would close the open popup
  const branchMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const orderMarkersRef = useRef<Map<string, OrderMarker>>(new Map());
  const courierMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const branchPopupKeys = useRef<Map<string, string>>(new Map());
  const courierPopupKeys = useRef<Map<string, string>>(new Map());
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
      const branchOpen = branch.status === 'active' && branch.isOpen !== false;
      branchPopup.appendChild(
        el('span', `display: inline-block; margin-top: 4px; font-size: 12px; font-weight: 700; color: ${branchOpen ? '#3F7D1F' : '#B91C1C'};`, branch.status === 'blocked' ? 'Bloklangan' : branch.status === 'pending' ? 'Tasdiq kutilmoqda' : branchOpen ? 'Ochiq' : 'Yopiq'),
      );

      const branchKey = `${branch.nameUz}|${branch.addressUz}|${branch.status}|${branch.isOpen}`;
      const existing = branchMarkersRef.current.get(branch.id);
      if (existing) {
        existing.setLatLng([lat, lng]);
        if (branchPopupKeys.current.get(branch.id) !== branchKey) {
          existing.setPopupContent(branchPopup);
          branchPopupKeys.current.set(branch.id, branchKey);
        }
        return;
      }
      const branchBadge = el(
        'div',
        'background-color: #7AC943; color: white; width: 36px; height: 36px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; box-shadow: 0 4px 12px rgba(122,201,67,0.4); border: 2px solid white;',
        'F',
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
      branchPopupKeys.current.set(branch.id, branchKey);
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
      // Only real coordinates get a marker: no invented positions
      if (order.lat == null || order.lng == null) return;
      seenOrders.add(order.id);
      const baseLat = order.lat;
      const baseLng = order.lng;
      const isSelected = order.id === selectedOrderId;
      const isDelayed = isLate(order, estimatedMinutes ?? 30, now);

      const markerBg = isDelayed
        ? '#ef4444' // Red for delayed
        : order.status === 'delivering'
        ? '#3b82f6' // Blue for courier in transit
        : '#f59e0b'; // Amber for cooking / ready

      // Customer name, address and ids are user-controlled: textContent only
      const popup = el('div', 'font-family: sans-serif; padding: 4px; min-width: 160px;');
      const head = el('div', 'display: flex; justify-content: space-between; align-items: center;');
      head.appendChild(el('strong', 'color: #111; font-size: 12px;', `#${order.id}`));
      head.appendChild(el('span', `font-size: 10px; font-weight: 800; color: ${markerBg}; text-transform: uppercase;`, STATUS_UZ[order.status] || String(order.status)));
      popup.appendChild(head);
      const who = el('p', 'margin: 4px 0 2px 0; font-size: 11px; color: #333;');
      who.appendChild(el('strong', '', 'Mijoz:'));
      who.appendChild(document.createTextNode(` ${order.customerName || 'Mijoz'}`));
      popup.appendChild(who);
      popup.appendChild(el('p', 'margin: 0; font-size: 11px; color: #666;', String(order.address ?? '')));
      popup.appendChild(el('p', 'margin: 4px 0 0 0; font-size: 11px; font-weight: 700; color: #059669;', `${Number(order.total || 0).toLocaleString('ru-RU')} so'm`));

      const popupKey = `${order.status}|${markerBg}|${order.customerName ?? ''}|${order.address ?? ''}|${order.total}`;
      const iconKey = `${markerBg}|${order.status === 'delivering'}|${isSelected}|${isDelayed}`;
      const makeIcon = () => {
        const orderBadge = el(
          'div',
          `background-color: ${markerBg}; color: white; width: ${isSelected ? '38px' : '32px'}; height: ${isSelected ? '38px' : '32px'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 900; box-shadow: 0 4px 12px rgba(0,0,0,0.3); border: ${isSelected ? '3px solid #7AC943' : '2px solid white'}; ${isDelayed ? 'animation: pulse 1.5s infinite;' : ''}`,
          order.status === 'delivering' ? 'Y' : 'B',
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
        // setPopupContent re-pans the map toward the popup: only when the text really changed
        if (existing.popupKey !== popupKey) {
          existing.marker.setPopupContent(popup);
          existing.popupKey = popupKey;
        }
        return;
      }
      const marker = L.marker([baseLat, baseLng], { icon: makeIcon() }).addTo(markersLayer);
      marker.on('click', () => {
        selectRef.current?.(order.id);
      });
      marker.bindPopup(popup);
      orderMarkersRef.current.set(order.id, { marker, iconKey, popupKey });
    });
    for (const [id, m] of orderMarkersRef.current) {
      if (!seenOrders.has(id)) {
        markersLayer.removeLayer(m.marker);
        orderMarkersRef.current.delete(id);
      }
    }
  }, [branches, activeOrders, selectedOrderId, estimatedMinutes, now]);

  // Live couriers (from /api/couriers/live): real positions only
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    const seen = new Set<string>();
    couriers.forEach(c => {
      if (c.status === 'offline' || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
      seen.add(c.courierId);
      const mins = Math.max(0, Math.round((Date.now() - c.updatedAt) / 60_000));
      const courierKey = `${c.name}|${c.phone ?? ''}|${c.status}|${mins}`;
      const popup = el('div', 'font-family: sans-serif; padding: 4px; min-width: 140px;');
      popup.appendChild(el('strong', 'color: #111; font-size: 13px;', String(c.name || 'Kuryer')));
      if (c.phone) popup.appendChild(el('p', 'margin: 4px 0 0 0; font-size: 12px; color: #444;', String(c.phone)));
      popup.appendChild(el('p', 'margin: 4px 0 0 0; font-size: 12px; color: #444;', `${c.status === 'delivering' ? 'Yetkazmoqda' : "Bo'sh"}, ${mins} daq oldin`));
      const existing = courierMarkersRef.current.get(c.courierId);
      if (existing) {
        existing.setLatLng([c.lat, c.lng]);
        if (courierPopupKeys.current.get(c.courierId) !== courierKey) {
          existing.setPopupContent(popup);
          courierPopupKeys.current.set(c.courierId, courierKey);
        }
        return;
      }
      const badge = el('div', 'background-color: #1D4ED8; color: white; width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; border: 2px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.3);', 'K');
      const m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'custom-courier-marker', html: badge, iconSize: [30, 30], iconAnchor: [15, 15] }) }).addTo(layer);
      m.bindPopup(popup);
      courierMarkersRef.current.set(c.courierId, m);
      courierPopupKeys.current.set(c.courierId, courierKey);
    });
    for (const [id, m] of courierMarkersRef.current) {
      if (!seen.has(id)) {
        layer.removeLayer(m);
        courierMarkersRef.current.delete(id);
        courierPopupKeys.current.delete(id);
      }
    }
  }, [couriers]);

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
      courierMarkersRef.current.clear();
      branchPopupKeys.current.clear();
      courierPopupKeys.current.clear();
    };
  }, []);

  return (
    <div className="relative w-full h-[460px] lg:h-[580px] rounded-3xl overflow-hidden border border-gray-200 dark:border-slate-800 shadow-md">
      <div ref={mapContainerRef} className="w-full h-full z-10" />

      {/* Map Legend Overlay */}
      <div className="absolute top-3 left-3 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm text-xs font-bold space-y-1">
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#7AC943]" />
          <span className="text-gray-800 dark:text-slate-200">Restoran Filiali</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-700" />
          <span className="text-gray-800 dark:text-slate-200">Kuryer</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-red-700 dark:text-red-400">Kechikkan</span>
        </div>
      </div>

      {/* Map Control Buttons */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col space-y-1.5">
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.zoomIn()}
          className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 text-gray-800 dark:text-white shadow-md flex items-center justify-center font-black text-sm active:scale-95 border border-gray-200 dark:border-slate-700"
          title="Kattalashtirish"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.zoomOut()}
          className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 text-gray-800 dark:text-white shadow-md flex items-center justify-center font-black text-sm active:scale-95 border border-gray-200 dark:border-slate-700"
          title="Kichiklashtirish"
        >
          -
        </button>
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.setView([40.5847, 71.0425], 12)}
          className="w-11 h-11 rounded-xl bg-brand-700 text-white shadow-md flex items-center justify-center text-xs active:scale-95"
          title="Buvayda markaziga qaytish"
        >
          <Crosshair className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
