import { isRecord, isHexColor, validateFields } from './validation.js';

export const SUPERMARKET_SIGNS_ID = 'supermarket-signs';
export const supermarketSignOrder = ['conad', 'sisa', 'lidl', 'deco', 'ard', 'eurospin', 'famila', 'penny',
  'todis', 'paghi-poco', 'coop', 'prezzemolo-vitale', 'md', 'crai', 'despar', 'sigma'];

export function validateSupermarketSigns(definition, fail) {
  const { generator, brands } = definition;
  validateFields(definition, ['id', 'category', 'schemaVersion', 'generator', 'dependencies', 'brands'], 'definition', fail);
  if (generator !== SUPERMARKET_SIGNS_ID) fail('generator', 'expected supermarket-signs');
  if (!Array.isArray(brands) || brands.length !== supermarketSignOrder.length) fail('brands', 'expected the supermarket atlas slots');
  for (const [index, brand] of brands.entries()) {
    const field = 'brands.' + index;
    if (!isRecord(brand)) fail(field, 'expected a supermarket sign');
    validateFields(brand, ['id', 'real', 'name', 'slogan', 'match', 'band', 'trim'], field, fail);
    if (brand.id !== supermarketSignOrder[index]) fail(field + '.id', 'unexpected supermarket atlas slot');
    for (const key of ['real', 'name', 'slogan', 'match']) {
      if (typeof brand[key] !== 'string' || !brand[key].length) fail(field + '.' + key, 'expected text');
    }
    if (!isHexColor(brand.band) || !isHexColor(brand.trim)) fail(field, 'expected hex colors for band and trim');
    try { new RegExp(brand.match, 'i'); }
    catch { fail(field + '.match', 'invalid shop name pattern'); }
  }
}
