import type { AppDatabase } from "./connection.js"
import { schemaSql } from "./schema.js"

export function migrate(db: AppDatabase): void {
  db.exec(schemaSql)
}
