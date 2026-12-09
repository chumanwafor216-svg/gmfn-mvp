import React from "react";
import {
  PrimaryButton,
  SecondaryButton,
  StableButton,
  StableCtaLink,
} from "./StableButton";
import { GsnLegacyIcon } from "./GsnLegacyIcon";
import gsnConnectedGlobeMark from "../assets/identity/gsn-connected-globe-mark.jpg";

const LazyQRCodeSVG = React.lazy(async () => {
  const module = await import("qrcode.react");
  return { default: module.QRCodeSVG };
});

const GSN_PUBLIC_WEBSITE_DISPLAY = "globalsupportnetwork.org";
const GSN_SOCIAL_HANDLE = "@globalsupportnetwork";
const GSN_GLOBE_QR_MARK = `data:image/svg+xml,${encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <defs>
      <radialGradient id="g" cx="35%" cy="25%" r="80%">
        <stop offset="0" stop-color="#FFF4C7"/>
        <stop offset=".45" stop-color="#E7B64B"/>
        <stop offset="1" stop-color="#8C5B10"/>
      </radialGradient>
    </defs>
    <circle cx="48" cy="48" r="44" fill="#061827" stroke="#D6AA45" stroke-width="4"/>
    <circle cx="48" cy="48" r="34" fill="url(#g)"/>
    <path d="M17 42c18 8 43 6 62-5M17 56c18 8 43 6 62-5M28 20c15 17 20 39 13 60M55 15c12 21 13 44 3 66"
      fill="none" stroke="#061827" stroke-width="5" stroke-linecap="round" opacity=".9"/>
  </svg>
`)}`;

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(37,78,119,0.14)",
    background: bg,
    boxShadow: "0 10px 24px rgba(7,23,44,0.08)",
  };
}

function GsnDottedWorldMap() {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg aria-hidden="true" viewBox="0 0 760 300" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }}>
      <defs>
        <pattern id={`${id}-dots`} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="2.2" cy="2.2" r="1.5" fill="rgba(25,104,160,0.52)" />
        </pattern>
      </defs>
      <g transform="translate(254 44) scale(.72)" fill={`url(#${id}-dots)`} opacity=".62">
        <path d="M37 28l54-17 50 9 35 29-9 32-31 13-7 33-29 21-17-15-27 3-19-26-25-11 10-24-15-20z" />
        <path d="M182 82l47-14 42 14 31-5 38 22-12 23-32 7-13 31-30 4-15-23-34-4-14-19z" />
        <path d="M323 100l31 11 22 34-12 52-21 42-24-18 3-38-15-27z" />
        <path d="M397 107l54-18 67 10 35 22-16 18-41-2-25 26-40-9-21 12-19-29z" />
        <path d="M504 188l37-7 33 18-7 26-42 5-25-21z" />
      </g>
    </svg>
  );
}

type GsnLandscapeIdentityCardProps = Record<string, any>;

