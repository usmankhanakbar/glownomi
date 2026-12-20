// Form rules for the demo account, contact and admin forms. Nothing here checks a real account or address.

export type Errors<K extends string> = Partial<Record<K, string>>;
export type Strength = { score: number; label: "" | "Weak" | "Fair" | "Strong"; missing: string[] };

export const EMAIL_ERROR = "Enter an email address like name@example.com.";
export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

// Feedback rules from the reference prototype. They describe a demo password, not a security standard.
export const PASSWORD_RULES = [
  { label: "At least 12 characters", met: (p: string) => p.length >= 12 },
  { label: "A letter", met: (p: string) => /[a-z]/i.test(p) },
  { label: "A number", met: (p: string) => /\d/.test(p) },
  { label: "A symbol, such as ! or #", met: (p: string) => /[^a-z0-9\s]/i.test(p) },
] as const;

export function passwordStrength(password: string): Strength {
  const missing = PASSWORD_RULES.filter((rule) => !rule.met(password)).map((rule) => rule.label);
  const score = PASSWORD_RULES.length - missing.length;
  const label = password === "" ? "" : missing.length === 0 ? "Strong" : score >= 3 ? "Fair" : "Weak";
  return { score, label, missing };
}

export function signInErrors(email: string, password: string): Errors<"email" | "password"> {
  return { ...(isEmail(email) ? {} : { email: EMAIL_ERROR }), ...(password ? {} : { password: "Enter your password." }) };
}

export function newPasswordErrors(password: string, confirm: string): Errors<"password" | "confirm"> {
  const { missing } = passwordStrength(password);
  return {
    ...(missing.length > 0 ? { password: `Your password still needs: ${missing.join(", ").toLowerCase()}.` } : {}),
    ...(confirm === password ? {} : { confirm: "The two passwords don’t match." }),
  };
}

export function signUpErrors(name: string, email: string, password: string, confirm: string): Errors<"name" | "email" | "password" | "confirm"> {
  return {
    ...(name.trim() ? {} : { name: "Enter a name. A made-up one is fine." }),
    ...(isEmail(email) ? {} : { email: EMAIL_ERROR }),
    ...newPasswordErrors(password, confirm),
  };
}

// The reset preview sends no email, so the code is fixed and shown on screen.
export const RESET_DEMO_CODE = "123456";

export function resetErrors(code: string, password: string, confirm: string): Errors<"code" | "password" | "confirm"> {
  return {
    ...(code.trim() === RESET_DEMO_CODE ? {} : { code: `That code doesn’t match. In this preview the code is ${RESET_DEMO_CODE}.` }),
    ...newPasswordErrors(password, confirm),
  };
}

export const CONTACT_TOPICS = ["General question", "Product information", "Accessibility", "Partnerships", "Something else"] as const;
export const MESSAGE_LENGTH = { min: 20, max: 1000 } as const;
export type ContactInput = { name: string; email: string; topic: string; message: string };

export function contactErrors({ name, email, topic, message }: ContactInput): Errors<keyof ContactInput> {
  const length = message.trim().length;
  const messageError =
    length < MESSAGE_LENGTH.min
      ? `Write at least ${MESSAGE_LENGTH.min} characters (${length} so far).`
      : length > MESSAGE_LENGTH.max
        ? `Keep your message to ${MESSAGE_LENGTH.max.toLocaleString("en-US")} characters.`
        : undefined;
  return {
    ...(name.trim() ? {} : { name: "Enter your name." }),
    ...(isEmail(email) ? {} : { email: EMAIL_ERROR }),
    ...((CONTACT_TOPICS as readonly string[]).includes(topic) ? {} : { topic: "Choose a topic." }),
    ...(messageError ? { message: messageError } : {}),
  };
}
