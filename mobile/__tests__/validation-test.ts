import { formatCedis } from "@/lib/format";
import { isPaystackUrl, isValidReference, passwordProblem } from "@/lib/validation";

describe("isPaystackUrl", () => {
  it("only allows Paystack's own HTTPS pages", () => {
    expect(isPaystackUrl("https://checkout.paystack.com/abc123")).toBe(true);
    expect(isPaystackUrl("https://paystack.com/pay/x")).toBe(true);
    expect(isPaystackUrl("http://checkout.paystack.com/abc")).toBe(false);
    expect(isPaystackUrl("https://paystack.com.evil.example/abc")).toBe(false);
    expect(isPaystackUrl("https://evilpaystack.com/abc")).toBe(false);
    expect(isPaystackUrl("https://checkout.paystack.com@evil.example/")).toBe(false);
    expect(isPaystackUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("payment references", () => {
  it("accepts server references and rejects anything else", () => {
    expect(isValidReference("NS261203-374253-ba4443ca")).toBe(true);
    expect(isValidReference("../../admin")).toBe(false);
    expect(isValidReference("abc")).toBe(false);
    expect(isValidReference(undefined)).toBe(false);
  });
});

describe("passwordProblem", () => {
  it("matches the server's password rule", () => {
    expect(passwordProblem("short1")).toMatch(/10 characters/);
    expect(passwordProblem("onlyletterspassword")).toMatch(/numbers or symbols/);
    expect(passwordProblem("Sup3r-secure-pass")).toBeNull();
  });
});

describe("formatCedis", () => {
  it("formats pesewas as cedis", () => {
    expect(formatCedis(7000)).toBe("GH₵70.00");
    expect(formatCedis(123456)).toBe("GH₵1,234.56");
  });
});
