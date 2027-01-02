// Fixed vocabulary only. Never serialize causes, command lines or child streams.
const stages = {
  MANIFEST_FETCH: "exchange",
  MANIFEST_INVALID: "manifest",
  ARTWORK_INVALID: "artwork",
  PREVIEW_BINDING: "authorization",
  CREDENTIAL_MISSING: "credentials",
  BASE64_INVALID: "credentials",
  FILE_ACCESS: "credentials",
  PASSWORD_FORMAT: "credentials",
  STORE_INVALID: "keystore",
  STORE_PASSWORD: "keystore",
  ALIAS_INVALID: "keystore",
  PRIVATE_KEY: "keystore",
  PIN_MISMATCH: "certificate",
  PREFLIGHT_TOOL: "keystore",
  SOURCE_MISMATCH: "source",
  RESOURCES_FAILED: "resources",
  GRADLE_CONFIG: "gradle",
  GRADLE_COMPILE: "gradle",
  GRADLE_TIMEOUT: "gradle",
  APK_SIGN: "signing",
  AAB_SIGN: "signing",
  ARTIFACT_INVALID: "verification",
  PACKAGE_FAILED: "transfer",
  NETWORK_FAILED: "transfer",
  HTTP_REJECTED: "transfer",
  INTEGRITY_REJECTED: "transfer",
  PRIVATE_TRANSFER: "transfer",
  RUNNER_FAILED: "runner",
} as const;
type Code = keyof typeof stages;
export class BuildFailure extends Error {
  constructor(readonly code: Code) {
    super(code);
  }
}
export function diagnostic(error: unknown) {
  const code =
    error instanceof BuildFailure && Object.hasOwn(stages, error.code)
      ? error.code
      : "RUNNER_FAILED";
  return "Android build stage=" + stages[code] + " code=" + code;
}
export async function step<T>(
  code: Code,
  fn: () => Promise<T> | T,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw error instanceof BuildFailure ? error : new BuildFailure(code);
  }
}
export function gradleFailure(error: unknown) {
  const e = error as { stdout?: string; stderr?: string; killed?: boolean };
  const text = String(e?.stderr ?? "") + "\n" + String(e?.stdout ?? "");
  if (e?.killed) return new BuildFailure("GRADLE_TIMEOUT");
  const failedTasks =
    text
      .match(/(?:Execution failed for task|> Task[^\n]*FAILED)[^\n]*/gi)
      ?.join(" ") ?? "";
  if (/sign.*bundle|bundle.*signing/i.test(failedTasks))
    return new BuildFailure("AAB_SIGN");
  if (
    /validateSigning|packageCustomDebug|signCustomDebugApk/i.test(
      failedTasks,
    ) ||
    /SigningConfig|Failed to read key/i.test(text)
  )
    return new BuildFailure("APK_SIGN");
  if (
    /configuring project|evaluating project|build file |settings file |plugin .* was not found|could not initialize|could not start/i.test(
      text,
    )
  )
    return new BuildFailure("GRADLE_CONFIG");
  return new BuildFailure("GRADLE_COMPILE");
}
