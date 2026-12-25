import { z } from "zod";

export const RESERVED_SLUGS = new Set([
  "api",
  "app",
  "admin",
  "login",
  "signup",
  "logout",
  "dashboard",
  "settings",
  "assets",
  "static",
  "r",
  "qr",
  "health",
  "favicon.ico",
  "robots.txt",
]);

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export const targetUrlSchema = z
  .string()
  .trim()
  .min(1, "Target URL is required")
  .max(2048, "Target URL must be 2048 characters or fewer")
  .refine(isValidHttpUrl, "Target URL must start with http:// or https://");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/,
    "Slug must be 3-50 characters using lowercase letters, numbers, and hyphens (cannot start or end with a hyphen)",
  )
  .refine((slug) => !RESERVED_SLUGS.has(slug), "This slug is reserved");

export const optionalExpirySchema = z
  .union([
    z.string().trim().min(1).refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Expiration date must be a valid ISO timestamp",
    }),
    z.null(),
  ])
  .optional();

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be 128 characters or fewer"),
  name: z
    .string()
    .trim()
    .max(80, "Name must be 80 characters or fewer")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required").max(128),
});

export const createLinkSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title must be 120 characters or fewer"),
  target_url: targetUrlSchema,
  slug: z
    .union([slugSchema, z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  is_active: z.boolean().optional().default(true),
  expires_at: optionalExpirySchema,
});

export const updateLinkSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(120, "Title must be 120 characters or fewer")
      .optional(),
    target_url: targetUrlSchema.optional(),
    slug: slugSchema.optional(),
    is_active: z.boolean().optional(),
    expires_at: optionalExpirySchema,
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Provide at least one field to update",
  });

export const analyticsRangeSchema = z.enum(["7d", "30d", "90d"]).default("30d");

export const listStatusSchema = z
  .enum(["all", "active", "paused", "expired"])
  .default("all");
