type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** What the toggle controls. Always pass it, because the switch has no text of its own. */
  label?: string;
};

/** The toggle: 42 by 25 pixels with a 19 pixel knob. It takes effect at once, with no save button. */
export function Toggle({ checked, onChange, disabled, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        // The switch is small, so a finger gets a larger area around it.
        "after:absolute after:-inset-x-1 after:-inset-y-2.5",
        "relative inline-flex h-[25px] w-[42px] shrink-0 items-center rounded-pill",
        "transition-colors duration-150 ease-out disabled:opacity-40",
        checked ? "bg-oxblood" : "bg-line-control"
      ].join(" ")}
    >
      <span
        className={[
          "absolute h-[19px] w-[19px] rounded-full bg-cream",
          "transition-transform duration-150 ease-out",
          checked ? "translate-x-[20px]" : "translate-x-[3px]"
        ].join(" ")}
      />
    </button>
  );
}
