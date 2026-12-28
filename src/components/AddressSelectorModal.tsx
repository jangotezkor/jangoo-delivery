import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  MapPin, 
  Building, 
  Home, 
  CheckCircle2, 
  Navigation, 
  Clock, 
  Compass, 
  Loader2, 
  AlertCircle,
  ZoomIn,
  ZoomOut,
  Crosshair,
  Trash2,
  BookmarkPlus,
  Briefcase,
  Plus,
  ChevronLeft
} from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useApp } from '../context/AppContext';
import { useTelegram } from '../hooks/useTelegram';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { branchLatLng } from '../data/branchCoords';
import { formatSavedAddress } from '../utils/format';
import { Branch } from '../types';
import { useBackLayer } from '../hooks/useBackStack';
import { getCurrentLocation, openTelegramLocationSettings, refineLocation } from '../utils/telegramLocation';

export const AddressSelectorModal: React.FC = () => {
  const { 
    isAddressModalOpen, 
    setIsAddressModalOpen, 
    lang, 
    deliveryType, 
    setDeliveryType,
    selectedAddress, 
    setSelectedAddress,
    selectedBranch, 
    setSelectedBranch,
    branches,
    user,
    addSavedAddress,
    deleteSavedAddress,
    setDefaultAddress,
    selectedCoords,
    setSelectedCoords
  } = useApp();
  const { hapticImpact, hapticNotification } = useTelegram();

  // Address and detailed orientation states
  const [streetAddress, setStreetAddress] = useState(selectedAddress || '');
  const [landmark, setLandmark] = useState('');
  const [apartment, setApartment] = useState('');
  const [entrance, setEntrance] = useState('');
  const [floor, setFloor] = useState('');
  const [intercom, setIntercom] = useState('');
  const [courierNote, setCourierNote] = useState('');
  const [addressTag, setAddressTag] = useState<'Uy' | 'Ishxona' | 'Boshqa'>('Uy');
  const [saveForFuture, setSaveForFuture] = useState<boolean>(true);
  const [showNewAddressForm, setShowNewAddressForm] = useState<boolean>(user.savedAddresses.length === 0);
  // With no saved addresses the form is the only thing to show
  const formVisible = showNewAddressForm || user.savedAddresses.length === 0;
  
  // Delivery/pickup choice is a draft until "Manzilni tasdiqlash" is pressed
  const [draftType, setDraftType] = useState<'delivery' | 'pickup'>(deliveryType);
  // True once the user really placed the pin (GPS fix, drag or map tap)
  const [pinSet, setPinSet] = useState(false);
  const lastGeocodedRef = useRef('');
  // The prefilled (current) address text, so a moved pin can tell it is now stale
  const prefilledRef = useRef('');
  // Latest street text for handlers created once inside the map effect
  const streetRef = useRef('');
  // Only the newest reverse-geocoding answer may write the text
  const geoReqRef = useRef(0);
  // The text was edited after the pin was placed: the courier still goes to the pin
  const [textEdited, setTextEdited] = useState(false);
  // The user typed the street themselves: late geocoding answers must not overwrite it
  const userTypedRef = useRef(false);
  const [undoAddr, setUndoAddr] = useState<(typeof user.savedAddresses)[number] | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Geolocation and map states (Buvayda markazi koordinatalari)
  const [isLocating, setIsLocating] = useState(false);
  const [gpsCoordinates, setGpsCoordinates] = useState<{ lat: number; lng: number }>({ lat: 40.5847, lng: 71.0425 });
  // Latest pin for the delayed map init (the modal reset sets it in the same render)
  const gpsRef = useRef(gpsCoordinates);
  gpsRef.current = gpsCoordinates;
  const [geoSuccessMessage, setGeoSuccessMessage] = useState<string | null>(null);
  const [geoErrorMessage, setGeoErrorMessage] = useState<string | null>(null);
  const [showLocationSettings, setShowLocationSettings] = useState(false);
  // "Confirm" was pressed while the location was still being detected
  const [waitingFix, setWaitingFix] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const stopRefineRef = useRef<(() => void) | null>(null);
  
  const [selectedBranchLocal, setSelectedBranchLocal] = useState<Branch>(selectedBranch || branches[0]);

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  // Bumped whenever the map is torn down; late geocoding results of an older map are ignored
  const geoEpochRef = useRef(0);

  streetRef.current = streetAddress;

  // A pin or a typed street makes the "where to deliver" notices obsolete (setters only: safe in map handlers)
  const clearGeoNotice = () => {
    setGeoErrorMessage(null);
    setShowLocationSettings(false);
    setWaitingFix(false);
  };

  // A location answer that arrives after this is ignored (ref and setter only: safe in map handlers)
  const locateReqRef = useRef(0);
  const cancelLocate = () => {
    locateReqRef.current += 1;
    setIsLocating(false);
  };

  // Every time the modal opens: saved list first, or the form when there is nothing saved yet
  useEffect(() => {
    if (isAddressModalOpen) {
      setShowNewAddressForm(user.savedAddresses.length === 0);
      setDraftType(deliveryType);
      lastGeocodedRef.current = '';
      prefilledRef.current = selectedAddress;
      setTextEdited(false);
      clearGeoNotice();
      setGeoSuccessMessage(null);
      if (selectedAddress && selectedCoords) {
        // Reopened with the current address: keep its pin so confirming does not lose it
        setStreetAddress(selectedAddress);
        setGpsCoordinates(selectedCoords);
        setPinSet(true);
      } else {
        setPinSet(false);
        // Nothing to restore: drop an unsaved draft pin/text from an earlier open
        setStreetAddress(selectedAddress || '');
        setGpsCoordinates({ lat: 40.5847, lng: 71.0425 });
      }
      userTypedRef.current = false;
    }
    // Opening or closing the modal: a location search from before must not move the pin
    cancelLocate();
    clearAccuracy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAddressModalOpen]);

  useEffect(() => () => { if (undoTimerRef.current) clearTimeout(undoTimerRef.current); }, []);

  // Back button / Escape: first leave the "new address" form, then close the modal
  useBackLayer(isAddressModalOpen, () => setIsAddressModalOpen(false));
  useBackLayer(isAddressModalOpen && formVisible && user.savedAddresses.length > 0, () => { cancelLocate(); setShowNewAddressForm(false); });

  useBodyScrollLock(isAddressModalOpen);

  // Sync initial address
  useEffect(() => {
    if (selectedAddress) {
      setStreetAddress(selectedAddress);
      setApartment('');
      setEntrance('');
      setFloor('');
      setIntercom('');
      setLandmark('');
      setCourierNote('');
    }
  }, [selectedAddress]);

  // Accuracy circle around the GPS fix (so the user sees how sure the phone is)
  const clearAccuracy = () => {
    const stop = stopRefineRef.current;
    stopRefineRef.current = null;
    stop?.();
    accuracyCircleRef.current?.remove();
    accuracyCircleRef.current = null;
    setGpsAccuracy(null);
  };

  // The pin moved: the old street text (from the last geocode or the prefill) no longer describes it
  const dropStaleStreet = (resetTyped = true) => {
    if (resetTyped) userTypedRef.current = false;
    const cur = streetRef.current;
    if (cur && (cur === lastGeocodedRef.current || cur === prefilledRef.current)) {
      setStreetAddress('');
      prefilledRef.current = '';
    }
    lastGeocodedRef.current = ''; // also when the text was cleared: the old name must not follow a new pin
    setTextEdited(false);
    geoReqRef.current += 1; // answers for older pin positions are obsolete
  };

  const showFix = (lat: number, lng: number, accuracy?: number) => {
    dropStaleStreet(false);
    clearGeoNotice();
    setPinSet(true);
    setGpsCoordinates({ lat, lng });
    const map = mapInstanceRef.current;
    if (map && markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      map.setView([lat, lng], accuracy && accuracy > 60 ? 16 : 18, { animate: true });
      accuracyCircleRef.current?.remove();
      accuracyCircleRef.current = null;
      if (accuracy && accuracy > 0) {
        accuracyCircleRef.current = L.circle([lat, lng], {
          radius: accuracy,
          color: '#10b981',
          weight: 1,
          fillColor: '#10b981',
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(map);
      }
    }
    setGpsAccuracy(accuracy ? Math.round(accuracy) : null);
  };

  useEffect(() => () => stopRefineRef.current?.(), []);

  // Reverse Geocoding helper
  const reverseGeocode = async (lat: number, lng: number) => {
    const epoch = geoEpochRef.current;
    const req = ++geoReqRef.current;
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { headers: { 'Accept-Language': 'uz,ru,en' } }
      );
      if (response.ok) {
        const data = await response.json();
        // The form/map was closed or recreated while the request was in flight
        if (epoch !== geoEpochRef.current || req !== geoReqRef.current) return;
        setTextEdited(false);
        const addr = data.address || {};
        const road = addr.road || addr.street || addr.neighbourhood || addr.suburb || '';
        const house = addr.house_number ? `, ${addr.house_number}-uy` : '';
        const district = addr.city_district || addr.district || addr.county || 'Buvayda tumani';

        if (road) {
          const formatted = `${district}, ${road}${house}`.trim();
          lastGeocodedRef.current = formatted;
          setStreetAddress(formatted);
          setGeoSuccessMessage(`Xaritadan belgilandi: ${formatted}`);
        } else if (data.display_name) {
          const short = data.display_name.split(',').slice(0, 3).join(', ');
          lastGeocodedRef.current = short;
          setStreetAddress(short);
          setGeoSuccessMessage(`Xaritadan belgilandi: ${short}`);
        }
      }
    } catch (e) {
      console.error("Reverse geocoding error:", e);
    }
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!isAddressModalOpen || draftType !== 'delivery' || !formVisible || !mapContainerRef.current) return;

    // Small delay to ensure container is rendered and sized in DOM
    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      // If already initialized, remove old instance
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const initialLat = gpsRef.current.lat || 40.5847;
      const initialLng = gpsRef.current.lng || 71.0425;

      // Create custom sharp SVG pin icon with JanGO Delivery branding (Scooter & Brand colors)
      const customPinIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: `
          <div style="position: relative; cursor: grab;">
            <div style="position: absolute; left: 50%; top: 22px; width: 34px; height: 34px; transform: translate(-50%, -50%); border-radius: 50%; background: rgba(16, 185, 129, 0.35); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="width: 44px; height: 44px; background: linear-gradient(135deg, #059669 0%, #10b981 100%); border: 3px solid #ffffff; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); box-shadow: 0 6px 18px rgba(5, 150, 105, 0.5); display: flex; align-items: center; justify-content: center;">
              <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="18.5" cy="17.5" r="3.5"/>
                  <circle cx="5.5" cy="17.5" r="3.5"/>
                  <circle cx="15" cy="5" r="1"/>
                  <path d="M12 17.5V14l-3-3 4-3 2 3h2"/>
                </svg>
              </div>
            </div>
            <div style="width: 20px; height: 6px; background: rgba(0,0,0,0.35); border-radius: 50%; margin: 2px auto 0 auto; filter: blur(2px);"></div>
          </div>
        `,
        iconSize: [44, 52],
        iconAnchor: [22, 52],
      });

      const map = L.map(mapContainerRef.current, {
        center: [initialLat, initialLng],
        zoom: 16,
        zoomControl: false,
        attributionControl: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(map);

      // Add draggable target marker
      const marker = L.marker([initialLat, initialLng], {
        icon: customPinIcon,
        draggable: true,
        zIndexOffset: 1000,
      }).addTo(map);

      // Branch (restaurant) pins
      const branchPinIcon = L.divIcon({
        className: 'custom-branch-marker',
        html: `
          <div style="position: relative; cursor: pointer;">
            <div style="width: 36px; height: 36px; background: linear-gradient(135deg, #d97706 0%, #f59e0b 100%); border: 2.5px solid #ffffff; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); box-shadow: 0 4px 14px rgba(217, 119, 6, 0.45); display: flex; align-items: center; justify-content: center;">
              <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/>
                  <path d="M7 2v20"/>
                  <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>
                </svg>
              </div>
            </div>
            <div style="width: 16px; height: 5px; background: rgba(0,0,0,0.25); border-radius: 50%; margin: 2px auto 0 auto; filter: blur(2px);"></div>
          </div>
        `,
        iconSize: [36, 43],
        iconAnchor: [18, 43],
      });

      const esc = (str: string) => str.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
      const branchPoints: [number, number][] = [];
      branches.filter(b => !b.status || b.status === 'active').forEach(b => {
        const coords = branchLatLng(b);
        if (!coords) return;
        branchPoints.push(coords);
        L.marker(coords, { icon: branchPinIcon, zIndexOffset: -100 })
          .addTo(map)
          .bindTooltip(`<b>${esc(b.nameUz)}</b><br/><span style="color:${b.isOpen ? '#059669' : '#dc2626'}">● ${b.isOpen ? 'Ochiq' : 'Yopiq'}</span>`, {
            direction: 'top',
            offset: [0, -43],
          });
      });

      // No own position yet (default point): show all restaurants instead of a lone zoom-16 view
      // Container may have changed size while the modal animated in: resync before fitting
      map.invalidateSize();
      const isDefaultPos = Math.abs(initialLat - 40.5847) < 1e-6 && Math.abs(initialLng - 71.0425) < 1e-6;
      if (isDefaultPos && branchPoints.length > 0) {
        const bounds = L.latLngBounds([...branchPoints, [initialLat, initialLng]]);
        const fit = () => map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
        fit();
        map.once('resize', fit);
        setTimeout(() => { if (mapInstanceRef.current === map) map.invalidateSize(); }, 300);
      }

      markerRef.current = marker;
      mapInstanceRef.current = map;

      // Marker Drag Event
      marker.on('dragend', () => {
        cancelLocate();
        clearAccuracy();
        const pos = marker.getLatLng();
        dropStaleStreet();
        clearGeoNotice();
        setPinSet(true);
        setGpsCoordinates({ lat: pos.lat, lng: pos.lng });
        reverseGeocode(pos.lat, pos.lng);
        hapticImpact('light');
      });

      // Map Click Event to move marker
      map.on('click', (e) => {
        const { lat, lng } = e.latlng;
        cancelLocate();
        clearAccuracy();
        marker.setLatLng([lat, lng]);
        dropStaleStreet();
        clearGeoNotice();
        setPinSet(true);
        setGpsCoordinates({ lat, lng });
        reverseGeocode(lat, lng);
        hapticImpact('light');
      });
    }, 150);

    return () => {
      clearTimeout(timer);
      geoEpochRef.current += 1;
      clearAccuracy();
      markerRef.current = null;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isAddressModalOpen, draftType, branches, showNewAddressForm, formVisible]);

  if (!isAddressModalOpen) return null;

  // Real GPS detection: Telegram LocationManager first, then the browser API
  const handleDetectLocation = async () => {
    setIsLocating(true);
    setGeoErrorMessage(null);
    setGeoSuccessMessage(null);
    setShowLocationSettings(false);
    setWaitingFix(false);
    clearAccuracy();
    userTypedRef.current = false; // pressing "locate me" is a new intent
    hapticImpact('medium');

    const req = ++locateReqRef.current;
    const result = await getCurrentLocation();
    // The user moved on (own pin, closed the form or the modal) while we were waiting
    if (req !== locateReqRef.current) return;

    if (result.ok) {
      let best = { lat: result.lat, lng: result.lng };
      showFix(result.lat, result.lng, result.accuracy);
      setIsLocating(false);
      hapticNotification('success');
      // First fix is often Wi-Fi/cell based; keep listening to GPS a few seconds for a sharper one.
      // If the user moves the pin meanwhile, clearAccuracy() cancels this without geocoding the GPS point.
      let cancelled = false;
      const stop = refineLocation(
        result.accuracy,
        (fix) => {
          best = { lat: fix.lat, lng: fix.lng };
          showFix(fix.lat, fix.lng, fix.accuracy);
        },
        () => {
          if (cancelled) return;
          cancelled = true;
          stopRefineRef.current = null;
          if (!userTypedRef.current) reverseGeocode(best.lat, best.lng);
        },
      );
      if (!cancelled) {
        stopRefineRef.current = () => {
          cancelled = true;
          stop();
        };
      }
      return;
    }

    setIsLocating(false);
    let msg: string;
    if (result.reason === 'tg_denied') {
      msg = lang === 'uz'
        ? "Telegram joylashuvga ruxsat bermagan. Sozlamalardan yoqing yoki pinni suring."
        : 'Telegram не дал боту доступ к геолокации. Разрешите в настройках или передвиньте пин на карте.';
      setShowLocationSettings(true);
    } else if (result.reason === 'denied') {
      msg = lang === 'uz'
        ? "Joylashuvga ruxsat yo'q. Telegram uchun yoqing yoki pinni suring."
        : 'Доступ запрещён. Включите геолокацию для Telegram в настройках телефона или передвиньте пин.';
    } else if (result.reason === 'unsupported') {
      msg = lang === 'uz' ? "Qurilmangiz geolokatsiyani qo'llab-quvvatlamaydi. Xaritada pinni suring." : 'Геолокация не поддерживается. Передвиньте пин на карте.';
    } else {
      msg = lang === 'uz'
        ? "Joylashuv aniqlanmadi. GPS yoqilganini tekshiring yoki pinni suring."
        : 'Не удалось определить. Проверьте, включён ли GPS, или передвиньте пин на карте.';
    }
    setGeoErrorMessage(msg);
    hapticNotification('error');
  };

  // Zoom controls
  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  const handleRecenter = () => {
    if (mapInstanceRef.current && markerRef.current) {
      mapInstanceRef.current.setView([gpsCoordinates.lat, gpsCoordinates.lng], 17, { animate: true });
      markerRef.current.setLatLng([gpsCoordinates.lat, gpsCoordinates.lng]);
    }
  };

  // Save address logic
  const handleSave = () => {
    if (draftType === 'delivery') {
      const text = streetAddress.trim();
      if (!text && !pinSet) {
        setGeoSuccessMessage(null);
        if (isLocating) {
          // Not an error yet: the fix may arrive in a moment
          clearGeoNotice();
          setWaitingFix(true);
          return;
        }
        setGeoErrorMessage(lang === 'uz' ? "Xaritada nuqtani belgilang yoki ko'cha va uyni kiriting" : 'Отметьте точку на карте или укажите улицу и дом');
        hapticNotification('error');
        return;
      }
      hapticImpact('heavy');
      const coords = pinSet ? { lat: gpsCoordinates.lat, lng: gpsCoordinates.lng } : null;
      const street =
        text || lastGeocodedRef.current || `Xaritadagi nuqta (${gpsCoordinates.lat.toFixed(5)}, ${gpsCoordinates.lng.toFixed(5)})`;
      const parts = {
        address: street,
        apartment: apartment.trim() || undefined,
        entrance: entrance.trim() || undefined,
        floor: floor.trim() || undefined,
        intercom: intercom.trim() || undefined,
        landmark: landmark.trim() || undefined,
        courierNote: courierNote.trim() || undefined,
      };
      const fullAddr = formatSavedAddress(parts);

      if (saveForFuture && fullAddr) {
        addSavedAddress({
          title: addressTag,
          ...parts,
          ...(coords ?? {}),
          isDefault: true
        });
      }

      setDeliveryType('delivery');
      setSelectedAddress(fullAddr);
      setSelectedCoords(coords);
    } else {
      setDeliveryType('pickup');
      hapticImpact('heavy');
      setSelectedBranch(selectedBranchLocal);
    }
    setIsAddressModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="absolute inset-0"
        onClick={() => setIsAddressModalOpen(false)}
      />

      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-app-surface text-gray-900 dark:text-app-text rounded-t-3xl sm:rounded-3xl border-t sm:border border-gray-100 dark:border-app-border shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden animate-in slide-in-from-bottom duration-200">
        
        {/* Header */}
        <div className="p-4 border-b border-gray-100 dark:border-app-border flex items-center justify-between bg-white dark:bg-app-surface">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 flex items-center justify-center shadow-xs">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-gray-900 dark:text-white">
                {lang === 'uz' ? 'Yetkazish manzili' : 'Адрес доставки'}
              </h3>
            </div>
          </div>
          <button
            onClick={() => setIsAddressModalOpen(false)}
            aria-label={lang === 'uz' ? 'Yopish' : 'Закрыть'}
            className="w-8 h-8 rounded-full bg-gray-100 dark:bg-app-raised flex items-center justify-center text-gray-500 dark:text-app-muted hover:text-gray-800 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Delivery / Pickup Tab Switcher */}
        <div className="p-3 pb-2 bg-white dark:bg-app-surface">
          <div className="p-1 bg-gray-100 dark:bg-app-raised rounded-2xl flex">
            <button
              onClick={() => setDraftType('delivery')}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
                draftType === 'delivery'
                  ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs ring-1 ring-brand-500/20'
                  : 'text-gray-500 dark:text-app-muted hover:text-gray-800 dark:hover:text-white'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{lang === 'uz' ? 'Yetkazish' : 'Доставка'}</span>
            </button>
            <button
              onClick={() => setDraftType('pickup')}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center space-x-1.5 ${
                draftType === 'pickup'
                  ? 'bg-white dark:bg-app-hover text-brand-700 dark:text-brand-400 shadow-xs ring-1 ring-brand-500/20'
                  : 'text-gray-500 dark:text-app-muted hover:text-gray-800 dark:hover:text-white'
              }`}
            >
              <Building className="w-3.5 h-3.5" />
              <span>{lang === 'uz' ? 'Olib ketish' : 'Самовывоз'}</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto overscroll-contain no-scrollbar p-4 space-y-4 flex-1">
          {draftType === 'delivery' ? (
            <>
              {/* Saved Addresses Quick Select */}
              {!formVisible && (
                <div className="pt-2 border-t border-gray-100 dark:border-app-border">
                  <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
                    {lang === 'uz' ? 'Saqlangan manzillar' : 'Сохраненные адреса'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {user.savedAddresses.map((addr) => {
                      const isCurrent = !!selectedAddress && selectedAddress.includes(addr.address);
                      const AddrIcon = addr.title === 'Uy' ? Home : (addr.title === 'Ishxona' || addr.title === 'Ish') ? Briefcase : MapPin;
                      return (
                        <div
                          key={addr.id}
                          onClick={() => {
                            const full = formatSavedAddress(addr);
                            setDefaultAddress(addr.id);
                            setDeliveryType('delivery');
                            setSelectedAddress(full);
                            setSelectedCoords(addr.lat != null && addr.lng != null ? { lat: addr.lat, lng: addr.lng } : null);
                            setIsAddressModalOpen(false);
                          }}
                          className={`p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                            isCurrent
                              ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40 text-brand-900 dark:text-brand-300 font-bold'
                              : 'border-gray-200 dark:border-app-border bg-gray-50 dark:bg-app-raised/80 text-gray-800 dark:text-app-text hover:bg-gray-100 dark:hover:bg-app-raised'
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-white dark:bg-app-hover shadow-2xs flex items-center justify-center text-brand-700 dark:text-brand-400 shrink-0">
                              <AddrIcon className="w-3.5 h-3.5" />
                            </div>
                            <div className="truncate">
                              <p className="text-xs font-bold truncate">
                                {addr.title === 'Ish' ? 'Ishxona' : addr.title} {addr.isDefault && <span className="text-[9px] text-brand-700 dark:text-brand-400">★</span>}
                              </p>
                              <p className="text-xs text-gray-500 dark:text-app-muted truncate">{addr.address}</p>
                            </div>
                          </div>
                          {(
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteSavedAddress(addr.id);
                                setUndoAddr(addr);
                                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                                undoTimerRef.current = setTimeout(() => setUndoAddr(null), 4000);
                              }}
                              aria-label="Manzilni o'chirish"
                              className="w-11 h-11 -my-2 -mr-1 flex items-center justify-center text-gray-400 hover:text-red-500 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {!formVisible && (
                <button
                  type="button"
                  onClick={() => {
                    setStreetAddress('');
                    setLandmark('');
                    setApartment('');
                    setEntrance('');
                    setFloor('');
                    setIntercom('');
                    setPinSet(false);
                    lastGeocodedRef.current = '';
                    setGeoErrorMessage(null);
                    setGeoSuccessMessage(null);
                    cancelLocate();
                    setShowNewAddressForm(true);
                  }}
                  className="w-full py-3 rounded-2xl border-2 border-dashed border-brand-400 text-brand-700 dark:text-brand-400 font-bold text-xs flex items-center justify-center space-x-1.5 hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'uz' ? 'Boshqa manzil tanlash' : 'Выбрать другой адрес'}</span>
                </button>
              )}

              {formVisible && user.savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => { cancelLocate(); setShowNewAddressForm(false); }}
                  className="flex items-center space-x-1 text-xs font-bold text-brand-700 dark:text-brand-400"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{lang === 'uz' ? 'Saqlangan manzillar' : 'Сохранённые адреса'}</span>
                </button>
              )}

              {formVisible && (
                <>
              {/* REAL INTERACTIVE LEAFLET MAP */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-app-muted">
                  <span className="flex items-center space-x-1">
                    <span>{lang === 'uz' ? 'Xaritada belgilang' : 'Отметьте на карте'}</span>
                  </span>
                </div>

                <div className="relative h-56 rounded-2xl overflow-hidden border-2 border-brand-500/40 shadow-md">
                  {/* Map DOM Element */}
                  <div ref={mapContainerRef} className="w-full h-full z-0" />

                  {/* On-Map Floating Controls */}
                  <div className="absolute right-3 top-3 z-10 flex flex-col space-y-1.5 shadow-md">
                    <button
                      type="button"
                      onClick={handleZoomIn}
                      className="w-8 h-8 rounded-xl bg-white/95 dark:bg-app-surface/95 text-gray-800 dark:text-white flex items-center justify-center font-black hover:bg-brand-50 transition-colors border border-gray-200 dark:border-app-border shadow-xs"
                      title="Yaqinlashtirish (+)"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleZoomOut}
                      className="w-8 h-8 rounded-xl bg-white/95 dark:bg-app-surface/95 text-gray-800 dark:text-white flex items-center justify-center font-black hover:bg-brand-50 transition-colors border border-gray-200 dark:border-app-border shadow-xs"
                      title="Uzoqlashtirish (-)"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRecenter}
                      className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center font-black hover:bg-brand-700 transition-colors shadow-xs"
                      title={lang === 'uz' ? "Pinga markazlashtirish" : "К пину"}
                    >
                      <Crosshair className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Top-left Helper Pill */}
                  <div className="absolute left-3 top-3 z-10 px-2.5 py-1 rounded-xl bg-slate-900/85 backdrop-blur-md text-xs font-bold text-white shadow-md border border-slate-700 flex items-center space-x-1">
                    <MapPin className="w-3 h-3 text-brand-700 dark:text-brand-400" />
                    <span>{lang === 'uz' ? 'Pinni uyingizga suring' : 'Передвиньте пин к дому'}</span>
                  </div>

                  {/* Bottom Delivery Estimation Pill */}
                  <div className="absolute left-3 bottom-3 z-10 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-app-surface/95 backdrop-blur-md text-xs font-bold text-brand-700 dark:text-brand-400 border border-brand-200 dark:border-brand-800 shadow-sm flex items-center space-x-1">
                    <Clock className="w-3 h-3" />
                    <span>{lang === 'uz' ? 'Yetkazish: ~30 daqiqa' : 'Доставка: ~30 минут'}</span>
                  </div>
                </div>

                {/* GPS Auto-detect Button */}
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={isLocating}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-brand-600 via-teal-600 to-green-600 hover:from-brand-700 hover:to-green-700 text-white font-bold text-xs shadow-md shadow-brand-700/20 flex items-center justify-center space-x-2 transition-all active:scale-98 disabled:opacity-60"
                >
                  {isLocating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{lang === 'uz' ? 'Aniqlanmoqda...' : 'Определяем...'}</span>
                    </>
                  ) : (
                    <>
                      <Compass className="w-4 h-4" />
                      <span>{lang === 'uz' ? '📍 Joylashuvimni aniqlash' : '📍 Определить местоположение'}</span>
                    </>
                  )}
                </button>

                {gpsAccuracy !== null && (
                  <div className="text-[11px] text-gray-600 dark:text-app-muted font-medium px-1">
                    {lang === 'uz'
                      ? `Aniqlik: ±${gpsAccuracy} m. Kerak bo'lsa, pinni suring.`
                      : `Точность: ±${gpsAccuracy} м. При необходимости передвиньте пин.`}
                  </div>
                )}

                {geoSuccessMessage && (
                  <div className="p-2.5 bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 rounded-xl flex items-center space-x-2 text-brand-800 dark:text-brand-300 text-xs font-semibold animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0" />
                    <span className="truncate">{geoSuccessMessage}</span>
                  </div>
                )}

                {waitingFix && isLocating && !pinSet && (
                  <div role="status" className="p-2.5 bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 rounded-xl flex items-center space-x-2 text-brand-800 dark:text-brand-300 text-xs font-semibold animate-in fade-in">
                    <Loader2 className="w-4 h-4 text-brand-700 dark:text-brand-400 shrink-0 animate-spin" />
                    <span className="flex-1">{lang === 'uz' ? 'Joylashuv aniqlanmoqda, biroz kuting' : 'Определяем местоположение, подождите немного'}</span>
                  </div>
                )}

                {geoErrorMessage && (
                  <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl flex items-center space-x-2 text-red-600 dark:text-red-400 text-xs font-semibold animate-in fade-in">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="flex-1">{geoErrorMessage}</span>
                    {showLocationSettings && (
                      <button
                        type="button"
                        onClick={() => openTelegramLocationSettings()}
                        className="shrink-0 px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                      >
                        {lang === 'uz' ? 'Sozlamalar' : 'Настройки'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* DETAILED ADDRESS INPUTS (HIGH CONTRAST & FULLY EDITABLE) */}
              <div className="space-y-3 pt-1 border-t border-gray-100 dark:border-app-border">
                
                {/* 1. Street and House Input */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-gray-900 dark:text-app-text uppercase tracking-wider">
                      {pinSet
                        ? lang === 'uz' ? "Ko'cha va uy (ixtiyoriy)" : 'Улица и дом (необязательно)'
                        : lang === 'uz' ? "Ko'cha va uy" : 'Улица и дом'}
                    </label>
                  </div>
                  
                  <div className="relative">
                    <input
                      type="text"
                      value={streetAddress}
                      onChange={(e) => {
                        setStreetAddress(e.target.value);
                        if (e.target.value.trim()) clearGeoNotice();
                        userTypedRef.current = true;
                        geoReqRef.current += 1;
                        if (pinSet) setTextEdited(true);
                      }}
                      placeholder={lang === 'uz' ? "Masalan: Mustaqillik ko'chasi, 24-uy" : 'Например: ул. Мустакиллик, 24'}
                      className="w-full px-4 py-3 pl-10 pr-10 rounded-2xl bg-white dark:bg-app-surface border-2 border-brand-500 dark:border-brand-500 text-sm font-bold text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-hidden focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
                    />
                    <MapPin className="w-5 h-5 text-brand-700 dark:text-brand-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    
                    {streetAddress && (
                      <button
                        type="button"
                        onClick={() => { setStreetAddress(''); setTextEdited(false); }}
                        className="w-6 h-6 rounded-full bg-gray-100 dark:bg-app-hover flex items-center justify-center text-gray-500 dark:text-app-muted absolute right-3 top-1/2 -translate-y-1/2 hover:text-gray-900 dark:hover:text-white"
                        title="Tozalash"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* The street text was typed after the pin: the courier still goes to the pin */}
                  {pinSet && textEdited && streetAddress.trim() && (
                    <div role="status" className="mt-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-900 dark:text-amber-200 leading-snug min-w-0">
                        {lang === 'uz' ? 'Kuryer xaritadagi nuqtaga boradi' : 'Курьер поедет к точке на карте'}
                      </span>
                      <button
                        type="button"
                        onClick={() => { clearAccuracy(); cancelLocate(); setPinSet(false); setTextEdited(false); }}
                        className="min-h-11 px-3 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
                      >
                        {lang === 'uz' ? 'Nuqtani olib tashlash' : 'Убрать точку'}
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. DEDICATED PROMINENT LANDMARK (MO'LJAL) FIELD */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-gray-900 dark:text-app-text uppercase tracking-wider">
                      {lang === 'uz' ? "Mo'ljal" : 'Ориентир'}
                    </label>
                    <span className="text-xs text-amber-700 dark:text-amber-400 font-extrabold bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                      Muhim 📍
                    </span>
                  </div>

                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder={lang === 'uz' ? "Masalan: 1-maktab ro'parasi" : 'Например: напротив школы №1'}
                    className="w-full px-4 py-2.5 rounded-2xl bg-white dark:bg-app-surface border-2 border-amber-500 dark:border-amber-500/80 text-xs font-bold text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-hidden focus:border-amber-600 focus:ring-2 focus:ring-amber-400/20 shadow-xs"
                  />

                </div>

                {/* 3. Sub-inputs: Flat, Entrance, Floor, Intercom */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-1">
                    Xonadon, podezd, qavat, domofon
                  </label>
                  <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-2">
                    <div>
                      <input
                        type="text"
                        value={apartment}
                        onChange={(e) => setApartment(e.target.value)}
                        placeholder="Xonadon"
                        className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-app-surface border border-gray-300 dark:border-app-border text-xs font-bold text-gray-900 dark:text-white text-center focus:outline-hidden focus:border-brand-500 shadow-2xs"
                      />
                    </div>

                    <div>
                      <input
                        type="text"
                        value={entrance}
                        onChange={(e) => setEntrance(e.target.value)}
                        placeholder="Podezd"
                        className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-app-surface border border-gray-300 dark:border-app-border text-xs font-bold text-gray-900 dark:text-white text-center focus:outline-hidden focus:border-brand-500 shadow-2xs"
                      />
                    </div>

                    <div>
                      <input
                        type="text"
                        value={floor}
                        onChange={(e) => setFloor(e.target.value)}
                        placeholder="Qavat"
                        className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-app-surface border border-gray-300 dark:border-app-border text-xs font-bold text-gray-900 dark:text-white text-center focus:outline-hidden focus:border-brand-500 shadow-2xs"
                      />
                    </div>

                    <div>
                      <input
                        type="text"
                        value={intercom}
                        onChange={(e) => setIntercom(e.target.value)}
                        placeholder="Domofon"
                        className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-app-surface border border-gray-300 dark:border-app-border text-xs font-bold text-gray-900 dark:text-white text-center focus:outline-hidden focus:border-brand-500 shadow-2xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Note for Courier & Address Tag (Uy/Ish/Boshqa - UberEatsClone NewAddressView) */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-1">
                    {lang === 'uz' ? 'Kuryer uchun qo\'shimcha izoh' : 'Комментарий для курьера'}
                  </label>
                  <input
                    type="text"
                    value={courierNote}
                    onChange={(e) => setCourierNote(e.target.value)}
                    placeholder={lang === 'uz' ? "Masalan: kelganda qo'ng'iroq qiling" : 'Например: позвоните по приезде'}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-app-surface border border-gray-300 dark:border-app-border text-xs font-semibold text-gray-900 dark:text-white focus:outline-hidden focus:border-brand-500 shadow-2xs"
                  />
                </div>

                {/* Address Label & Save Toggle */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5">
                    {(['Uy', 'Ishxona', 'Boshqa'] as const).map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setAddressTag(tag)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                          addressTag === tag
                            ? 'bg-brand-500 text-white shadow-xs'
                            : 'bg-gray-100 dark:bg-app-raised text-gray-600 dark:text-app-muted'
                        }`}
                      >
                        {tag === 'Uy' ? '🏠 Uy' : tag === 'Ishxona' ? '💼 Ishxona' : '📍 Boshqa'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSaveForFuture(!saveForFuture)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center space-x-1 border transition-all ${
                      saveForFuture
                        ? 'bg-brand-50 dark:bg-brand-950/40 border-brand-400 text-brand-700 dark:text-brand-300'
                        : 'bg-white dark:bg-app-surface border-gray-200 dark:border-app-border text-gray-600 dark:text-app-muted'
                    }`}
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>{saveForFuture ? 'Saqlanadi ✓' : 'Manzilni saqlash'}</span>
                  </button>
                </div>
              </div>

                </>
              )}
            </>
          ) : (
            <>
              {/* Pickup Branch List */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-app-muted uppercase tracking-wider mb-2">
                  {lang === 'uz' ? 'Restoranni tanlang' : 'Выберите ресторан'}
                </label>
                <div className="space-y-2.5">
                  {branches.map((b) => {
                    const isSelected = selectedBranchLocal.id === b.id;
                    return (
                      <div
                        key={b.id}
                        onClick={() => setSelectedBranchLocal(b)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40 shadow-xs ring-1 ring-brand-500/20'
                            : 'border-gray-200 dark:border-app-border bg-gray-50/50 dark:bg-app-raised/50 hover:bg-gray-100/50 dark:hover:bg-app-raised/80'
                        }`}
                      >
                        <div className="flex items-start space-x-3">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected 
                              ? 'bg-brand-600 text-white' 
                              : 'bg-white dark:bg-app-hover border border-gray-200 dark:border-app-border text-brand-700 dark:text-brand-400'
                          }`}>
                            <Building className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                              {lang === 'uz' ? b.nameUz : b.nameRu}
                            </h4>
                            <p className="text-xs text-gray-500 dark:text-app-muted mt-0.5">
                              {lang === 'uz' ? b.addressUz : b.addressRu}
                            </p>
                            <div className="flex items-center space-x-3 text-xs text-gray-400 dark:text-gray-400 mt-1.5 font-medium">
                              <span className="flex items-center space-x-1 text-brand-700 dark:text-brand-400 font-semibold">
                                <Clock className="w-3 h-3" />
                                <span>{b.workHours}</span>
                              </span>
                              <span>&bull;</span>
                              <span>{b.distance}</span>
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <CheckCircle2 className="w-5 h-5 text-brand-700 dark:text-brand-400 shrink-0 mt-0.5" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {undoAddr && (
          <div className="px-4 py-2.5 border-t border-gray-100 dark:border-app-border bg-gray-900 text-white flex items-center justify-between text-xs font-semibold">
            <span>Manzil o'chirildi</span>
            <button
              type="button"
              onClick={() => {
                const { id: _id, ...rest } = undoAddr;
                addSavedAddress(rest);
                setUndoAddr(null);
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
              }}
              className="min-h-11 px-3 text-brand-300 font-bold"
            >
              Qaytarish
            </button>
          </div>
        )}

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-100 dark:border-app-border bg-white dark:bg-app-surface flex space-x-2">
          <button
            type="button"
            onClick={() => setIsAddressModalOpen(false)}
            className="flex-1 py-3.5 rounded-2xl border border-gray-200 dark:border-app-border text-gray-700 dark:text-app-muted font-bold text-xs hover:bg-gray-50 dark:hover:bg-app-raised transition-colors"
          >
            {lang === 'uz' ? 'Bekor qilish' : 'Отмена'}
          </button>
          {(draftType !== 'delivery' || formVisible) && (
          <button
            type="button"
            onClick={handleSave}
            className="flex-2 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:scale-98 transition-all text-white font-bold text-xs shadow-lg shadow-brand-700/20 flex items-center justify-center space-x-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{lang === 'uz' ? 'Manzilni tasdiqlash' : 'Подтвердить адрес'}</span>
          </button>
          )}
        </div>

      </div>
    </div>
  );
};
