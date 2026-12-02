import type { PluginContext } from "@paperclipai/plugin-sdk";
import { DEFAULT_CONFIG, type CompanyOpsConfig } from "./manifest.js";

export async function getConfig(ctx: PluginContext, companyId: string): Promise<CompanyOpsConfig> {
  const raw = await ctx.config.get(companyId);
  return { ...DEFAULT_CONFIG, ...(raw as Partial<CompanyOpsConfig>) };
}

export function hasSecret(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "secret_ref";
}

export async function resolveSecret(
  ctx: PluginContext,
  value: unknown,
  companyId: string,
  configPath: string,
): Promise<string | null> {
  if (!hasSecret(value)) return null;
  try {
    return await ctx.secrets.resolve(value as Parameters<PluginContext["secrets"]["resolve"]>[0], { companyId, configPath });
  } catch (error) {
    ctx.logger.warn(`Could not resolve secret ${configPath}`, { error: String(error) });
    return null;
  }
}

export function companyScope(companyId: string, stateKey: string) {
  return { scopeKind: "company" as const, scopeId: companyId, stateKey };
}
