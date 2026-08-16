/**
 * Barrel for all Mongoose models.
 *
 * Importing from here (rather than the individual files) guarantees every model
 * is registered before any `.populate()` runs — Mongoose resolves `ref` strings
 * lazily and throws `MissingSchemaError` if the referenced model was never
 * imported in that process.
 */
export * from './auth.models';
export * from './academic.models';
export * from './attendance.models';
export * from './test.models';
