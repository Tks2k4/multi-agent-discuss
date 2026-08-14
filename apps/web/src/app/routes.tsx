export type AppView = "list" | "create" | "room"

export const routes = {
  list: "list",
  create: "create",
  room: "room"
} as const
