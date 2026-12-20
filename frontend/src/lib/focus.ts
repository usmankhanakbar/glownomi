// Moves focus to the first field marked invalid once React has shown the errors, so keyboard and screen reader users
// land on what needs fixing.
export function focusFirstInvalid(form: HTMLFormElement): void {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
