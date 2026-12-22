import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';

let server;

/** Starts an isolated in-memory MongoDB, so tests never touch a real database. */
export async function setupTestDatabase() {
  server = await MongoMemoryServer.create();
  await connectDatabase(server.getUri('country_restapi_test'));
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
}

export async function clearTestDatabase() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function teardownTestDatabase() {
  await disconnectDatabase();
  await server?.stop();
}
