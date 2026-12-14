"use client";
import { COMMUNITY } from "@/lib/community";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { CheckCircle2, Crosshair, MapPin, ShieldAlert, X } from "lucide-react";
import { createNeed } from "@/app/actions/needs";
import {
  REPORT_CATEGORIES,
  pilotCategory,
  isReportCategory,
} from "@/lib/report-categories";

export type Pin = { latitude: number; longitude: number };
export type Draft = {
  category: string;
  pin: Pin | null;
  area: string;
  step: 1 | 2;
  warning?: string;
};
const draftKey = "civichands-report";
const next = encodeURIComponent("/?resumeReport=1#explore");

export function takeDraft(): Draft {
  try {
    const saved = sessionStorage.getItem(draftKey);
    sessionStorage.removeItem(draftKey);
    if (saved) {
      const { category, pin, area, expires } = JSON.parse(saved);
      if (
        typeof expires === "number" &&
        expires > Date.now() &&
        isReportCategory(category) &&
        typeof area === "string" &&
        area.length <= 160 &&
        (pin === null ||
          (Number.isFinite(pin.latitude) &&
            Math.abs(pin.latitude) <= 90 &&
            Number.isFinite(pin.longitude) &&
            Math.abs(pin.longitude) <= 180))
      ) {
        return { category, pin, area, step: 2 };
      }
    }
  } catch {
    /* Fall back to a fresh form when storage is blocked. */
  }
  return {
    category: "neighborhood_cleanup",
    pin: null,
    area: "",
    step: 1,
    warning:
      "We couldn’t restore this draft. Choose the location and category again.",
  };
}

