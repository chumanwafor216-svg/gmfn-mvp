import React from "react";
import { useNavigate } from "react-router-dom";
import { getSelectedClanId } from "../lib/api";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";
import { GsnLegacyIcon } from "./GsnLegacyIcon";

type Props = {
  communityId?: number | null;
  isCompact: boolean;
};

export default function GeneralChatFloatingButton({ communityId, isCompact }: Props) {
  const navigate = useNavigate();

  function openChatDirectory() {
    const selectedId = Number(communityId || getSelectedClanId() || 0);
    if (!selectedId) {
      navigate(APP_ROUTES.COMMUNITY);
      return;
    }

    navigate(
      routeWithCommunity(
        `${APP_ROUTES.MARKETPLACE}?focus=members#marketplace-members-shops`,
        selectedId
      )
    );
  }

  return (
    <button
      type="button"
      data-gsn-general-chat-floating="true"
      aria-label="Open General Chat members directory"
      title="General Chat"
      onClick={openChatDirectory}
      style={{
        position: "fixed",
        right: isCompact ? 14 : 26,
        bottom: isCompact ? "calc(104px + env(safe-area-inset-bottom, 0px))" : 26,
        zIndex: 212,
        width: isCompact ? 56 : 60,
        height: isCompact ? 56 : 60,
        minWidth: isCompact ? 56 : 60,
        borderRadius: "50%",
        border: "2px solid rgba(242,209,111,0.86)",
        background: "linear-gradient(145deg, #0B4D7A 0%, #08233A 58%, #061827 100%)",
        color: "#FFFFFF",
        boxShadow: "0 0 0 4px rgba(35,218,255,0.16), 0 14px 30px rgba(2,20,38,0.38)",
        cursor: "pointer",
        display: "grid",
        placeItems: "center",
        fontSize: isCompact ? 25 : 27,
        fontWeight: 900,
        lineHeight: 1,
        padding: 0,
      }}
    >
      <GsnLegacyIcon name="user" size={34} decorative />
    </button>
  );
}
