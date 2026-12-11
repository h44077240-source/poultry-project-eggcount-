/**
 * Utility for stamping Egg Count images with a crisp WHITE SPACE footer
 * directly underneath the uploaded/analyzed photo, showing:
 * - Accurate Location (Place name, full address, and GPS coordinates)
 * - Exact Date & Time of upload/capture (Indian Standard Time / IST)
 * - Egg & Tray detection counts
 */
import { getApiBaseUrl } from './apiUrl';

export interface EggGeoLocationInfo {
  lat: number | null;
  lng: number | null;
  acc?: number;
  placeTitle: string;
  address: string;
  village?: string;
  district?: string;
  state?: string;
  postcode?: string;
  country?: string;
  timestamp: Date;
  source?: 'exif' | 'gps' | 'manual' | 'pending';
}

export interface EggStampMetadata {
  location: EggGeoLocationInfo;
  eggCount: number;
  trayCount: number;
  expectedEggCount?: number;
  missingEggCount?: number;
  viewLabel?: string;
}

export interface StampedImageResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Reverse-geocode lat/lng via backend GIS endpoint with BigDataCloud fallback.
 */
export async function reverseGeocodePlace(lat: number, lng: number): Promise<{
  placeTitle: string;
  address: string;
  village: string;
  district: string;
  state: string;
  postcode: string;
  country: string;
}> {
  try {
    const apiBase = getApiBaseUrl();
    const res = await fetch(`${apiBase}/api/gis/reverse-geocode?lat=${lat}&lng=${lng}`, {
      signal: AbortSignal.timeout(5500),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.address) {
        const village = data.village || '';
        const district = data.district || '';
        const state = data.state || '';
        const placeTitle =
          [village, district, state].filter(Boolean).join(', ') || data.address;
        return {
          placeTitle,
          address: data.address,
          village,
          district,
          state,
          postcode: data.postcode || '',
          country: data.country || 'India',
        };
      }
    }
  } catch {
    // Fallback below
  }

  try {
    const bdcRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (bdcRes.ok) {
      const bdc = await bdcRes.json();
      const village = bdc.locality || bdc.neighbourhood || bdc.city || '';
      const state = bdc.principalSubdivision || '';
      let district = '';
      const admin = bdc.localityInfo?.administrative || [];
      for (const a of admin) {
        if (a.name && (a.name.toLowerCase().includes('district') || a.adminLevel === 3)) {
          district = a.name;
          break;
        }
      }
      if (!district) district = bdc.city || village;

      const parts = [
        village,
        bdc.city && bdc.city !== village ? bdc.city : '',
        district && district !== village ? district : '',
        state,
        bdc.postcode,
        bdc.countryName,
      ].filter(Boolean);
      const address = parts.join(', ');
      const placeTitle =
        [village || bdc.city, district !== village ? district : '', state].filter(Boolean).join(', ') ||
        address;
      return {
        placeTitle: placeTitle || 'Field Location',
        address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        village,
        district,
        state,
        postcode: bdc.postcode || '',
        country: bdc.countryName || 'India',
      };
    }
  } catch {
    // Coordinate fallback below
  }

  const latCard = lat >= 0 ? 'N' : 'S';
  const lngCard = lng >= 0 ? 'E' : 'W';
  const coord = `${Math.abs(lat).toFixed(6)}° ${latCard}, ${Math.abs(lng).toFixed(6)}° ${lngCard}`;
  return {
    placeTitle: coord,
    address: coord,
    village: '',
    district: '',
    state: '',
    postcode: '',
    country: 'India',
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawPinIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.18, size * 0.36, Math.PI, 0, false);
  ctx.lineTo(cx, cy + size * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.18, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) {
        break;
      }
    } else {
      current = candidate;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function parseUtcTimestamp(raw?: string | Date | null): Date {
  if (!raw) return new Date();
  if (raw instanceof Date) return isNaN(raw.getTime()) ? new Date() : raw;
  let str = String(raw).trim();
  if (!str) return new Date();
  // Normalize SQLite "YYYY-MM-DD HH:MM:SS" or timezone-naive ISO to explicit UTC ("Z")
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
    str = str.replace(' ', 'T');
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
      str += 'Z';
    }
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

export function formatISTDateParts(raw?: string | Date | null) {
  const safeDate = parseUtcTimestamp(raw);
  const dateStr = safeDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const timeStr =
    safeDate.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }) + ' IST';
  const dateKey = safeDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { dateStr, timeStr, dateKey, dateObj: safeDate };
}

function formatDateTimeParts(date: Date) {
  return formatISTDateParts(date);
}

