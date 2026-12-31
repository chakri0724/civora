"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { useCivora } from "@/lib/store";
import { DEFAULT_PHONE_COUNTRY, PHONE_COUNTRIES, POPULAR_PHONE_COUNTRY_CODES, type PhoneCountry } from "@/domain/countries";
import { LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

function CountryOption({
  country,
  selected,
  onSelect,
}: {
  country: PhoneCountry;
  selected: boolean;
  onSelect: (country: PhoneCountry) => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(country)}
      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm hover:bg-paper focus:bg-paper focus:outline-none ${selected ? "bg-paper" : ""}`}
    >
      <span className="text-xl" aria-hidden="true">{country.flag}</span>
      <span className="flex-1 text-ink">{country.name}</span>
      <span className="text-muted">{country.dial}</span>
    </button>
  );
}

export function AuthGate({ onClose }: { onClose: () => void }) {
  const setUser = useCivora((s) => s.setUser);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState(DEFAULT_PHONE_COUNTRY);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [pendingPhone, setPendingPhone] = useState("");
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickerPosition, setPickerPosition] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number; listMaxHeight: number } | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const countryPickerRef = useRef<HTMLDivElement>(null);
  const countryPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!countryPickerOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !countryPickerRef.current?.contains(event.target) && !countryPopoverRef.current?.contains(event.target)) {
        setCountryPickerOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [countryPickerOpen]);

  const filteredCountries = useMemo(() => {
    const query = countrySearch.trim().toLocaleLowerCase();
    return PHONE_COUNTRIES.filter((item) =>
      !query || item.name.toLocaleLowerCase().includes(query) || item.dial.includes(query) || item.code.toLowerCase().includes(query)
    );
  }, [countrySearch]);

  function setPhoneFromInput(value: string) {
    const trimmed = value.trim();
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      const international = trimmed.startsWith("00") ? `+${trimmed.slice(2)}` : trimmed;
      const parsed = parsePhoneNumberFromString(international);
      const matchedCountry = parsed?.country
        ? PHONE_COUNTRIES.find((item) => item.code === parsed.country)
        : undefined;
      if (parsed && matchedCountry) {
        setCountry(matchedCountry);
        setPhone(parsed.formatNational());
        return;
      }
    }
    setPhone(value.replace(/[^\d]/g, ""));
  }

  async function sendCode() {
    setError("");
    const parsedPhone = parsePhoneNumberFromString(phone, country.code);
    if (!parsedPhone?.isValid()) {
      setError("Enter a valid phone number for the selected country.");
      return;
    }
    const normalizedPhone = parsedPhone.number;
    setBusy(true);
    try {
      const response = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalizedPhone }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send a code.");
      setPendingPhone(normalizedPhone);
      setOtp(["", "", "", "", "", ""]);
      setStep("otp");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send a code.");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: pendingPhone, token: otp.join("") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not verify the code.");
      setUser({ verified: true, phone: pendingPhone, roles: ["resident"] });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not verify the code.");
      setOtp(["", "", "", "", "", ""]);
      boxes.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  const hasPhoneInput = phone.trim().length > 0;
  const parsedCurrentPhone = parsePhoneNumberFromString(phone, country.code);
  const isValidPhone = Boolean(parsedCurrentPhone?.isValid());
  const popularCountries = [...filteredCountries]
    .filter((item) => POPULAR_PHONE_COUNTRY_CODES.includes(item.code))
    .sort((a, b) => POPULAR_PHONE_COUNTRY_CODES.indexOf(a.code) - POPULAR_PHONE_COUNTRY_CODES.indexOf(b.code));
  const otherCountries = filteredCountries.filter((item) => !POPULAR_PHONE_COUNTRY_CODES.includes(item.code));

  function chooseCountry(nextCountry: PhoneCountry) {
    setCountry(nextCountry);
    setCountryPickerOpen(false);
    setCountrySearch("");
    setError("");
  }

  function toggleCountryPicker() {
    if (countryPickerOpen) {
      setCountryPickerOpen(false);
      return;
    }
    const trigger = countryPickerRef.current?.querySelector("button");
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 32);
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
    const below = window.innerHeight - rect.bottom - 16;
    const above = rect.top - 16;
    const opensAbove = below < 280 && above > below;
    const available = Math.max(160, opensAbove ? above : below);
    setPickerPosition({
      left,
      ...(opensAbove ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
      width,
      maxHeight: Math.min(420, available),
      listMaxHeight: Math.max(100, Math.min(340, available - 76)),
    });
    setCountryPickerOpen(true);
  }

  return (
    <div className="fixed inset-0 z-[70] flex min-h-screen justify-center overflow-y-auto bg-paper">
      <div className="absolute right-4 top-4 z-[80]">
        <ThemeToggle />
      </div>
      <div className="grid min-h-screen w-full max-w-7xl grid-cols-1 md:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ladder px-12 py-12 text-paper md:flex md:min-h-screen md:flex-col md:justify-between lg:px-16 xl:px-24">
        <div className="flex items-center gap-3">
          <LogoMark size={40} />
          <span className="text-3xl font-extrabold tracking-tight text-paper">
            Civora<span className="text-amber">.</span>
          </span>
        </div>
        <div className="relative z-10 max-w-xl py-12">
          <div className="mb-5 inline-flex rounded-full border border-white/25 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/85">
            Local issues · public accountability
          </div>
          <h1 className="max-w-lg text-4xl font-extrabold leading-[1.08] tracking-tight text-white lg:text-5xl">
            Make local problems visible. Keep them moving.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-white/75">
            Report an issue, follow its path through local authorities, and see when residents help build a stronger case.
          </p>
          <div className="mt-9 space-y-4">
            {[
              "Add photo evidence to a local report",
              "Follow each step on the authority ladder",
              "See community confirmations strengthen credible issues",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm font-semibold text-white/90">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-amber">✓</span>
                {item}
              </div>
            ))}
          </div>
        </div>
        <div className="relative z-10 text-xs font-semibold tracking-wide text-white/55">
          Citizen-owned civic issue tracking · Built for every community
        </div>
        <div aria-hidden className="absolute -bottom-24 -right-28 h-96 w-96 rounded-full border border-white/10" />
        <div aria-hidden className="absolute -bottom-12 -right-16 h-72 w-72 rounded-full border border-white/10" />
      </aside>

      <section className="flex min-h-screen items-center justify-center bg-paper px-6 py-10 md:bg-card md:px-10 lg:px-16">
      <div className="mx-auto my-auto w-full max-w-md">
      <div className="flex items-center gap-3 justify-center mb-1.5">
        <LogoMark size={52} />
        <span className="text-4xl font-extrabold tracking-tight text-ink">
          Civora<span className="text-escalate">.</span>
        </span>
      </div>
      <div className="text-center text-muted text-[13px] mb-8 leading-relaxed">
        Sign in securely with your phone number.
        <br />
        Only verified residents can raise issues — it keeps fakes out.
      </div>

      {step === "phone" ? (
        <div>
          <h2 className="text-lg font-bold mb-1.5">Enter your mobile number</h2>
          <p className="text-[13px] text-muted mb-4 leading-relaxed">
            We&apos;ll text a one-time verification code to your phone number.
          </p>
          <label className="block text-sm font-semibold text-ink mb-2" htmlFor="phone-national">Phone number</label>
          <div className="flex items-stretch gap-2.5 mb-3.5">
            <div className="relative shrink-0" ref={countryPickerRef}>
              <button
                type="button"
                aria-label={`Country calling code, ${country.name} ${country.dial}`}
                aria-haspopup="listbox"
                aria-expanded={countryPickerOpen}
                onClick={toggleCountryPicker}
                className="inline-flex h-full min-h-[50px] items-center justify-center gap-2 rounded-[13px] border border-line bg-card px-3 text-ink"
              >
                <span className="text-xl" aria-hidden="true">{country.flag}</span>
                <span className="text-sm font-semibold">{country.dial}</span>
                <svg
                  viewBox="0 0 20 20"
                  className={`h-4 w-4 shrink-0 text-muted transition-transform ${countryPickerOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                >
                  <path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                </svg>
              </button>
              {countryPickerOpen && pickerPosition && createPortal(
                <div
                  ref={countryPopoverRef}
                  style={{ left: pickerPosition.left, top: pickerPosition.top, bottom: pickerPosition.bottom, width: pickerPosition.width, maxHeight: pickerPosition.maxHeight }}
                  className="fixed z-[100] overflow-hidden rounded-2xl border border-line bg-card shadow-xl"
                >
                  <div className="border-b border-line p-3">
                    <label className="sr-only" htmlFor="country-search">Search countries or calling codes</label>
                    <input
                      id="country-search"
                      autoFocus
                      type="search"
                      value={countrySearch}
                      onChange={(event) => setCountrySearch(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Escape") setCountryPickerOpen(false); }}
                      placeholder="Search countries or codes"
                      className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:border-ladder"
                    />
                  </div>
                  <div role="listbox" aria-label="Country calling codes" style={{ maxHeight: pickerPosition.listMaxHeight }} className="overflow-y-auto overscroll-contain p-2">
                    {countrySearch ? filteredCountries.map((item) => (
                      <CountryOption key={item.code} country={item} selected={item.code === country.code} onSelect={chooseCountry} />
                    )) : <>
                      <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest text-muted">Popular</div>
                      {popularCountries.map((item) => <CountryOption key={item.code} country={item} selected={item.code === country.code} onSelect={chooseCountry} />)}
                      <div className="px-2.5 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-muted">Other countries</div>
                      {otherCountries.map((item) => <CountryOption key={item.code} country={item} selected={item.code === country.code} onSelect={chooseCountry} />)}
                    </>}
                    {filteredCountries.length === 0 && <div className="px-3 py-5 text-sm text-muted">No matching country or calling code.</div>}
                  </div>
                </div>,
                document.body,
              )}
            </div>
            <input
              id="phone-national"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              value={phone}
              onChange={(event) => { setPhoneFromInput(event.target.value); setError(""); }}
              placeholder="Phone number"
              aria-label={`Phone number for ${country.name}`}
              aria-invalid={hasPhoneInput && !isValidPhone}
              aria-describedby="phone-format-hint"
              className="min-w-0 flex-1 rounded-[13px] border border-line bg-card px-3.5 text-[17px] text-ink outline-none placeholder:text-muted focus:border-ladder"
            />
          </div>
          <p id="phone-format-hint" className={`text-[11px] mb-3.5 ${hasPhoneInput && !isValidPhone ? "text-escalate" : "text-muted"}`}>
            {hasPhoneInput && !isValidPhone
              ? `Enter a valid ${country.name} phone number.`
              : `Selected country: ${country.name} (${country.dial}). You can paste a full international number to switch automatically.`}
          </p>
          {error && <div role="alert" className="text-[12px] text-red-700 dark:text-red-300 mb-3">{error}</div>}
          <button
            disabled={!isValidPhone || busy}
            onClick={sendCode}
            className="w-full bg-ink text-paper text-[15px] font-bold py-3.5 rounded-[14px] mb-3 disabled:opacity-45 active:scale-[0.985]"
          >
            {busy ? "Sending…" : "Send code"}
          </button>
          <button type="button" onClick={onClose} className="w-full text-center text-[13px] text-verify font-semibold cursor-pointer py-1.5">
            Explore without signing in (read-only)
          </button>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-bold mb-1.5">Enter the 6-digit code</h2>
          <p className="text-[13px] text-muted mb-4">
            Sent to <b>{pendingPhone}</b>.{" "}
            <button type="button" onClick={() => { setError(""); setStep("phone"); }} className="text-verify font-semibold cursor-pointer">
              Change
            </button>
          </p>
          {error && <div role="alert" className="text-[12px] text-red-700 dark:text-red-300 mb-3">{error}</div>}
          <div className="flex gap-2.5 mb-4 justify-between">
            {otp.map((v, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                maxLength={1}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                value={v}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "");
                  const next = [...otp];
                  next[i] = d;
                  setOtp(next);
                  setError("");
                  if (d && i < 5) boxes.current[i + 1]?.focus();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !otp[i] && i > 0) boxes.current[i - 1]?.focus();
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                  if (!pasted) return;
                  e.preventDefault();
                  setOtp([...pasted, ...Array(6 - pasted.length).fill("")]);
                  boxes.current[Math.min(pasted.length, 5)]?.focus();
                }}
                className={`min-w-0 flex-1 text-center text-[22px] font-bold py-3.5 bg-paper border rounded-xl outline-none ${
                  error ? "border-escalate" : "border-line focus:border-verify"
                }`}
              />
            ))}
          </div>
          <button
            onClick={verify}
            disabled={otp.join("").length !== 6 || busy}
            className="w-full bg-ink text-paper text-[15px] font-bold py-3.5 rounded-[14px] mb-3 active:scale-[0.985] disabled:opacity-45"
          >
            {busy ? "Verifying…" : "Verify & continue"}
          </button>
          <button type="button" disabled={busy} onClick={sendCode} className="w-full text-center text-[13px] text-verify font-semibold cursor-pointer py-1.5 disabled:opacity-50">
            Resend code
          </button>
        </div>
      )}
      </div>
      </section>
      </div>
    </div>
  );
}