export default function GsnLandscapeIdentityCard(props: GsnLandscapeIdentityCardProps) {
  const {
    isCompact,
    identityCardGeneratedLabel,
    identityCardActionsOpen,
    toggleGsnIdentityCardActions = () => undefined,
    identityCardShareOptionsOpen,
    setIdentityCardShareOptionsOpen = () => undefined,
    avatarSrc,
    profileInitials,
    displayName,
    gmfnId,
    identityCardValid,
    membershipCardStatus,
    membershipCardSignalLine,
    identityCardLiveUrl,
    identityCardLiveDisplay,
    identityCardVerificationUrl = identityCardLiveUrl,
    identityCardVerificationDisplay = identityCardLiveDisplay,
    gsnMemberHandle = "Not shown",
    shareGsnIdentityCard = () => undefined,
    handleGsnIdentityCardPrimaryAction = () => undefined,
    saveGsnIdentityCardPicture = () => undefined,
    identityCardRefreshing = false,
    refreshGsnIdentityCard = () => undefined,
    copyGsnIdentityCard = () => undefined,
    copyTrustSlipVerifyLink = () => undefined,
    trustSlipVerifyUrl,
    navigate = () => undefined,
    routes = { publicProfileSettings: "#" },
  } = props;

  return (
    <section
      data-gsn-identity-card="true"
      style={{
        width: isCompact ? "calc(100% + 16px)" : "100%",
        marginLeft: isCompact ? -8 : 0,
        padding: isCompact ? 0 : 12,
        boxSizing: "border-box",
        background: "transparent",
      }}
    >
      <div
        data-gsn-identity-card-screenshot="true"
        data-gsn-identity-card-reference="landscape-membership"
        data-gsn-identity-card-generated-at={identityCardGeneratedLabel}
        style={{
          width: "100%",
          minHeight: 0,
          borderRadius: isCompact ? 18 : 28,
          overflow: "hidden",
          border: `${isCompact ? 1.5 : 2}px solid rgba(224,179,83,0.92)`,
          background: "#061827",
          boxShadow:
            "0 18px 42px rgba(1,9,22,0.24), inset 0 1px 0 rgba(255,255,255,0.12)",
        }}
      >
        <div
          data-gsn-identity-card-core="true"
          style={{
            width: "100%",
            aspectRatio: "1.62 / 1",
            minHeight: 0,
            overflow: "hidden",
            background: "#061827",
            position: "relative",
            isolation: "isolate",
            containerType: "inline-size",
          }}
        >
        <div
          data-gsn-identity-card-watermark-field="true"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: isCompact ? "0 0 17% 0" : "0 0 22% 0",
            zIndex: 0,
            overflow: "hidden",
            background:
              "radial-gradient(circle at 22% 12%, rgba(21,94,145,0.24), transparent 32%), linear-gradient(135deg, #031521 0%, #06253B 60%, #041A2A 100%)",
          }}
        >
          <GsnDottedWorldMap />
          <div
            style={{
              position: "absolute",
              inset: "32% -10% -35% 42%",
              borderRadius: "50%",
              border: "1px solid rgba(36,104,148,0.18)",
              boxShadow:
                "0 0 0 18px rgba(21,87,132,0.055), 0 0 0 38px rgba(21,87,132,0.035)",
              transform: "rotate(-14deg)",
            }}
          />
        </div>

        <div
          style={{
            position: "absolute",
            zIndex: 2,
            top: isCompact ? "4.8%" : "4.2%",
            left: "4.6%",
            display: "flex",
            alignItems: "center",
            gap: isCompact ? 4 : 8,
          }}
        >
          <img
            data-gsn-identity-card-connected-globe="true"
            src={gsnConnectedGlobeMark}
            alt=""
            aria-hidden="true"
            style={{
              display: "block",
              width: isCompact ? 42 : 72,
              height: isCompact ? 42 : 72,
              flex: "0 0 auto",
              objectFit: "cover",
              objectPosition: "57% 50%",
              borderRadius: "50%",
              border: `${isCompact ? 1 : 2}px solid rgba(242,199,102,0.88)`,
              boxShadow: "0 4px 10px rgba(1,9,22,0.38)",
            }}
          />
          <div style={{ minWidth: 0, color: "#F5D480" }}>
            <div
              style={{
                fontSize: isCompact ? 30 : 52,
                lineHeight: 0.76,
                fontWeight: 1000,
                letterSpacing: isCompact ? -1.5 : -2.5,
                textShadow: "0 2px 7px rgba(0,0,0,0.36)",
              }}
            >
              GSN
            </div>
            <div
              style={{
                marginTop: isCompact ? 5 : 9,
                color: "rgba(255,255,255,0.92)",
                fontSize: isCompact ? 6.2 : 10.5,
                fontWeight: 950,
                letterSpacing: isCompact ? 0.2 : 0.7,
                whiteSpace: "nowrap",
              }}
            >
              GLOBAL SUPPORT NETWORK
            </div>
            <div
              style={{
                marginTop: isCompact ? 3 : 5,
                color: "rgba(255,255,255,0.70)",
                fontSize: isCompact ? 4.6 : 7.5,
                fontWeight: 850,
                letterSpacing: isCompact ? 1.05 : 2,
                whiteSpace: "nowrap",
              }}
            >
              PEOPLE&nbsp;&nbsp;|&nbsp;&nbsp;TRUST&nbsp;&nbsp;|&nbsp;&nbsp;OPPORTUNITY
            </div>
          </div>
        </div>

        <StableButton
          type="button"
          onClick={toggleGsnIdentityCardActions}
          aria-expanded={identityCardActionsOpen}
          aria-label={identityCardActionsOpen ? "Close GSN ID Card actions" : "Use this GSN ID Card"}
          data-gsn-identity-card-title-control="true"
          debugId="identity-integrity.gsn-card.actions-toggle"
          stableHeight={isCompact ? 40 : 58}
          style={{
            position: "absolute",
            zIndex: 5,
            top: "5%",
            right: "3.8%",
            width: "32%",
            minWidth: 0,
            borderRadius: 999,
            border: `${isCompact ? 1.5 : 2}px solid rgba(242,199,102,0.92)`,
            background: identityCardActionsOpen
              ? "linear-gradient(180deg, #F7D97F 0%, #D6A239 100%)"
              : "linear-gradient(180deg, rgba(18,49,77,0.98) 0%, rgba(4,23,37,0.98) 100%)",
            color: identityCardActionsOpen ? "#07172C" : "#FFFFFF",
            boxShadow: identityCardActionsOpen
              ? "0 6px 16px rgba(1,9,22,0.30), 0 0 0 2px rgba(242,199,102,0.16)"
              : "0 6px 16px rgba(1,9,22,0.34), inset 0 1px 0 rgba(255,255,255,0.12)",
            padding: isCompact ? "4px 7px" : "7px 13px",
            gap: isCompact ? 4 : 8,
            cursor: "pointer",
          }}
        >
          <GsnLegacyIcon name="id" size={isCompact ? 17 : 25} />
          <span
            style={{
              minWidth: 0,
              display: "grid",
              justifyItems: "start",
              lineHeight: 1.02,
            }}
          >
            <strong
              style={{
                fontSize: isCompact ? 9.2 : 14,
                fontWeight: 1000,
                letterSpacing: isCompact ? -0.1 : 0,
                whiteSpace: "nowrap",
              }}
            >
              GSN ID Card
            </strong>
            <small
              style={{
                marginTop: isCompact ? 2 : 4,
                color: identityCardActionsOpen
                  ? "rgba(7,23,44,0.78)"
                  : "rgba(255,255,255,0.74)",
                fontSize: isCompact ? 6.5 : 9.5,
                fontWeight: 900,
                letterSpacing: isCompact ? 0.15 : 0.4,
                whiteSpace: "nowrap",
              }}
            >
              {identityCardActionsOpen ? "Actions open" : "Tap to use"}
            </small>
          </span>
          <span
            aria-hidden="true"
            style={{
              marginLeft: "auto",
              fontSize: isCompact ? 11 : 17,
              lineHeight: 1,
              transform: identityCardActionsOpen ? "rotate(180deg)" : "none",
            }}
          >
            âŒ„
          </span>
        </StableButton>

        <div
          data-gsn-identity-card-face="true"
          style={{
            position: "absolute",
            zIndex: 2,
            left: "5%",
            top: "34%",
            width: "24%",
            height: "45%",
            borderRadius: isCompact ? 13 : 24,
            overflow: "hidden",
            border: `${isCompact ? 1.5 : 3}px solid rgba(242,199,102,0.88)`,
            background: "linear-gradient(180deg, #12314D 0%, #061827 100%)",
            display: "grid",
            placeItems: "center",
            color: "#FFFFFF",
            fontSize: isCompact ? 24 : 46,
            fontWeight: 1000,
            boxShadow: "0 12px 28px rgba(1,9,22,0.36)",
          }}
        >
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt="GSN identity face"
              style={{
                width: "100%",
                height: "100%",
                display: "block",
                objectFit: "cover",
                objectPosition: "center 16%",
              }}
            />
          ) : (
            profileInitials
          )}
        </div>

        <div
          data-gsn-identity-card-member-details="true"
          style={{
            position: "absolute",
            zIndex: 2,
            left: "32%",
            top: "34%",
            width: "40%",
            minWidth: 0,
            color: "#FFFFFF",
          }}
        >
          <div
            style={{
              color: "#D8B15A",
              fontSize: isCompact ? 6.2 : 10.5,
              fontWeight: 950,
              letterSpacing: isCompact ? 1.2 : 2.5,
              textTransform: "uppercase",
            }}
          >
            Network member
          </div>
          <div
            style={{
              marginTop: isCompact ? 5 : 10,
              fontSize: isCompact ? (displayName.length > 10 ? 17 : 23) : displayName.length > 18 ? 34 : 44,
              lineHeight: 0.96,
              fontWeight: 1000,
              letterSpacing: isCompact ? -0.5 : -1.2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {displayName}
          </div>
          <div
            aria-hidden="true"
            style={{
              marginTop: isCompact ? 5 : 9,
              width: "27%",
              height: isCompact ? 1.5 : 3,
              borderRadius: 999,
              background: "#D6AA45",
            }}
          />
          <div
            style={{
              marginTop: isCompact ? 6 : 11,
              color: "rgba(255,255,255,0.70)",
              fontSize: isCompact ? 5.6 : 9.4,
              fontWeight: 850,
              letterSpacing: isCompact ? 1.6 : 3,
              textTransform: "uppercase",
            }}
          >
            GSN ID
          </div>
          <div
            style={{
              marginTop: isCompact ? 2 : 4,
              color: "#F4D078",
              fontSize: isCompact ? 11.2 : 20,
              lineHeight: 1,
              fontWeight: 1000,
              letterSpacing: isCompact ? -0.15 : 0.2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {gmfnId}
          </div>
          <div
            data-gsn-identity-card-security="true"
            style={{
              marginTop: isCompact ? 7 : 13,
              minHeight: isCompact ? 24 : 38,
              width: "92%",
              borderRadius: 999,
              border: `${isCompact ? 1 : 2}px solid ${identityCardValid ? "#2EDB91" : "#E4B758"}`,
              background: identityCardValid
                ? "rgba(12,91,65,0.34)"
                : "rgba(121,78,17,0.30)",
              display: "flex",
              alignItems: "center",
              gap: isCompact ? 5 : 9,
              padding: isCompact ? "3px 7px" : "5px 12px",
              boxSizing: "border-box",
              color: "#FFFFFF",
              fontSize: isCompact ? 6.1 : 13,
              fontWeight: 950,
              whiteSpace: "nowrap",
              overflow: "hidden",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: isCompact ? 15 : 25,
                height: isCompact ? 15 : 25,
                borderRadius: "50%",
                display: "grid",
                placeItems: "center",
                color: "#07172C",
                background: identityCardValid ? "#4DE2A2" : "#F2C766",
                fontSize: isCompact ? 9 : 15,
                fontWeight: 1000,
                flex: "0 0 auto",
              }}
            >
              {identityCardValid ? "âœ“" : "!"}
            </span>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {membershipCardStatus}
            </span>
          </div>
          <div
            style={{
              marginTop: isCompact ? 5 : 9,
              color: "rgba(255,255,255,0.56)",
              fontSize: isCompact ? 4.7 : 7.6,
              fontWeight: 850,
              letterSpacing: isCompact ? 1.15 : 2.2,
              whiteSpace: "nowrap",
            }}
          >
            {membershipCardSignalLine}
          </div>
        </div>

        <div
          data-gsn-identity-card-verifier="true"
          style={{
            position: "absolute",
            zIndex: 2,
            left: "75.5%",
            top: "34%",
            width: "19.5%",
            display: "grid",
            justifyItems: "center",
            minWidth: 0,
          }}
        >
          {identityCardVerificationUrl ? (
            <StableCtaLink
              to={identityCardVerificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-gsn-identity-card-qr="true"
              data-gsn-identity-card-qr-link="true"
              data-gsn-identity-card-qr-value={identityCardVerificationUrl}
              aria-label="Open current GSN status"
              debugId="identity-integrity.gsn-card.qr-open"
              style={{
                width: isCompact ? 65 : 126,
                height: isCompact ? 65 : 126,
                minWidth: 0,
                minHeight: 0,
                borderRadius: isCompact ? 7 : 14,
                background: "#FFFFFF",
                display: "grid",
                placeItems: "center",
                padding: isCompact ? 3 : 6,
                boxSizing: "border-box",
                border: `${isCompact ? 1.5 : 3}px solid rgba(242,199,102,0.92)`,
                boxShadow: "0 8px 18px rgba(1,9,22,0.34)",
                textDecoration: "none",
              }}
            >
              <React.Suspense fallback={<GsnLegacyIcon name="qr" size={isCompact ? 48 : 96} />}>
                <LazyQRCodeSVG
                  value={identityCardVerificationUrl}
                  size={isCompact ? 57 : 112}
                  bgColor="#FFFFFF"
                  fgColor="#07172C"
                  level="H"
                  marginSize={1}
                  imageSettings={{
                    src: GSN_GLOBE_QR_MARK,
                    height: isCompact ? 13 : 25,
                    width: isCompact ? 13 : 25,
                    excavate: true,
                  }}
                />
              </React.Suspense>
            </StableCtaLink>
          ) : (
            <div
              style={{
                width: isCompact ? 65 : 126,
                height: isCompact ? 65 : 126,
                borderRadius: isCompact ? 7 : 14,
                background: "#FFFFFF",
                display: "grid",
                placeItems: "center",
              }}
            >
              <GsnLegacyIcon name="qr" size={isCompact ? 48 : 96} />
            </div>
          )}
          <div
            data-gsn-identity-card-live-label="true"
            style={{
              marginTop: isCompact ? 5 : 9,
              width: "100%",
              color: "rgba(255,255,255,0.86)",
              fontSize: isCompact ? 5.4 : 8.8,
              fontWeight: 900,
              lineHeight: 1.2,
              textAlign: "center",
              whiteSpace: "nowrap",
            }}
          >
            Scan to check current status
          </div>
          <div
            style={{
              marginTop: isCompact ? 4 : 7,
              width: "100%",
              color: "rgba(255,255,255,0.68)",
              fontSize: isCompact ? 4.5 : 7.2,
              fontWeight: 760,
              lineHeight: 1.28,
              textAlign: "center",
              overflowWrap: "anywhere",
              maxHeight: isCompact ? 18 : 30,
              overflow: "hidden",
            }}
          >
            {identityCardVerificationDisplay}
          </div>
        </div>

        <div
          data-gsn-identity-card-footer="true"
          style={{
            position: "absolute",
            zIndex: 2,
            left: 0,
            right: 0,
            bottom: 0,
            height: isCompact ? "17%" : "22%",
            background:
              "linear-gradient(135deg, #FFFFFF 0%, #F8F6EF 64%, #EEF2F6 100%)",
            borderTop: "1px solid rgba(214,170,69,0.38)",
            color: "#07172C",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "48%",
              top: "-55%",
              width: "25%",
              aspectRatio: "1",
              borderRadius: "50%",
              border: "1px solid rgba(37,78,119,0.05)",
              boxShadow:
                "0 0 0 10px rgba(37,78,119,0.025), 0 0 0 21px rgba(37,78,119,0.018)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: "6%",
              top: "25%",
              display: "flex",
              alignItems: "center",
              gap: isCompact ? 8 : 15,
            }}
          >
            <div style={{ fontSize: isCompact ? 18 : 34, fontWeight: 1000, letterSpacing: -1 }}>
              GSN
            </div>
            <div style={{ width: 1, height: isCompact ? 28 : 48, background: "rgba(214,170,69,0.72)" }} />
            <div>
              <div
                style={{
                  fontSize: isCompact ? 5.5 : 9.2,
                  fontWeight: 950,
                  letterSpacing: isCompact ? 1.35 : 2.5,
                  whiteSpace: "nowrap",
                }}
              >
                GLOBAL SUPPORT NETWORK
              </div>
              <div
                style={{
                  marginTop: isCompact ? 5 : 8,
                  color: "#617085",
                  fontSize: isCompact ? 4.5 : 7.2,
                  fontWeight: 850,
                  letterSpacing: isCompact ? 1.05 : 2,
                  whiteSpace: "nowrap",
                }}
              >
                A MORE INCLUSIVE GLOBAL ECONOMY
              </div>
            </div>
          </div>
          <div
            data-gsn-identity-card-boundary="true"
            style={{
              position: "absolute",
              right: "5%",
              top: "20%",
              width: "31%",
              display: "grid",
              gridTemplateColumns: isCompact ? "18px minmax(0, 1fr)" : "32px minmax(0, 1fr)",
              gap: isCompact ? 5 : 9,
              alignItems: "start",
              color: "#526174",
              fontSize: isCompact ? 4.5 : 7.4,
              fontWeight: 760,
              lineHeight: 1.32,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: isCompact ? 18 : 32,
                height: isCompact ? 18 : 32,
                borderRadius: "50%",
                border: `${isCompact ? 1 : 2}px solid #526174`,
                display: "grid",
                placeItems: "center",
                color: "#07172C",
                fontSize: isCompact ? 11 : 19,
                fontWeight: 1000,
              }}
            >
              i
            </span>
            <span>
              GSN private network membership. Not government identification,
              credit approval, payment guarantee, or proof of future behaviour.
            </span>
          </div>
        </div>
        </div>

        <div
          data-gsn-identity-card-contact-band="true"
          style={{
            height: isCompact ? 86 : 138,
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            alignItems: "stretch",
            background:
              "linear-gradient(110deg, #031522 0%, #07304C 52%, #041827 100%)",
            borderTop: `${isCompact ? 1 : 2}px solid rgba(242,199,102,0.72)`,
            color: "#FFFFFF",
          }}
        >
          {[
            {
              label: "GSN WEBSITE",
              value: GSN_PUBLIC_WEBSITE_DISPLAY,
            },
            {
              label: "GSN SOCIAL",
              value: GSN_SOCIAL_HANDLE,
            },
            {
              label: "MY GSN HANDLE",
              value: gsnMemberHandle,
            },
          ].map((item, index) => (
            <div
              key={item.label}
              data-gsn-identity-card-contact={item.label.toLowerCase().replace(/\s+/g, "-")}
              style={{
                minWidth: 0,
                padding: isCompact ? "13px 8px 11px" : "22px 18px 18px",
                borderLeft:
                  index > 0
                    ? `${isCompact ? 1 : 2}px solid rgba(242,199,102,0.24)`
                    : "none",
                display: "grid",
                alignContent: "center",
                gap: isCompact ? 6 : 10,
              }}
            >
              <span
                style={{
                  color: "#F2C766",
                  fontSize: isCompact ? 6.2 : 10.5,
                  fontWeight: 950,
                  letterSpacing: isCompact ? 0.7 : 1.4,
                  whiteSpace: "nowrap",
                }}
              >
                {item.label}
              </span>
              <span
                style={{
                  minWidth: 0,
                  color: "#FFFFFF",
                  fontSize: isCompact ? 7.2 : 12.5,
                  fontWeight: 900,
                  lineHeight: 1.2,
                  overflowWrap: "anywhere",
                }}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        data-gsn-identity-card-actions="covered"
        style={{ marginTop: 12, display: "grid", gap: 8 }}
      >
        {identityCardActionsOpen ? (
          <div
            data-gsn-identity-card-actions-menu="true"
            style={{
              ...innerCard("#F8FBFF"),
              display: "grid",
              gridTemplateColumns: identityCardShareOptionsOpen
                ? "minmax(0, 1fr)"
                : isCompact
                  ? "repeat(2, minmax(0, 1fr))"
                  : "repeat(4, minmax(0, 1fr))",
              gap: 8,
              padding: 8,
            }}
          >
            {identityCardShareOptionsOpen ? (
              <div
                data-gsn-identity-card-share-options="true"
                style={{
                  minWidth: 0,
                  borderRadius: 22,
                  border: "1px solid rgba(214,170,69,0.42)",
                  background:
                    "linear-gradient(180deg, #071B2E 0%, #0B2942 100%)",
                  padding: isCompact ? "18px 14px" : "24px",
                  display: "grid",
                  justifyItems: "center",
                  gap: isCompact ? 14 : 18,
                  boxShadow:
                    "0 18px 38px rgba(7,23,44,0.18), inset 0 1px 0 rgba(255,255,255,0.08)",
                }}
              >
                <div style={{ maxWidth: 520, textAlign: "center" }}>
                  <div
                    style={{
                      color: "#F2C766",
                      fontSize: isCompact ? 12 : 14,
                      fontWeight: 950,
                      letterSpacing: 1.4,
                      textTransform: "uppercase",
                    }}
                  >
                    Share your GSN ID card
                  </div>
                  <h3
                    style={{
                      margin: "6px 0 0",
                      color: "#FFFFFF",
                      fontSize: isCompact ? 23 : 28,
                      lineHeight: 1.12,
                      fontWeight: 1000,
                      letterSpacing: -0.7,
                    }}
                  >
                    Scan here in person
                  </h3>
                  <p
                    style={{
                      margin: "8px 0 0",
                      color: "rgba(255,255,255,0.76)",
                      fontSize: isCompact ? 14 : 15,
                      lineHeight: 1.55,
                    }}
                  >
                    Let the other person scan this code, or send the same public
                    card as a link.
                  </p>
                </div>

                <div
                  data-gsn-identity-card-share-qr="true"
                  data-gsn-identity-card-share-qr-value={identityCardLiveUrl}
                  aria-label="QR code for this public GSN ID card"
                  style={{
                    width: isCompact ? 226 : 258,
                    height: isCompact ? 226 : 258,
                    maxWidth: "72vw",
                    maxHeight: "72vw",
                    boxSizing: "border-box",
                    borderRadius: isCompact ? 22 : 26,
                    border: "4px solid #F2C766",
                    background: "#FFFFFF",
                    padding: isCompact ? 9 : 11,
                    display: "grid",
                    placeItems: "center",
                    boxShadow:
                      "0 18px 34px rgba(0,0,0,0.32), 0 0 0 5px rgba(242,199,102,0.12)",
                  }}
                >
                  <React.Suspense fallback={<GsnLegacyIcon name="qr" size={176} />}>
                    <LazyQRCodeSVG
                      value={identityCardLiveUrl}
                      size={isCompact ? 198 : 226}
                      bgColor="#FFFFFF"
                      fgColor="#07172C"
                      level="H"
                      marginSize={1}
                      imageSettings={{
                        src: GSN_GLOBE_QR_MARK,
                        height: isCompact ? 40 : 46,
                        width: isCompact ? 40 : 46,
                        excavate: true,
                      }}
                    />
                  </React.Suspense>
                </div>

                <div
                  style={{
                    maxWidth: 520,
                    color: "rgba(255,255,255,0.74)",
                    fontSize: isCompact ? 12.5 : 13.5,
                    lineHeight: 1.5,
                    textAlign: "center",
                  }}
                >
                  Both options open the same public GSN card. Your phone number
                  is not shared.
                </div>

                <div
                  style={{
                    width: "100%",
                    maxWidth: 520,
                    display: "grid",
                    gridTemplateColumns: isCompact
                      ? "minmax(0, 1fr)"
                      : "repeat(2, minmax(0, 1fr))",
                    gap: 10,
                  }}
                >
                  <PrimaryButton
                    onClick={() => void shareGsnIdentityCard()}
                    stableHeight={52}
                    fullWidth
                    debugId="identity-integrity.gsn-card.share-link"
                  >
                    Share link
                  </PrimaryButton>
                  <SecondaryButton
                    onClick={() => setIdentityCardShareOptionsOpen(false)}
                    stableHeight={52}
                    fullWidth
                    debugId="identity-integrity.gsn-card.share-back"
                  >
                    Back to card actions
                  </SecondaryButton>
                </div>
              </div>
            ) : (
              <>
                <PrimaryButton
                  onClick={handleGsnIdentityCardPrimaryAction}
                  stableHeight={50}
                  fullWidth
                  debugId="identity-integrity.gsn-card.share"
                >
                  {identityCardLiveUrl ? "Share live card" : "ID pending"}
                </PrimaryButton>
                <SecondaryButton
                  onClick={() => void saveGsnIdentityCardPicture()}
                  stableHeight={50}
                  fullWidth
                  disabled={!identityCardLiveUrl}
                  debugId="identity-integrity.gsn-card.save-picture"
                >
                  Save picture
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => void refreshGsnIdentityCard()}
                  stableHeight={50}
                  fullWidth
                  disabled={identityCardRefreshing}
                  debugId="identity-integrity.gsn-card.refresh"
                >
                  {identityCardRefreshing ? "Refreshing" : "Refresh card"}
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => void copyGsnIdentityCard()}
                  stableHeight={50}
                  fullWidth
                  debugId="identity-integrity.gsn-card.copy"
                >
                  Copy GSN ID
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => void copyTrustSlipVerifyLink()}
                  stableHeight={50}
                  fullWidth
                  disabled={!trustSlipVerifyUrl}
                  debugId="identity-integrity.gsn-card.copy-verify-link"
                >
                  {trustSlipVerifyUrl ? "Copy verification link" : "TrustSlip pending"}
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => navigate(routes.publicProfileSettings)}
                  stableHeight={50}
                  fullWidth
                  debugId="identity-integrity.gsn-card.public-profile-settings"
                >
                  Public profile settings
                </SecondaryButton>
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