export function ReportSheet({
  draft,
  signedIn,
  privateEnabled,
  demo,
  close,
  pickPoint,
  picking,
  changePin,
}: {
  draft: Draft;
  signedIn: boolean;
  privateEnabled: boolean;
  demo: boolean;
  close: () => void;
  pickPoint: () => void;
  picking: boolean;
  changePin: (pin: Pin | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pin } = draft;
  const [area, setArea] = useState(draft.area);
  const [step, setStep] = useState(draft.step);
  const [category, setCategory] = useState(draft.category);
  const [receipt, setReceipt] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const sheet = dialog.current!;
    if (picking) return;
    sheet.showModal();
    return () => sheet.close();
  }, [picking]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    dialog.current?.scrollTo(0, 0);
  }, [step, receipt, picking]);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);

  const selectedCategory =
    REPORT_CATEGORIES.find((item) => item.id === category) ??
    REPORT_CATEGORIES[0];
  const jumpStart = category === "jump_start";
  const petReport = category === "lost_pet" || category === "found_pet";
  const externalReferral = category === "tow_referral";
  const privateRequest = selectedCategory.kind === "neighbor_help";
  function requestLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not provide device location. You can continue with a landmark or address.",
      );
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        changePin({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationBusy(false);
      },
      () => {
        setLocationError(
          "Location permission was unavailable. You can tap the map or enter a landmark instead.",
        );
        setLocationBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1) {
      if (!locationBusy) setStep(2);
      return;
    }
    if (privateGate || serviceGate || state === "saving") return;
    setState("saving");
    setError("");
    const form = new FormData(event.currentTarget),
      values = Object.fromEntries(form) as Record<string, unknown>;
    if (values.latitude === "") values.latitude = undefined;
    if (values.longitude === "") values.longitude = undefined;
    try {
      const res = await createNeed(values);
      setState(res.ok ? "saved" : "error");
      setError(res.message);
      if (res.ok) setReceipt(res.id ?? "");
    } catch {
      setState("error");
      setError(
        "We couldn’t confirm submission. Check your reports before trying again.",
      );
    }
  }
  function saveDraftAndResume() {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          category,
          pin,
          area,
          expires: Date.now() + 15 * 60 * 1000,
        }),
      );
    } catch {
      // The return URL opens a fresh form and explains that this draft was unavailable.
    }
  }
  const privateGate =
    privateRequest && !signedIn ? (
      <section className="notice">
        <strong>Sign in for neighbor help</strong>
        <p>
          Choose who can see your directions. We can restore your category,
          general area and optional pin in this tab for up to 15 minutes. Add
          private directions after signing in.
        </p>
        <div className="button-row">
          <Link
            className="primary-button"
            href={"/signin?next=" + next}
            onClick={saveDraftAndResume}
          >
            Sign in
          </Link>
          <Link
            className="secondary-button"
            href={"/signup?next=" + next}
            onClick={saveDraftAndResume}
          >
            Create account
          </Link>
        </div>
      </section>
    ) : null;
  const kind = selectedCategory.kind;
  const safetyNotice =
    kind === "city_hazard" ? (
      <div className="safety-note">
        <ShieldAlert />
        <span>
          For immediate danger, call 911 or the responsible utility. CivicHands
          reports do not dispatch emergency crews. Stay clear of traffic, downed
          wires, gas leaks, floodwater, and unstable structures.
        </span>
      </div>
    ) : null;
  const serviceGate = externalReferral ? (
    <section className="notice">
      <strong>Use a professional roadside provider</strong>
      <p>
        CivicHands does not dispatch tow trucks. Contact your
        roadside-assistance provider and confirm the company, operator, and
        truck permit fit the service you need. If the vehicle is in immediate
        danger in traffic, call <a href="tel:911">911</a>. Review{" "}
        <a
          href="https://www.tdlr.texas.gov/towing/"
          target="_blank"
          rel="noreferrer"
        >
          Texas TDLR towing licenses and consumer information
        </a>
        .
      </p>
    </section>
  ) : null;
  const petNotice = petReport ? (
    <div className="notice">
      <strong>
        {category === "lost_pet" ? "Lost pet" : "Found pet"} safety
      </strong>
      <p>
        Share a general description and approximate area only. Keep one
        identifying detail and exact holding location private. Do not post phone
        numbers, home addresses, or chip numbers. Do not approach an aggressive,
        injured, or wild animal; contact animal control or a veterinarian.
      </p>
    </div>
  ) : null;
  const done = state === "saved";
  return (
    <dialog
      ref={dialog}
      className="report-sheet"
      aria-labelledby="report-title"
      onCancel={(e) => {
        e.preventDefault();
        if (state !== "saving") close();
      }}
    >
      <button
        type="button"
        className="sheet-close"
        disabled={state === "saving"}
        onClick={close}
        aria-label="Close"
      >
        <X />
      </button>
      {!done && !demo && <div className="sheet-step">Step {step} of 2</div>}
      <h2 ref={heading} tabIndex={-1} id="report-title">
        {demo
          ? "Sample mode"
          : done
            ? "Submitted for review"
            : step === 1
              ? "Where is the need?"
              : "What kind of help is needed?"}
      </h2>
      {demo ? (
        <p>Reporting is unavailable on this sample board.</p>
      ) : done ? (
        <div className="receipt" role="status">
          <CheckCircle2 />
          <p>
            A moderator will review your report before it appears on the board.
          </p>
          <p>
            {privateRequest
              ? petReport
                ? "Members can send private notes after approval. Your exact location stays private."
                : "After approval, vetted helpers can offer. You choose a helper before they see your directions."
              : kind === "city_hazard"
                ? "This is for trained crews. CivicHands does not send a service request to the city. Contact the city directly for service."
                : "Once approved, a signed-in neighbor can claim the cleanup and mark it complete."}
          </p>
          {signedIn && receipt ? (
            <Link className="primary-button" href={"/needs/" + receipt}>
              View my report
            </Link>
          ) : (
            <p>
              Check the community board for updates after approval. Anonymous
              reports have no private tracking page.
            </p>
          )}
          <button type="button" className="secondary-button" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          {step === 1 && (
            <>
              {draft.warning && (
                <p role="alert" className="form-error">
                  {draft.warning}
                </p>
              )}
              <p className="sheet-help">
                No pin or device permission needed.{" "}
                {privateEnabled
                  ? "You can add private directions later for neighbor help."
                  : "Report a cleanup or city issue in a public space. Private requests are paused."}
              </p>
              <label>
                General area (optional, public)
                <input
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  maxLength={160}
                  placeholder="Neighborhood or public landmark"
                />
              </label>
              <p className="sheet-help">
                Leave out home addresses, names and contact details.
              </p>
              <div className="location-tools">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={requestLocation}
                  disabled={locationBusy}
                >
                  <Crosshair size={16} />
                  {locationBusy ? "Locating…" : "Use my device location"}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={locationBusy}
                  onClick={pickPoint}
                >
                  Pick a point on the map
                </button>
              </div>
              {locationError && (
                <p className="form-error" role="status">
                  {locationError}
                </p>
              )}
              {pin ? (
                <div className="coordinate-card">
                  <MapPin />
                  <span>
                    {pin.latitude.toFixed(5)}, {pin.longitude.toFixed(5)}
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => changePin(null)}
                  >
                    Clear map pin
                  </button>
                </div>
              ) : (
                <span className="muted">No pin selected</span>
              )}
              <button
                type="button"
                className="primary-button"
                disabled={locationBusy}
                onClick={() => setStep(2)}
              >
                {pin ? "Continue with pin" : "Continue without a pin"}
              </button>
              <details className="notice">
                <summary>Towing, urgent help or missing persons</summary>
                <p>
                  For immediate danger call <a href="tel:911">911</a>. Contact
                  law enforcement for missing persons. Do not post identifying
                  details here. See{" "}
                  <a
                    href="https://www.dps.texas.gov/section/homeland-security/missing-persons-clearinghouse-mpch"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Texas DPS
                  </a>{" "}
                  or{" "}
                  <a
                    href="https://www.tdlr.texas.gov/towing/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Texas towing information
                  </a>
                  .
                </p>
              </details>
            </>
          )}
          <fieldset
            className="report-fields"
            hidden={step === 1}
            disabled={step === 1 || state === "saving"}
          >
            <input type="hidden" name="latitude" value={pin?.latitude ?? ""} />
            <input
              type="hidden"
              name="longitude"
              value={pin?.longitude ?? ""}
            />
            <label>
              What best describes it?
              <select
                name="category"
                required
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setError("");
                  setState("idle");
                }}
              >
                {Object.entries({
                  neighbor_help: "Neighbors helping neighbors",
                  public_cleanup: "Community volunteers",
                  city_hazard: "City or trained crews",
                  external_referral: "Professional services",
                })
                  .filter(
                    ([kind]) =>
                      privateEnabled ||
                      kind === "public_cleanup" ||
                      kind === "city_hazard",
                  )
                  .map(([kind, label]) => (
                    <optgroup label={label} key={kind}>
                      {REPORT_CATEGORIES.filter(
                        (item) =>
                          item.kind === kind &&
                          (privateEnabled || pilotCategory(item)),
                      ).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
            </label>
            {!externalReferral && (
              <>
                <p className="sheet-help">
                  {pin
                    ? privateRequest
                      ? "Only an approximate pin appears publicly."
                      : "This pin will be public after approval."
                    : "No map pin."}{" "}
                  {area && <>General area · {area}</>}
                </p>
              </>
            )}
            {(privateGate || serviceGate) && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => setStep(1)}
              >
                Back
              </button>
            )}
            {privateGate ?? serviceGate ?? (
              <div className="report-fields" key={category}>
                {petNotice}
                {!privateRequest && pin && (
                  <label className="checkbox">
                    <input name="publishPin" type="checkbox" required />
                    This is a public location and the exact pin can be
                    published.
                  </label>
                )}
                <p className="sheet-help">
                  The title, details, general area and city are public after
                  review. Keep personal information out of them.
                </p>
                {jumpStart ? (
                  <>
                    <p className="sheet-help">
                      Jump-start matching is only for vehicles safely parked
                      away from moving traffic, with a standard 12V system and
                      no visible hazards. If any condition is uncertain, contact
                      roadside assistance. You can submit a general report
                      without a map pin.
                    </p>
                    <label>
                      Vehicle type
                      <select name="vehicleType" required>
                        <option value="">Choose one</option>
                        <option value="passenger_car">Passenger car</option>
                        <option value="light_truck">Light truck</option>
                      </select>
                    </label>
                    <fieldset className="equipment-options">
                      <legend>What equipment can help?</legend>
                      <label className="checkbox">
                        <input type="checkbox" name="needsCables" />
                        Jumper cables
                      </label>
                      <label className="checkbox">
                        <input type="checkbox" name="needsJumpPack" />
                        Portable jump pack
                      </label>
                      <small>
                        Choose one or both. A helper with either selected item
                        may offer.
                      </small>
                    </fieldset>
                    <fieldset className="equipment-options">
                      <legend>Confirm all safety conditions</legend>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          name="safeLocationConfirmed"
                          required
                        />
                        The vehicle is fully outside moving traffic, in a
                        driveway or parking space.
                      </label>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          name="standard12vConfirmed"
                          required
                        />
                        This is a standard 12V system, not a hybrid or electric
                        vehicle, and I checked the maker’s jump-start guidance.
                      </label>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          name="hazardFreeConfirmed"
                          required
                        />
                        There is no smoke, leaking, visible battery damage, fuel
                        odor, or other vehicle hazard.
                      </label>
                    </fieldset>
                    <label>
                      Vehicle and parking details (private, optional)
                      <textarea
                        name="locationDetails"
                        maxLength={500}
                        placeholder="For example: blue Nissan near the front row of the lot."
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Short title (optional)
                      <input
                        name="title"
                        maxLength={100}
                        placeholder={selectedCategory.defaultTitle}
                      />
                    </label>
                    <label>
                      Details (optional)
                      <textarea
                        name="description"
                        maxLength={1000}
                        placeholder={
                          petReport
                            ? "Describe the pet and when or where it was last seen/found; leave one identifying detail out."
                            : privateRequest
                              ? "Explain the task and when help is useful. Avoid health, financial, or sensitive personal information."
                              : "Add size, timing, supplies needed, or safety context."
                        }
                      />
                    </label>
                  </>
                )}
                {privateRequest ? (
                  <>
                    <input type="hidden" name="area" value={area} />
                    {!petReport && (
                      <label>
                        Exact address or directions (private, optional)
                        <textarea
                          name="directions"
                          maxLength={240}
                          autoComplete="off"
                          placeholder="Only the vetted helper you accept will see this."
                        />
                      </label>
                    )}
                  </>
                ) : (
                  <label>
                    Public landmark or directions (optional)
                    <input
                      name="location"
                      maxLength={240}
                      key={area}
                      defaultValue={area}
                      placeholder="Street or intersection, no private address"
                    />
                  </label>
                )}
                <label>
                  City or community
                  <input
                    name="city"
                    maxLength={80}
                    minLength={2}
                    defaultValue={COMMUNITY}
                    required
                  />
                </label>
                {safetyNotice ?? (
                  <div className="safety-note">
                    <ShieldAlert />
                    <span>
                      Do not enter traffic or approach dangerous animals.
                      CivicHands is for neighbor assistance and non-emergency
                      community work, not emergency response.
                    </span>
                  </div>
                )}
                {state === "error" && (
                  <p className="form-error" role="status">
                    {error ||
                      "We couldn’t save this yet. Please check the details."}
                  </p>
                )}
                <div className="sheet-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={state === "saving"}
                    onClick={() => setStep(1)}
                  >
                    Back
                  </button>
                  <button
                    className="primary-button"
                    disabled={state === "saving"}
                  >
                    {state === "saving" ? "Submitting…" : "Submit for review"}
                  </button>
                </div>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
