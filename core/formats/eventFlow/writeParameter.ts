/**
 * Writes a setting of an actor or of an event of a dialogue.
 */

import { NUMBER_SIZE, PARAMETER, PARAMETER_TYPES, POINTER_SIZE, TRUE } from "./eventFlowLayout.ts";
import type { EventFlowOutput } from "./EventFlowOutput.ts";
import type { EventFlowParameter } from "./eventFlowTypes.ts";

/** Makes the pointer at this place lead to a setting, which is written later. Null: the pointer leads to nothing. */
export function setParameterPointer(output: EventFlowOutput, at: number, parameter: EventFlowParameter | null): void {
  if (parameter === null) {
    output.setPointer(at, 0);
  } else {
    output.setLaterPointer(at, () => writeParameter(output, parameter));
  }
}

/** Writes a setting, and gives its place. */
function writeParameter(output: EventFlowOutput, parameter: EventFlowParameter): number {
  const at = output.startBlock(PARAMETER.size);
  output.bytes.setUint8At(at + PARAMETER.type, PARAMETER_TYPES.indexOf(parameter.type));
  output.bytes.setUint16At(at + PARAMETER.count, countOf(parameter));
  if (parameter.type === "container") {
    const { entries } = parameter;
    const values = output.bytes.reserve(entries.length * POINTER_SIZE);
    output.setLaterPointer(at + PARAMETER.dictionary, () => output.writeDictionary(entries.map(({ name }) => name)));
    entries.forEach(({ value }, index) => setParameterPointer(output, values + index * POINTER_SIZE, value));
  } else {
    output.setPointer(at + PARAMETER.dictionary, 0);
    writeValue(output, parameter);
  }
  return at;
}

function countOf(parameter: EventFlowParameter): number {
  switch (parameter.type) {
    case "container":
      return parameter.entries.length;
    case "intArray":
    case "boolArray":
    case "floatArray":
    case "stringArray":
    case "wstringArray":
      return parameter.value.length;
    default:
      return 1;
  }
}

/** Writes the value of a setting at the end of the file. */
function writeValue(output: EventFlowOutput, parameter: Exclude<EventFlowParameter, { type: "container" }>): void {
  const { bytes } = output;
  const setWholeNumber = (at: number, value: number): void => bytes.setInt32At(at, value);
  const setFloat = (at: number, value: number): void => bytes.setFloat32At(at, value);
  const setBoolean = (at: number, value: boolean): void => bytes.setUint32At(at, value ? TRUE : 0);
  switch (parameter.type) {
    case "argument":
    case "string":
    case "wstring":
      output.writeTextPointers([parameter.value]);
      break;
    case "stringArray":
    case "wstringArray":
      output.writeTextPointers(parameter.value);
      break;
    case "actor":
      output.writeTextPointers([parameter.name, parameter.secondaryName]);
      break;
    case "int":
      writeNumbers(output, [parameter.value], setWholeNumber);
      break;
    case "intArray":
      writeNumbers(output, parameter.value, setWholeNumber);
      break;
    case "float":
      writeNumbers(output, [parameter.value], setFloat);
      break;
    case "floatArray":
      writeNumbers(output, parameter.value, setFloat);
      break;
    case "bool":
      writeNumbers(output, [parameter.value], setBoolean);
      break;
    case "boolArray":
      writeNumbers(output, parameter.value, setBoolean);
      break;
  }
}

function writeNumbers<Value>(output: EventFlowOutput, values: readonly Value[], set: (at: number, value: Value) => void): void {
  const first = output.bytes.reserve(values.length * NUMBER_SIZE);
  values.forEach((value, index) => set(first + index * NUMBER_SIZE, value));
}
