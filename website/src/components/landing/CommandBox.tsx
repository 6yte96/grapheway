import { CopyButton } from "./CopyButton";

type CommandBoxProps = {
  command: string;
  hint?: string;
  label?: string;
  id?: string;
  className?: string;
};

export function CommandBox({
  command,
  hint,
  label = "Copy install command",
  id,
  className = "",
}: CommandBoxProps) {
  return (
    <div className={`gw-cmd ${className}`.trim()} id={id}>
      <div className="gw-cmd__bar">
        <span className="gw-cmd__prompt" aria-hidden="true">
          $
        </span>
        <code className="gw-cmd__code" tabIndex={0}>
          {command}
        </code>
        <CopyButton
          value={command}
          label="Copy"
          copiedLabel="Copied"
          ariaLabel={label}
          variant="accent"
          className="gw-cmd__copy"
        />
      </div>
      {hint ? <p className="gw-cmd__hint">{hint}</p> : null}
    </div>
  );
}
