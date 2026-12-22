export function shouldDeleteSelection(
  event: Pick<
    KeyboardEvent,
    | "key"
    | "defaultPrevented"
    | "isComposing"
    | "ctrlKey"
    | "metaKey"
    | "altKey"
  >,
  target: EventTarget | null,
): boolean {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    !["Delete", "Backspace"].includes(event.key)
  )
    return false;
  if (target && "closest" in target && typeof target.closest === "function") {
    if (
      target.closest(
        'input,textarea,select,button,a,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="spinbutton"],[role="slider"],[role="listbox"],[role="tree"],[role="grid"]',
      )
    )
      return false;
  }
  return true;
}
