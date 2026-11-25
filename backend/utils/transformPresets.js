/**
 * Transformation Presets for Media & File Assets
 * Standardized transformations for avatars, receipts, thumbnails, and banners.
 */

const PRESETS = {
  avatar: {
    width: 200,
    height: 200,
    crop: 'thumb',
    gravity: 'face',
    quality: 'auto',
    fetch_format: 'auto',
    description: 'Square 200x200 cropped around the face, optimized for user profiles',
  },
  receipt: {
    width: 1200,
    height: 1600,
    crop: 'limit',
    quality: 'auto:good',
    fetch_format: 'auto',
    description: 'A4 aspect ratio limit-scaled for fee payment receipts and vouchers',
  },
  thumbnail: {
    width: 400,
    height: 300,
    crop: 'fill',
    quality: 'auto',
    fetch_format: 'auto',
    description: '4:3 aspect ratio card thumbnail',
  },
  banner: {
    width: 1200,
    height: 400,
    crop: 'fill',
    quality: 'auto',
    fetch_format: 'auto',
    description: '3:1 wide institution or course header banner',
  },
};

/**
 * Get preset transformation parameters by name
 * @param {string} presetName
 * @returns {object|null}
 */
const getPreset = (presetName) => {
  if (!presetName) return null;
  return PRESETS[presetName.toLowerCase()] || null;
};

/**
 * Get all available preset names and descriptions
 */
const getAllPresets = () => {
  return Object.keys(PRESETS).map((key) => ({
    name: key,
    ...PRESETS[key],
  }));
};

/**
 * Convert preset parameters to Cloudinary transformation array
 * @param {string|object} preset
 * @returns {Array<object>}
 */
const toCloudinaryTransformation = (preset) => {
  const config = typeof preset === 'string' ? getPreset(preset) : preset;
  if (!config) return [];

  const transform = {};
  if (config.width) transform.width = config.width;
  if (config.height) transform.height = config.height;
  if (config.crop) transform.crop = config.crop;
  if (config.gravity) transform.gravity = config.gravity;
  if (config.quality) transform.quality = config.quality;
  if (config.fetch_format) transform.fetch_format = config.fetch_format;

  return [transform];
};

/**
 * Apply preset transformation to an existing Cloudinary URL
 * @param {string} url - Original Cloudinary image URL
 * @param {string} presetName - Name of preset
 * @returns {string} - Transformed URL
 */
const applyPresetToUrl = (url, presetName) => {
  if (!url || typeof url !== 'string') return url;
  const preset = getPreset(presetName);
  if (!preset || !url.includes('cloudinary.com')) return url;

  const parts = [];
  if (preset.crop) parts.push(`c_${preset.crop}`);
  if (preset.width) parts.push(`w_${preset.width}`);
  if (preset.height) parts.push(`h_${preset.height}`);
  if (preset.gravity) parts.push(`g_${preset.gravity}`);
  if (preset.quality) parts.push(`q_${preset.quality}`);
  if (preset.fetch_format) parts.push(`f_${preset.fetch_format}`);

  const transformStr = parts.join(',');
  return url.replace('/upload/', `/upload/${transformStr}/`);
};

module.exports = {
  PRESETS,
  getPreset,
  getAllPresets,
  toCloudinaryTransformation,
  applyPresetToUrl,
};
