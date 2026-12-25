"use client";

import CodeMirror from "@uiw/react-codemirror";
import { yaml } from "@codemirror/lang-yaml";
import { oneDark } from "@codemirror/theme-one-dark";

// CodeMirror reconfigures itself whenever these change identity.
const EXTENSIONS = [yaml()];
const BASIC_SETUP = {
  lineNumbers: true,
  foldGutter: true,
  syntaxHighlighting: true,
  bracketMatching: true,
  autocompletion: false,
};

interface YamlEditorProps {
  value: string;
  /** Pass a stable function: a new one makes CodeMirror reconfigure. */
  onChange: (value: string) => void;
  readOnly?: boolean;
  height?: string;
}

export function YamlEditor({
  value,
  onChange,
  readOnly = false,
  height = "400px",
}: YamlEditorProps) {
  return (
    <div className="overflow-hidden rounded-md border">
      <CodeMirror
        value={value}
        height={height}
        theme={oneDark}
        extensions={EXTENSIONS}
        onChange={onChange}
        readOnly={readOnly}
        basicSetup={BASIC_SETUP}
      />
    </div>
  );
}
