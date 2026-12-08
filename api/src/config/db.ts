import { MongoClient } from 'mongodb';
import 'dotenv/config';
import { admin } from 'better-auth/plugins/admin';

export const client = new MongoClient(
  `mongodb://${process.env.DB_USER}:${process.env.DB_PASS}@ac-nbsuiui-shard-00-00.1eul2tk.mongodb.net:27017,ac-nbsuiui-shard-00-01.1eul2tk.mongodb.net:27017,ac-nbsuiui-shard-00-02.1eul2tk.mongodb.net:27017/?ssl=true&replicaSet=atlas-22ujl6-shard-0&authSource=admin`,
  {
    tls: true,
    tlsAllowInvalidCertificates: true,
  },
);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log('You successfully connected to MongoDB!');
    return client;
  } catch (err) {
    console.error('Failed to connect to MongoDB');
    console.dir(err);
    throw err;
  }
}

export const db = client.db('railwayDB');

// Call this only when your application terminates
export async function disconnectFromMongoDB() {
  await client.close();
}
