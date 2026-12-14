"use client";
import { useActionState, useState } from "react";
import { prepareVerification } from "@/app/actions/verification";

export function VerificationDraft({ userId }: { userId: string }) {
  const [draft, action, pending] = useActionState(prepareVerification, null);
  const [hidden, setHidden] = useState(false);
  return <form action={action} onSubmit={() => setHidden(false)} className="action-form">
    <input type="hidden" name="userId" value={userId} />
    <button className="secondary-button" disabled={pending}>{pending ? "Preparing…" : "Prepare verification email"}</button>
    {!hidden && draft && <p role="status">{draft.message}</p>}
    {!hidden && draft?.email && draft.body && <>
      <a className="text-link" href={`mailto:${encodeURIComponent(draft.email).replace("%40", "@")}?subject=CivicHands%20verification%20code&body=${encodeURIComponent(draft.body)}`}>Open email draft</a>
      <details><summary>Copy message instead</summary>
        <label>Send to {draft.email}<textarea readOnly value={draft.body} rows={7}/></label>
      </details>
      <button type="button" className="text-link" onClick={() => setHidden(true)}>Hide draft</button>
    </>}
  </form>;
}
