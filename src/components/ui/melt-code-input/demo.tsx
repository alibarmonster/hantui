"use client";

import { useState } from "react";
import { MeltCodeInput, type MeltCodeState } from "@/components/ui/melt-code-input/melt-code-input";

const RIGHT_CODE = "274916";

/** Stands in for a server: answers after a moment, and only one code is right. */
const verify = (code: string) => new Promise<boolean>((resolve) => window.setTimeout(() => resolve(code === RIGHT_CODE), 1400));

/** Six digits that melt together: type them, paste "274 916" or get it wrong to see the beads. */
export function Default() {
  const [round, setRound] = useState(0);
  const [state, setState] = useState<MeltCodeState>("idle");
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <MeltCodeInput
        key={round}
        label="Your door code"
        onComplete={verify}
        onStateChange={setState}
        help={{ idle: "We texted six digits to 555-0142.", checking: "Trying the lock.", verified: "The door is open." }}
      />
      <div className="flex min-h-11 items-center justify-between gap-3 px-1 text-[13px] text-muted-foreground">
        <p>Demo: the code is 274916. Every other code is wrong.</p>
        {state === "verified" ? (
          <button
            type="button"
            onClick={() => {
              setRound((n) => n + 1);
              setState("idle");
            }}
            className="h-9 shrink-0 cursor-pointer rounded-full border px-3.5 font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
          >
            Start over
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** A code sent by email, with a countdown before a new one can be asked for. */
export function WithResend() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <MeltCodeInput
        label="Check your email"
        help="We sent it to mira@example.com."
        verifiedText="Signed in"
        pasteButton={false}
        resend={{ after: 30, onResend: () => undefined }}
        onComplete={verify}
      />
      <p className="px-1 text-[13px] text-muted-foreground">Demo: the code is 274916, and no email is sent.</p>
    </div>
  );
}
