"use client";

import { OtpCard } from "@/components/site/otp-card";
import { confirmEmailCode, confirmPhoneCode, requestEmailCode, requestPhoneCode } from "./actions";

type Props = {
  kind: "email" | "phone";
  /** customer_phones.id for phones. */
  phoneId?: string;
  title: string;
  target: string;
  verified: boolean;
  /** Provider configured on the server. */
  available: boolean;
  /** Send the first code as soon as the card mounts. */
  autoSend?: boolean;
};

/** Verifies the signed-in customer's own email or phone (targets are read on the server). */
export function VerifyCard({ kind, phoneId, ...rest }: Props) {
  return (
    <OtpCard
      kind={kind}
      {...rest}
      onSend={(via) => (kind === "email" ? requestEmailCode() : requestPhoneCode(phoneId, via))}
      onVerify={(code) => (kind === "email" ? confirmEmailCode(code) : confirmPhoneCode(phoneId, code))}
    />
  );
}
