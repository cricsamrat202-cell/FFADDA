const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_DATA_URL_LENGTH = 420_000;

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP screenshot image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image is too large. Please select a screenshot under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  const maxDim = 820;
  let targetW = img.width;
  let targetH = img.height;
  if (targetW > maxDim || targetH > maxDim) {
    if (targetW >= targetH) {
      targetH = Math.round((targetH * maxDim) / targetW);
      targetW = maxDim;
    } else {
      targetW = Math.round((targetW * maxDim) / targetH);
      targetH = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image compression unavailable.');
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = 0.72;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > MAX_DATA_URL_LENGTH && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > MAX_DATA_URL_LENGTH) {
    const scale = 0.7;
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.round(targetW * scale);
    smallCanvas.height = Math.round(targetH * scale);
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      result = smallCanvas.toDataURL('image/jpeg', 0.55);
    }
  }
  if (result.length > MAX_DATA_URL_LENGTH) {
    throw new Error('Could not compress screenshot below storage limit. Please crop it and retry.');
  }
  return result;
}

const MAX_QR_DATA_URL_LENGTH = 120_000;

export async function compressQrToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP QR image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('QR image is too large. Please select an image under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read QR image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  const maxDim = 520;
  let targetW = img.width;
  let targetH = img.height;
  if (targetW > maxDim || targetH > maxDim) {
    if (targetW >= targetH) {
      targetH = Math.round((targetH * maxDim) / targetW);
      targetW = maxDim;
    } else {
      targetW = Math.round((targetW * maxDim) / targetH);
      targetH = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image compression unavailable.');
  // Keep pure white background so PhonePe / GPay / Paytm always scan transparent PNG QRs cleanly
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = 0.82;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > MAX_QR_DATA_URL_LENGTH && quality > 0.45) {
    quality -= 0.08;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > MAX_QR_DATA_URL_LENGTH) {
    const scale = 0.72;
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.round(targetW * scale);
    smallCanvas.height = Math.round(targetH * scale);
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      result = smallCanvas.toDataURL('image/jpeg', 0.65);
    }
  }
  if (result.length > 420_000) {
    throw new Error('Could not compress QR image below storage limit. Please crop the QR and retry.');
  }
  return result;
}

const MAX_BANNER_DATA_URL_LENGTH = 180_000;

export async function compressBannerToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP announcement photo.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image is too large. Please select a photo under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  const maxW = 960;
  let targetW = img.width;
  let targetH = img.height;
  if (targetW > maxW) {
    targetH = Math.round((targetH * maxW) / targetW);
    targetW = maxW;
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image compression unavailable.');
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = 0.78;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > MAX_BANNER_DATA_URL_LENGTH && quality > 0.4) {
    quality -= 0.08;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > MAX_BANNER_DATA_URL_LENGTH) {
    const scale = 0.72;
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.round(targetW * scale);
    smallCanvas.height = Math.round(targetH * scale);
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#09090B';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      result = smallCanvas.toDataURL('image/jpeg', 0.65);
    }
  }
  if (result.length > 420_000) {
    throw new Error('Could not compress banner below storage limit. Please choose a smaller photo.');
  }
  return result;
}

const MAX_AVATAR_DATA_URL_LENGTH = 95_000;

export async function compressAvatarToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP photo.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Photo is too large. Please choose an image under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  // Center-crop to a crisp 256x256 square
  const side = Math.min(img.width, img.height);
  const sx = Math.round((img.width - side) / 2);
  const sy = Math.round((img.height - side) / 2);

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression unavailable.');
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  let quality = 0.82;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > MAX_AVATAR_DATA_URL_LENGTH && quality > 0.4) {
    quality -= 0.08;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > 115_000) {
    throw new Error('Could not compress avatar photo. Please choose another image.');
  }
  return result;
}

