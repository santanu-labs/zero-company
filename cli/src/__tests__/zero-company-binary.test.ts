import { describe, expect, it } from "vitest";
import { isPcBinary, isZeroCompanyBinary } from "../commands/board/client.js";

describe("zero-company binary name", () => {
  it("detects the zero-company bin and leaves the others alone", () => {
    expect(isZeroCompanyBinary(["node", "/usr/local/bin/zero-company"])).toBe(true);
    expect(isZeroCompanyBinary(["node", "/app/cli/dist/zero-company.js"])).toBe(true);
    expect(isZeroCompanyBinary(["node", "/usr/local/bin/paperclipai"])).toBe(false);
    expect(isZeroCompanyBinary(["node"])).toBe(false);
    expect(isPcBinary(["node", "/usr/local/bin/zero-company"])).toBe(false);
  });
});
