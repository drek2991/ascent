import type {
  AutomationErrorCode,
  AutomationProtocolError,
} from "@ascent/shared";

const CONTROLLED_AUTOMATION_ERROR = Symbol("controlledAutomationError");

type ControlledAutomationError = AutomationProtocolError & {
  readonly [CONTROLLED_AUTOMATION_ERROR]: true;
};

export function controlledAutomationError(
  code: AutomationErrorCode,
  message: string,
): ControlledAutomationError {
  const error = { code, message } as ControlledAutomationError;
  Object.defineProperty(error, CONTROLLED_AUTOMATION_ERROR, {
    value: true,
    enumerable: false,
    configurable: false,
    writable: false,
  });
  return error;
}

export function isControlledAutomationError(
  value: unknown,
): value is ControlledAutomationError {
  return (
    typeof value === "object" &&
    value !== null &&
    CONTROLLED_AUTOMATION_ERROR in value &&
    value[CONTROLLED_AUTOMATION_ERROR] === true
  );
}
