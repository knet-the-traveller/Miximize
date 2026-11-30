import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

// When building or executing without a database URL, export a proxy that gives a clear message
export const db = connectionString
  ? drizzle(neon(connectionString), { schema })
  : (new Proxy(
      {},
      {
        get() {
          throw new Error(
            "DATABASE_URL is not set. Please set DATABASE_URL in your .env.local file to connect to Neon PostgreSQL."
          );
        },
      }
    ) as ReturnType<typeof drizzle<typeof schema>>);

export * from "./schema";
