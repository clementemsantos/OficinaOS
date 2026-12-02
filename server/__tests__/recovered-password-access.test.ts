import { describe, expect, it } from "vitest";
import { buildPasswordResetEmail } from "../lib/email";
import { buildPasswordResetLink, localeFromRequest } from "../lib/reset-link";

const app = "http://100.88.163.82:4002";
const pages = [app, "http://192.168.0.2:4002"];
function link(callback: string) {
  return `https://api.example.test/api/auth/reset-password/token123?callbackURL=${encodeURIComponent(callback)}`;
}
describe("recovered 1.0.22 password links", () => {
  it("keeps approved LAN origins while targeting the SPA, not the auth API", () => {
    expect(
      buildPasswordResetLink(
        link("http://192.168.0.2:4002/reset-password"),
        app,
        pages
      )
    ).toBe("http://192.168.0.2:4002/reset-password?token=token123");
  });
  it.each([
    "https://evil.example/reset-password",
    "https://api.example.test/reset-password",
    "http://192.168.0.2:4002.evil.example/reset-password",
  ])("does not send reset tokens to an unapproved callback: %s", (callback) => {
    expect(buildPasswordResetLink(link(callback), app, pages)).toBe(
      `${app}/reset-password?token=token123`
    );
  });
  it("falls back to the invalid-token page for malformed input", () => {
    expect(buildPasswordResetLink("bad url", app, pages)).toBe(
      `${app}/reset-password?token=`
    );
  });
  it("uses supported request languages with a Portuguese fallback", () => {
    expect(
      localeFromRequest(
        new Request(app, { headers: { "accept-language": "en-GB,en;q=0.9" } })
      )
    ).toBe("en");
    expect(
      localeFromRequest(
        new Request(app, { headers: { "accept-language": "de-DE" } })
      )
    ).toBe("pt");
    expect(localeFromRequest(undefined)).toBe("pt");
  });
  it("escapes reset links inside email markup and retains the plain-text URL", () => {
    const url = `${app}/reset-password?token=test&x="<sample>`;
    const copy = buildPasswordResetEmail(url, "pt");
    expect(copy.subject).toContain("OficinaOS");
    expect(copy.html).not.toContain('x="<sample>');
    expect(copy.html).toContain("&amp;x=&quot;&lt;sample&gt;");
    expect(copy.text).toContain(url);
  });
});
