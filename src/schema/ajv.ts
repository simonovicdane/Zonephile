import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import surfaceSchema from '../../schemas/surface.schema.json';
import engineSchema from '../../schemas/engine.schema.json';

const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => Ajv2020;

export const SURFACE_SCHEMA_ID = surfaceSchema.$id;
export const ENGINE_SCHEMA_ID = engineSchema.$id;
export const RESOLVED_CONTROL_REF = `${SURFACE_SCHEMA_ID}#/$defs/resolvedControl`;

/**
 * One Ajv instance with both schemas registered. strictRequired/strictTypes are
 * off because the schemas use if/then and allOf composition, where a `required`
 * name is declared in a sibling subschema.
 */
export function createAjv(): Ajv2020 {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictRequired: false,
    strictTypes: false,
  });
  addFormats(ajv);
  // Annotation for json-schema-to-typescript; no validation meaning.
  ajv.addKeyword({ keyword: 'tsType', schemaType: 'string' });
  ajv.addSchema(surfaceSchema);
  ajv.addSchema(engineSchema);
  return ajv;
}
