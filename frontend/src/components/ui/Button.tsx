import type { ComponentProps } from "react";
import styles from "./Button.module.css";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "danger";
};

export function Button({ variant = "primary", type = "button", className, onClick, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={[styles.button, styles[variant], className].filter(Boolean).join(" ")}
      onClick={(event) => {
        event.currentTarget.focus(); // Safari doesn't focus a clicked button, so a dialog it opens couldn't return focus to it
        onClick?.(event);
      }}
      {...props}
    />
  );
}
