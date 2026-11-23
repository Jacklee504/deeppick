import { describe, expect, it } from "vitest";
import { withSafetyOptions } from "@/server/db/client";

describe("database connection options", () => {
  it("adds the transaction timeout to a local URI", () => {
    const configured = new URL(withSafetyOptions("postgres://local@localhost/game"));
    expect(configured.searchParams.get("options")).toBe("-c idle_in_transaction_session_timeout=20000");
  });

  it("preserves query parameters on a hosted URI", () => {
    const configured = new URL(withSafetyOptions("postgresql://game@example.test/game?sslmode=require&options=-c%20statement_timeout%3D5000"));
    expect(configured.searchParams.get("sslmode")).toBe("require");
    expect(configured.searchParams.get("options")).toBe("-c statement_timeout=5000 -c idle_in_transaction_session_timeout=20000");
  });

  it("preserves Neon's pooled connection string without adding unsupported startup options", () => {
    const url = "postgresql://game@ep-example-pooler.eu-central-1.aws.neon.tech/game?sslmode=require&channel_binding=require";
    expect(withSafetyOptions(url)).toBe(url);
  });
});
