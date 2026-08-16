import mongoose, { type Mongoose } from 'mongoose';

/**
 * Cached Mongoose connection.
 *
 * Two hazards this solves:
 *  1. Next.js dev hot-reload re-evaluates modules — without a cache we'd open a
 *     new pool on every edit.
 *  2. Serverless (Vercel) reuses warm lambdas — we cache the *promise*, not just
 *     the resolved connection, so concurrent invocations during a cold start
 *     share one in-flight connect instead of each opening their own pool.
 */
interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
}

declare global {
  var __scaMongoose: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__scaMongoose ?? {
  conn: null,
  promise: null,
};
globalThis.__scaMongoose = cached;

export async function connectDB(): Promise<Mongoose> {
  if (cached.conn) return cached.conn;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');

  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || 'smart_curriculum',
      // Fail fast rather than hanging a request for 30s on a bad network.
      serverSelectionTimeoutMS: 10_000,
      maxPoolSize: 10,
      // Mongoose buffers ops while connecting; in serverless that hides real
      // connection failures behind a timeout, so we surface them immediately.
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    // Clear the rejected promise so the next request retries instead of
    // replaying the same failure forever.
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

export default connectDB;