function drawWhiteSpaceFooter(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  footerTopY: number,
  footerHeight: number,
  meta: EggStampMetadata
) {
  const fontSans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  const scale = canvasWidth / 1100;
  const padX = Math.round(28 * scale);
  const padY = Math.round(18 * scale);

  // Pure WHITE footer space below image
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, footerTopY, canvasWidth, footerHeight);

  // Clean separator border between image and white footer
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, footerTopY, canvasWidth, Math.max(2, Math.round(2 * scale)));

  // Left accent bar (emerald/amber poultry verification bar)
  ctx.fillStyle = '#059669';
  ctx.fillRect(0, footerTopY, Math.max(6, Math.round(7 * scale)), footerHeight);

  const rightBoxWidth = Math.round(canvasWidth * 0.34);
  const leftMaxWidth = canvasWidth - padX * 2 - rightBoxWidth - Math.round(24 * scale);
  const leftX = padX + Math.round(6 * scale);

  // ── LEFT BLOCK: PLACE, FULL ADDRESS & GPS COORDINATES ───────────────────
  let curY = footerTopY + padY;

  // Small Verification Tag
  const tagFontSize = Math.max(12, Math.round(13 * scale));
  ctx.font = `700 ${tagFontSize}px ${fontSans}`;
  ctx.fillStyle = '#059669';
  ctx.textBaseline = 'top';
  const headerTag = meta.viewLabel
    ? `KR POULTRY • ${meta.viewLabel.toUpperCase()} • GEO-VERIFIED`
    : 'KR POULTRY • EGG COUNT GEO-VERIFIED';
  ctx.fillText(headerTag, leftX, curY);
  curY += Math.round(tagFontSize * 1.45);

  // Place Title with Red Vector Pin
  const titleFontSize = Math.max(18, Math.round(23 * scale));
  const pinSize = Math.round(titleFontSize * 0.95);
  drawPinIcon(ctx, leftX + Math.round(pinSize * 0.45), curY + Math.round(titleFontSize * 0.55), pinSize, '#DC2626');

  ctx.font = `800 ${titleFontSize}px ${fontSans}`;
  ctx.fillStyle = '#0F172A';
  const placeName = meta.location.placeTitle || meta.location.address || 'Location Detecting...';
  const titleLines = wrapTextLines(ctx, placeName, leftMaxWidth - pinSize - Math.round(8 * scale), 1);
  ctx.fillText(titleLines[0] || placeName, leftX + pinSize + Math.round(10 * scale), curY);
  curY += Math.round(titleFontSize * 1.38);

  // Full Address (up to 2 crisp wrapped lines)
  const addrFontSize = Math.max(13, Math.round(16 * scale));
  ctx.font = `500 ${addrFontSize}px ${fontSans}`;
  ctx.fillStyle = '#334155';
  const fullAddr = meta.location.address && meta.location.address !== placeName
    ? meta.location.address
    : placeName;
  const addrLines = wrapTextLines(ctx, fullAddr, leftMaxWidth, 2);
  for (const line of addrLines) {
    ctx.fillText(line, leftX, curY);
    curY += Math.round(addrFontSize * 1.32);
  }

  // GPS Coordinates Line
  const gpsFontSize = Math.max(12, Math.round(14.5 * scale));
  ctx.font = `700 ${gpsFontSize}px ${fontSans}`;
  ctx.fillStyle = '#1D4ED8';
  if (meta.location.lat !== null && meta.location.lng !== null) {
    const latCard = meta.location.lat >= 0 ? 'N' : 'S';
    const lngCard = meta.location.lng >= 0 ? 'E' : 'W';
    const accText = meta.location.acc ? ` (±${Math.round(meta.location.acc)}m)` : '';
    ctx.fillText(
      `GPS: ${Math.abs(meta.location.lat).toFixed(6)}° ${latCard}, ${Math.abs(meta.location.lng).toFixed(6)}° ${lngCard}${accText}`,
      leftX,
      curY + Math.round(3 * scale)
    );
  } else {
    ctx.fillStyle = '#64748B';
    ctx.fillText('Location captured on upload (enable GPS for exact lat/lng)', leftX, curY + Math.round(3 * scale));
  }

  // ── RIGHT BLOCK: DATE, TIME & VERIFIED EGG/TRAY COUNT CARD ──────────────
  const boxX = canvasWidth - rightBoxWidth - padX;
  const boxY = footerTopY + Math.round(14 * scale);
  const boxH = footerHeight - Math.round(28 * scale);

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(1.5, Math.round(1.5 * scale));
  ctx.beginPath();
  if (typeof (ctx as any).roundRect === 'function') {
    (ctx as any).roundRect(boxX, boxY, rightBoxWidth, boxH, Math.round(10 * scale));
  } else {
    ctx.rect(boxX, boxY, rightBoxWidth, boxH);
  }
  ctx.fill();
  ctx.stroke();

  const innerX = boxX + Math.round(16 * scale);
  let rY = boxY + Math.round(14 * scale);
  const { dateStr, timeStr } = formatDateTimeParts(meta.location.timestamp);

  // Date row
  const dtLabelSize = Math.max(13, Math.round(15.5 * scale));
  ctx.font = `700 ${dtLabelSize}px ${fontSans}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText(`Date: ${dateStr}`, innerX, rY);
  rY += Math.round(dtLabelSize * 1.45);

  // Time row
  ctx.fillStyle = '#B45309';
  ctx.fillText(`Time: ${timeStr}`, innerX, rY);
  rY += Math.round(dtLabelSize * 1.6);

  // Verified Count Summary
  const countFontSize = Math.max(14, Math.round(17 * scale));
  ctx.font = `800 ${countFontSize}px ${fontSans}`;
  ctx.fillStyle = '#047857';
  const countLine =
    meta.trayCount > 0
      ? `Eggs: ${meta.eggCount}  |  Trays: ${meta.trayCount}`
      : `Eggs: ${meta.eggCount}`;
  ctx.fillText(countLine, innerX, rY);

  if ((meta.missingEggCount || 0) > 0) {
    rY += Math.round(countFontSize * 1.35);
    ctx.font = `700 ${Math.max(11, Math.round(13 * scale))}px ${fontSans}`;
    ctx.fillStyle = '#DC2626';
    ctx.fillText(`Missing Deducted: -${meta.missingEggCount}`, innerX, rY);
  }
}

/**
 * Attaches a crisp pure-white geo/time/date space BELOW a single uploaded/analyzed image.
 */
export async function stampWhiteGeoFooter(
  imageSrc: string,
  meta: EggStampMetadata
): Promise<StampedImageResult> {
  const img = await loadImage(imageSrc);
  const origW = img.naturalWidth || 1000;
  const origH = img.naturalHeight || 750;

  // Ensure crisp readable typography even on smaller captures
  const targetW = Math.max(1100, origW);
  const scaleRatio = targetW / origW;
  const drawH = Math.round(origH * scaleRatio);
  const footerH = Math.max(165, Math.round(targetW * 0.165));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = drawH + footerH;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Fill background white and draw full uploaded image uncropped at top
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, targetW, drawH);

  drawWhiteSpaceFooter(ctx, targetW, drawH, footerH, meta);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export JPEG blob'))),
      'image/jpeg',
      0.94
    );
  });

  return { dataUrl, blob, width: canvas.width, height: canvas.height };
}

/**
 * Combines Top View + Side View side-by-side above a single shared WHITE SPACE footer
 * with Location, Date, Time, and Total Counts.
 */
export async function combineAndStampDualImages(
  topSrc: string,
  sideSrc: string,
  meta: EggStampMetadata
): Promise<StampedImageResult> {
  const [topImg, sideImg] = await Promise.all([loadImage(topSrc), loadImage(sideSrc)]);

  const panelH = Math.max(540, Math.min(900, Math.max(topImg.naturalHeight || 600, sideImg.naturalHeight || 600)));
  const topW = Math.round((topImg.naturalWidth || 600) * (panelH / (topImg.naturalHeight || 600)));
  const sideW = Math.round((sideImg.naturalWidth || 600) * (panelH / (sideImg.naturalHeight || 600)));
  const gap = 16;
  const totalW = Math.max(1160, topW + sideW + gap);

  // Re-scale both panels proportionally if totalW was bumped to 1160
  const fitScale = totalW / (topW + sideW + gap);
  const finalPanelH = Math.round(panelH * fitScale);
  const finalTopW = Math.round(topW * fitScale);
  const finalSideW = totalW - finalTopW - gap;
  const footerH = Math.max(175, Math.round(totalW * 0.155));

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = finalPanelH + footerH;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.drawImage(topImg, 0, 0, finalTopW, finalPanelH);
  ctx.drawImage(sideImg, finalTopW + gap, 0, finalSideW, finalPanelH);

  // Subtle top corner view pills
  const badgeFont = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const drawViewTag = (label: string, x: number) => {
    ctx.font = badgeFont;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(x + 12, 12, tw + 20, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 22, 26);
  };
  drawViewTag('TOP VIEW (STACKS)', 0);
  drawViewTag('SIDE VIEW (LAYERS)', finalTopW + gap);

  drawWhiteSpaceFooter(ctx, totalW, finalPanelH, footerH, {
    ...meta,
    viewLabel: meta.viewLabel || 'Dual View Verification',
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export JPEG blob'))),
      'image/jpeg',
      0.94
    );
  });

  return { dataUrl, blob, width: canvas.width, height: canvas.height };
}
