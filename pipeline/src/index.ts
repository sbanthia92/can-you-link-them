import { ENGINE_VERSION } from "@cylt/engine";

/** Pipeline entry point. Data steps are added in M1 and M2. */
export function pipelineInfo(): string {
  return `pipeline using engine ${ENGINE_VERSION}`;
}
