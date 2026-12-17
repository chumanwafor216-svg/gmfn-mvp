import React, { useEffect, useState } from "react";
import { StableButton } from "./StableButton";
import {
  followMarketplaceShop,
  getAccessToken,
  getMarketplaceShopFollowStatus,
  recordDigitalVaultReaction,
  unfollowMarketplaceShop,
} from "../lib/api";

type VaultEngagementBarProps = {
  vaultAccessToken: string;
  shopId: number | string | null | undefined;
  allowReshare: boolean;
  returnPath: string;
};

function requestKey(): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `vault-like-${random}`.slice(0, 150);
}

function likeStorageKey(token: string): string {
  return `gsn.vault.like.${token}`;
}

export default function VaultEngagementBar({
  vaultAccessToken,
  shopId,
  allowReshare,
  returnPath,
}: VaultEngagementBarProps) {
  const numericShopId = Number(shopId);
  const [liked, setLiked] = useState(false);
  const [following, setFollowing] = useState(false);
  const [canFollow, setCanFollow] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setLiked(window.sessionStorage.getItem(likeStorageKey(vaultAccessToken)) === "1");
    }
    if (!getAccessToken() || !Number.isInteger(numericShopId) || numericShopId <= 0) return;

    let alive = true;
    void getMarketplaceShopFollowStatus(numericShopId)
      .then((result) => {
        if (!alive) return;
        setFollowing(result?.is_following === true);
        setCanFollow(result?.can_follow === true);
      })
      .catch(() => {
        if (alive) setCanFollow(false);
      });
    return () => {
      alive = false;
    };
  }, [numericShopId, vaultAccessToken]);

  function requireSignIn() {
    if (getAccessToken()) return true;
    window.location.assign(`/login?next=${encodeURIComponent(returnPath)}`);
    return false;
  }

  async function likeVaultContent() {
    if (liked || busy || !requireSignIn()) return;
    setBusy("like");
    setNotice("");
    try {
      await recordDigitalVaultReaction({
        vault_access_token: vaultAccessToken,
        reaction_code: "like",
        idempotency_key: requestKey(),
      });
      setLiked(true);
      window.sessionStorage.setItem(likeStorageKey(vaultAccessToken), "1");
      setNotice("Like recorded. No credits were used.");
    } catch (error: any) {
      setNotice(error?.message || "The Like could not be recorded.");
    } finally {
      setBusy("");
    }
  }

  async function toggleFollow() {
    if (busy || !requireSignIn() || !Number.isInteger(numericShopId) || numericShopId <= 0) return;
    if (!canFollow && !following) {
      setNotice("Follow is unavailable for this account or shop visibility.");
      return;
    }
    setBusy("follow");
    setNotice("");
    try {
      const result = following
        ? await unfollowMarketplaceShop(numericShopId)
        : await followMarketplaceShop(numericShopId);
      setFollowing(result?.is_following === true);
      setNotice(result?.is_following ? "Shop followed." : "Shop unfollowed.");
    } catch (error: any) {
      setNotice(error?.message || "The shop follow action could not be completed.");
    } finally {
      setBusy("");
    }
  }

  async function shareVaultContent() {
    if (!allowReshare || busy) return;
    setBusy("share");
    setNotice("");
    try {
      const url = typeof window !== "undefined" ? window.location.href : returnPath;
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: "Private GSN Vault content", url });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNotice("Private access link copied.");
      } else {
        throw new Error("This device cannot share or copy the private link.");
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        setNotice(error?.message || "The private link could not be shared.");
      }
    } finally {
      setBusy("");
    }
  }

  return (
    <section
      aria-label="Vault engagement"
      style={{
        marginTop: 14,
        padding: 12,
        borderRadius: 16,
        border: "1px solid rgba(212,175,55,0.18)",
        background: "rgba(248,251,255,0.96)",
        color: "#0B1F33",
      }}
    >
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <StableButton
          kind={liked ? "primary" : "secondary"}
          stableHeight={42}
          busy={busy === "like"}
          disabled={liked}
          debugId="vault.engagement.like"
          onClick={() => void likeVaultContent()}
        >
          {liked ? "Liked" : "Like"}
        </StableButton>
        <StableButton
          kind={following ? "primary" : "secondary"}
          stableHeight={42}
          busy={busy === "follow"}
          disabled={Boolean(getAccessToken()) && !canFollow && !following}
          debugId="vault.engagement.follow"
          onClick={() => void toggleFollow()}
        >
          {following ? "Following shop" : "Follow shop"}
        </StableButton>
        {allowReshare ? (
          <StableButton
            kind="secondary"
            stableHeight={42}
            busy={busy === "share"}
            debugId="vault.engagement.share"
            onClick={() => void shareVaultContent()}
          >
            Share access
          </StableButton>
        ) : null}
      </div>
      {notice ? (
        <div role="status" style={{ marginTop: 8, color: "#51657A", fontSize: 12, fontWeight: 800 }}>
          {notice}
        </div>
      ) : null}
    </section>
  );
}
