import { MongoClient, type Db } from "mongodb";

export const MONGODB_DB_NAME = process.env.MONGODB_DB || "bh12";

const globalForMongo = globalThis as typeof globalThis & {
  _mongoClient?: MongoClient;
  _mongoClientPromise?: Promise<MongoClient>;
};

/**
 * Returns a connected MongoClient, reusing a cached connection across HMR in development.
 */
export async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables.");
  }

  if (!globalForMongo._mongoClientPromise) {
    const client = new MongoClient(uri);
    globalForMongo._mongoClient = client;
    globalForMongo._mongoClientPromise = client.connect().catch((err) => {
      globalForMongo._mongoClient = undefined;
      globalForMongo._mongoClientPromise = undefined;
      throw err;
    });
  }

  return globalForMongo._mongoClientPromise;
}

/**
 * Returns the MongoDB database instance (defaults to "bh12").
 */
export async function getDb(dbName: string = MONGODB_DB_NAME): Promise<Db> {
  const client = await getMongoClient();
  return client.db(dbName);
}

/**
 * Verifies connectivity to the configured MongoDB database with a ping command.
 */
export async function pingDatabase(
  dbName: string = MONGODB_DB_NAME
): Promise<{ ok: boolean; dbName: string }> {
  const db = await getDb(dbName);
  const result = await db.command({ ping: 1 });
  return {
    ok: result.ok === 1,
    dbName: db.databaseName,
  };
}
