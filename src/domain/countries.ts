import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";

export interface PhoneCountry {
  code: CountryCode;
  name: string;
  dial: string;
  flag: string;
}

const names = new Intl.DisplayNames(["en"], { type: "region" });

function flagFor(code: string) {
  return String.fromCodePoint(...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
}

export const PHONE_COUNTRIES: PhoneCountry[] = getCountries()
  .map((code) => ({
    code,
    name: names.of(code) ?? code,
    dial: `+${getCountryCallingCode(code)}`,
    flag: flagFor(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const POPULAR_PHONE_COUNTRY_CODES: CountryCode[] = ["IN", "US", "SG", "CA"];
export const DEFAULT_PHONE_COUNTRY = PHONE_COUNTRIES.find((country) => country.code === "IN") ?? PHONE_COUNTRIES[0];
