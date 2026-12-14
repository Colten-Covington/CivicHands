import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/auth";

// Six digits are easy to enumerate, so use the same salted scrypt as passwords.
function challenge(id: string, email: string, code: string) {
  return JSON.stringify(["email-verification", id, email, code]);
}

export async function issueCode(id: string, email: string) {
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  const hash = await hashPassword(challenge(id, email, code));
  return { code, hash };
}

export async function checkCode(
  id: string,
  email: string,
  input: string,
  stored: string,
) {
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  // Honor already-issued codes only for their original 30-minute lifetime.
  if (/^[a-f0-9]{64}$/.test(stored)) {
    if (!/^[A-F0-9]{16}$/.test(code))
      return { error: "Enter the 16 characters from your email." };
    const legacy = createHash("sha256")
      .update(JSON.stringify([id, email, code]))
      .digest();
    return { matches: timingSafeEqual(legacy, Buffer.from(stored, "hex")) };
  }
  if (!/^\d{6}$/.test(code))
    return { error: "Enter the six digits from your email." };
  return { matches: await verifyPassword(challenge(id, email, code), stored) };
}
