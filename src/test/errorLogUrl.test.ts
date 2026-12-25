import { describe, it, expect } from "vitest";
import { safePageUrl } from "@/lib/errorLog";

describe("safePageUrl", () => {
  it("drops query, hash and share tokens", () => {
    expect(safePageUrl({ origin: "https://x.com", pathname: "/executive/recruitment/abc123" })).toBe("https://x.com/executive/recruitment/:token");
    expect(safePageUrl({ origin: "https://x.com", pathname: "/talent-exchange/consent/tok" })).toBe("https://x.com/talent-exchange/consent/:token");
    expect(safePageUrl({ origin: "https://x.com", pathname: "/jobs/42" })).toBe("https://x.com/jobs/42");
  });
});
