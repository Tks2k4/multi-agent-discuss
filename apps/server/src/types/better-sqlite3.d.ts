declare module "better-sqlite3" {
  class Database {
    constructor(filename: string)
    pragma(source: string): unknown
    exec(source: string): this
    prepare(source: string): Database.Statement
    transaction<T>(fn: () => T): () => T
    close(): void
  }

  namespace Database {
    type Database = InstanceType<typeof Database>

    interface Statement {
      run(...params: unknown[]): unknown
      all(...params: unknown[]): unknown[]
      get(...params: unknown[]): unknown
    }
  }

  export = Database
}
