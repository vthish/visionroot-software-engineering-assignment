import { Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";

export function PasswordField({
  register,
  confirm = false,
}: {
  register: boolean;
  confirm?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = confirm ? "confirm" : "password";
  const hint = register && !confirm;
  return (
    <div className="secret">
      <label htmlFor={id}>{confirm ? "Confirm password" : "Password"}</label>
      <div className="secret-input">
        <input
          ref={input}
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          required
          minLength={15}
          maxLength={128}
          autoComplete={register ? "new-password" : "current-password"}
          aria-describedby={hint ? "password-help" : undefined}
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={`${visible ? "Hide" : "Show"} ${confirm ? "confirmation password" : "password"}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setVisible((v) => !v);
            input.current?.focus({ preventScroll: true });
          }}
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </button>
      </div>
      {hint && <span id="password-help">Use 15 to 128 characters.</span>}
    </div>
  );
}
