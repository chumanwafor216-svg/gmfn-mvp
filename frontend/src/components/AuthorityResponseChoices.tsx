import React from "react";

import type { InstitutionCertificateVerificationResponseType } from "../lib/api";
import { brandHelperText, brandInnerCard, gmfnBrand } from "../styles/gmfnBrand";

export type AuthorityResponseOption = {
  type: InstitutionCertificateVerificationResponseType;
  label: string;
  meaning: string;
  tone: "positive" | "caution" | "negative";
};

type Props = {
  name: string;
  value: InstitutionCertificateVerificationResponseType | "";
  options: AuthorityResponseOption[];
  disabled?: boolean;
  onChange: (value: InstitutionCertificateVerificationResponseType) => void;
};

function selectedBackground(tone: AuthorityResponseOption["tone"]): string {
  if (tone === "positive") return "#EEF9F1";
  if (tone === "caution") return "#FFF8E6";
  return "#FEF2F2";
}

export default function AuthorityResponseChoices({
  name,
  value,
  options,
  disabled = false,
  onChange,
}: Props) {
  return (
    <div data-testid="authority-response-choices" style={{ display: "grid", gap: 9 }}>
      {options.map((option) => {
        const selected = value === option.type;
        return (
          <label
            key={option.type}
            style={{
              ...brandInnerCard(selected ? selectedBackground(option.tone) : "#FFFFFF"),
              minHeight: 76,
              display: "grid",
              gridTemplateColumns: "24px minmax(0, 1fr)",
              gap: 10,
              alignItems: "start",
              border: selected
                ? `2px solid ${gmfnBrand.colors.accentStrong}`
                : `1px solid ${gmfnBrand.colors.lineStrong}`,
              cursor: disabled ? "default" : "pointer",
            }}
          >
            <input
              type="radio"
              name={name}
              value={option.type}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(option.type)}
              style={{
                width: 20,
                height: 20,
                margin: "2px 0 0",
                accentColor: gmfnBrand.colors.accentStrong,
              }}
            />
            <span style={{ minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  color: gmfnBrand.colors.ink,
                  fontSize: 16,
                  fontWeight: 950,
                  lineHeight: 1.2,
                }}
              >
                {option.label}
              </span>
              <span
                style={{
                  display: "block",
                  marginTop: 4,
                  ...brandHelperText(),
                  fontSize: 12,
                  lineHeight: 1.42,
                }}
              >
                {option.meaning}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
