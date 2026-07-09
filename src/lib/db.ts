import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "@/storage/database/schema";

const sqlite = new Database(process.env.DATABASE_PATH || "data/zaep.db");

export const db = drizzle(sqlite, { schema });