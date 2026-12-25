export interface ParsedUserAgent {
  deviceType: "mobile" | "tablet" | "desktop" | "bot" | "unknown";
  browser: string;
  os: string;
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|slackbot|twitterbot|telegrambot|discordbot|linkedinbot|embedly|quora|pinterest|preview|curl|wget|python-requests|go-http-client|headlesschrome/i;

export function parseUserAgent(uaRaw: string | null | undefined): ParsedUserAgent {
  const ua = (uaRaw ?? "").trim();
  if (!ua) {
    return { deviceType: "unknown", browser: "unknown", os: "unknown" };
  }

  const isBot = BOT_PATTERN.test(ua);

  let deviceType: ParsedUserAgent["deviceType"] = "unknown";
  if (isBot) {
    deviceType = "bot";
  } else if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = "tablet";
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    deviceType = "mobile";
  } else if (/windows|macintosh|mac os x|linux|cros/i.test(ua)) {
    deviceType = "desktop";
  }

  let browser = "Other";
  if (isBot) {
    browser = "Bot";
  } else if (/edg\//i.test(ua)) {
    browser = "Edge";
  } else if (/opr\/|opera/i.test(ua)) {
    browser = "Opera";
  } else if (/samsungbrowser/i.test(ua)) {
    browser = "Samsung Internet";
  } else if (/crios|chrome\//i.test(ua)) {
    browser = "Chrome";
  } else if (/fxios|firefox\//i.test(ua)) {
    browser = "Firefox";
  } else if (/safari\//i.test(ua) && !/chrome|crios|android/i.test(ua)) {
    browser = "Safari";
  } else if (/msie|trident/i.test(ua)) {
    browser = "IE";
  }

  let os = "Other";
  if (isBot) {
    os = "Bot";
  } else if (/iphone|ipad|ipod/i.test(ua)) {
    os = "iOS";
  } else if (/android/i.test(ua)) {
    os = "Android";
  } else if (/windows/i.test(ua)) {
    os = "Windows";
  } else if (/cros/i.test(ua)) {
    os = "ChromeOS";
  } else if (/mac os x|macintosh/i.test(ua)) {
    os = "macOS";
  } else if (/linux/i.test(ua)) {
    os = "Linux";
  }

  return { deviceType, browser, os };
}

export function extractReferrerHost(referrerRaw: string | null | undefined): string | null {
  if (!referrerRaw) {
    return null;
  }
  try {
    const parsed = new URL(referrerRaw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.hostname.toLowerCase().slice(0, 255);
  } catch {
    return null;
  }
}
