import React, { useEffect, useMemo, useState } from "react";
import { SecondaryButton, StableButton } from "./StableButton";
import {
  beginSocialProviderConnection,
  createSocialPublicationSchedule,
  disconnectSocialPublicationConnection,
  getSocialOAuthSession,
  listSocialPublicationConnections,
  listSocialPublicationProviders,
  listSocialPublicationSchedules,
  publishSocialPublicDemand,
  publishSocialPublicShop,
  publishSocialShopDiary,
  selectSocialOAuthDestination,
  updateSocialPublicationSchedule,
} from "../lib/api";

type NoticeTone = "success" | "error" | "info";

type SocialPublicationControlsProps = {
  compact?: boolean;
  onNotice?: (tone: NoticeTone, text: string) => void;
  sources?: SocialPublicationSource[];
  shopName?: string;
};

export type SocialPublicationSource = {
  key: string;
  source_type: "public_shop" | "shop_diary" | "demand_box";
  source_id?: number;
  label: string;
  description?: string;
};

type Connection = {
  id: number;
  provider: string;
  destination_name?: string | null;
  status?: string | null;
};

type Schedule = {
  id: number;
  enabled: boolean;
  frequency_minutes: number;
  next_run_at: string;
  source_type?: SocialPublicationSource["source_type"];
  source_id?: string | number | null;
  credit_cost?: string;
};

function providerLabel(provider: string): string {
  return provider === "facebook" ? "Facebook Page" : "LinkedIn Organization";
}

function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `gsn-social-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function SocialPublicationControls({
  compact = false,
  onNotice,
  sources = [],
  shopName = "My GSN Shop",
}: SocialPublicationControlsProps) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [oauthCandidates, setOauthCandidates] = useState<any[]>([]);
  const [oauthSession, setOauthSession] = useState<{ id: number; provider: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const frequencyMinutes = 1440;
  const [selectedConnectionIds, setSelectedConnectionIds] = useState<number[]>([]);
  const dailyCreditCost = selectedConnectionIds.length;
  const publicShopSource = useMemo<SocialPublicationSource>(() => ({
    key: "public-shop",
    source_type: "public_shop",
    label: shopName,
    description: "The current public Shop page.",
  }), [shopName]);
  const availableSources = useMemo(
    () => (sources.some((source) => source.source_type === "public_shop") ? sources : [publicShopSource, ...sources]),
    [publicShopSource, sources]
  );
  const [selectedSourceKey, setSelectedSourceKey] = useState(availableSources[0]?.key || publicShopSource.key);
  const selectedSource = availableSources.find((source) => source.key === selectedSourceKey) || availableSources[0] || publicShopSource;

  const activeConnections = useMemo(
    () => connections.filter((connection) => connection.status === "connected"),
    [connections]
  );
  const connectableProviders = useMemo(
    () => providers.filter((provider) => provider.configured && !activeConnections.some((connection) => connection.provider === provider.provider)),
    [activeConnections, providers]
  );

  function notify(tone: NoticeTone, text: string) {
    onNotice?.(tone, text);
  }

  async function refresh() {
    setLoading(true);
    try {
      const [providerResult, connectionResult, scheduleResult] = await Promise.all([
        listSocialPublicationProviders(),
        listSocialPublicationConnections(),
        listSocialPublicationSchedules(),
      ]);
      setProviders(providerResult?.providers || []);
      setConnections(connectionResult?.connections || []);
      setSelectedConnectionIds((connectionResult?.connections || []).filter((connection: Connection) => connection.status === "connected").map((connection: Connection) => connection.id));
      const matchingSchedule = (scheduleResult?.schedules || []).find((item: Schedule) =>
        item.source_type === selectedSource.source_type &&
        String(item.source_id || "") === String(selectedSource.source_id || "")
      );
      setSchedule(matchingSchedule || null);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Social sharing is not ready yet.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [selectedSource.source_id, selectedSource.source_type]);

  function clearOAuthReturnParams() {
    const cleanedUrl = new URL(window.location.href);
    cleanedUrl.searchParams.delete("social_oauth_provider");
    cleanedUrl.searchParams.delete("social_oauth_session");
    window.history.replaceState({}, document.title, `${cleanedUrl.pathname}${cleanedUrl.search}${cleanedUrl.hash}`);
  }

  async function saveDestination(session: { id: number; provider: string }, candidate: any) {
    await selectSocialOAuthDestination(session.provider, {
      session_id: session.id,
      destination_id: String(candidate.id),
      destination_name: candidate.name,
    });
    setOauthSession(null);
    setOauthCandidates([]);
    clearOAuthReturnParams();
    await refresh();
    notify("success", `${providerLabel(session.provider)} connected. Daily sharing remains off until you approve the cost.`);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const provider = params.get("social_oauth_provider");
    const sessionId = Number(params.get("social_oauth_session") || 0);
    if (!provider || sessionId <= 0) return;
    let cancelled = false;
    const session = { id: sessionId, provider };
    void getSocialOAuthSession(provider, sessionId)
      .then(async (result) => {
        if (cancelled) return;
        const candidates = result?.candidates || [];
        if (candidates.length === 1) {
          setBusy(true);
          try {
            await saveDestination(session, candidates[0]);
          } catch (error) {
            notify("error", error instanceof Error ? error.message : "That destination could not be connected.");
          } finally {
            if (!cancelled) setBusy(false);
          }
          return;
        }
        if (!candidates.length) {
          clearOAuthReturnParams();
          notify("error", `No eligible ${providerLabel(provider)} destination was found.`);
          return;
        }
        setOauthSession(session);
        setOauthCandidates(candidates);
        notify("info", `Choose one eligible ${providerLabel(provider)} destination.`);
      })
      .catch((error) => notify("error", error instanceof Error ? error.message : "The provider connection expired."));
    return () => {
      cancelled = true;
    };
  }, []);

  async function connect(provider: string) {
    setBusy(true);
    try {
      const result = await beginSocialProviderConnection(provider);
      window.location.assign(result.authorization_url);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : `${providerLabel(provider)} connection is unavailable.`);
      setBusy(false);
    }
  }

  async function chooseDestination(candidate: any) {
    if (!oauthSession) return;
    setBusy(true);
    try {
      await saveDestination(oauthSession, candidate);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "That destination could not be connected.");
    } finally {
      setBusy(false);
    }
  }

  async function publishSelected() {
    const payload = { connection_ids: selectedConnectionIds, idempotency_key: newIdempotencyKey() };
    if (!payload.connection_ids.length) {
      notify("info", "Connect or select at least one destination before sharing.");
      return;
    }
    const creditCost = payload.connection_ids.length;
    if (!window.confirm(`This sends the full Shop page to ${creditCost} selected social destination${creditCost === 1 ? "" : "s"} and costs ${creditCost} PC for this publication. Continue?`)) {
      return;
    }
    const result = selectedSource.source_type === "shop_diary"
      ? await publishSocialShopDiary({ ...payload, confirm_credit_cost: true, entry_id: Number(selectedSource.source_id) })
      : selectedSource.source_type === "demand_box"
        ? await publishSocialPublicDemand({ ...payload, confirm_credit_cost: true, request_id: Number(selectedSource.source_id) })
        : await publishSocialPublicShop({ ...payload, confirm_credit_cost: true });
    const confirmed = (result?.attempts || []).filter((attempt: any) => attempt.status === "confirmed").length;
    notify("success", `${selectedSource.label} share completed: ${confirmed} destination${confirmed === 1 ? "" : "s"} confirmed.`);
  }

  async function shareSelected() {
    setBusy(true);
    try {
      await publishSelected();
    } catch (error) {
      notify("error", error instanceof Error ? error.message : `${selectedSource.label} share could not be confirmed.`);
    } finally {
      setBusy(false);
    }
  }

  async function toggleAutomaticSharing() {
    setBusy(true);
    try {
      if (schedule) {
        const enabling = !schedule.enabled;
        if (enabling && !window.confirm(`Automatic sharing sends the full Shop page daily to ${selectedConnectionIds.length} selected social destination${selectedConnectionIds.length === 1 ? "" : "s"} and costs ${selectedConnectionIds.length} PC each day. Start it?`)) {
          return;
        }
        const result = await updateSocialPublicationSchedule(schedule.id, { enabled: enabling, ...(enabling ? { confirm_credit_cost: true } : {}) });
        setSchedule({ ...schedule, enabled: Boolean(result.enabled) });
        notify("info", result.enabled ? "Automatic sharing enabled by your action." : "Automatic sharing paused.");
      } else {
        if (!selectedConnectionIds.length) {
          notify("info", "Select at least one connected destination before scheduling.");
          return;
        }
        if (!window.confirm(`Automatic sharing sends the full Shop page daily to ${selectedConnectionIds.length} selected social destination${selectedConnectionIds.length === 1 ? "" : "s"} and costs ${selectedConnectionIds.length} PC each day. Start it?`)) {
          return;
        }
        const result = await createSocialPublicationSchedule({
          connection_ids: selectedConnectionIds,
          frequency_minutes: frequencyMinutes,
          next_run_at: new Date(Date.now() + frequencyMinutes * 60000).toISOString(),
          enabled: true,
          confirm_credit_cost: true,
          source_type: selectedSource.source_type,
          ...(selectedSource.source_id ? { source_id: Number(selectedSource.source_id) } : {}),
        });
        setSchedule(result);
        notify("info", "Automatic sharing is enabled. It will publish daily at the scheduled time.");
      }
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Automatic sharing could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, padding: compact ? 12 : 14, borderRadius: 18, border: "1px solid rgba(20,52,83,0.18)", background: "linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)" }} data-social-publication-controls="true">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <div style={{ color: "#07172C", fontSize: compact ? 14 : 15, fontWeight: 950 }}>Share your GSN page everywhere you connect</div>
          <div style={{ marginTop: 4, color: "#4E6680", fontSize: 12.5, lineHeight: 1.45 }}>
            Send the same full GSN Shop page through every authorised destination you choose. The page itself is not priced separately; managed publishing is charged per destination.
          </div>
        </div>
        <span style={{ color: "#31506D", fontSize: 12, fontWeight: 900 }}>{activeConnections.length} connected</span>
      </div>
      {!activeConnections.length ? (
        <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "rgba(238,245,252,0.9)", color: "#31506D", fontSize: 12.5, lineHeight: 1.45, fontWeight: 700 }}>
          Connect each destination you want to include. Public profile links alone do not authorise automatic publishing; other networks remain available through free manual sharing until their provider connection is approved.
        </div>
      ) : null}
      {oauthCandidates.length > 0 ? (
        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
          <div style={{ color: "#31506D", fontSize: 12, fontWeight: 800 }}>Choose a destination</div>
          {oauthCandidates.map((candidate) => (
            <SecondaryButton key={String(candidate.id)} onClick={() => void chooseDestination(candidate)} disabled={busy} fullWidth stableHeight={42}>
              {candidate.name || candidate.id}
            </SecondaryButton>
          ))}
        </div>
      ) : null}
      {availableSources.length > 1 ? (
        <label style={{ display: "grid", gap: 6, marginTop: 10, color: "#31506D", fontSize: 12.5, fontWeight: 850 }}>
          Source
          <select value={selectedSource.key} onChange={(event) => { setSelectedSourceKey(event.target.value); setSchedule(null); }} disabled={busy || loading} style={{ minHeight: 40, borderRadius: 10, border: "1px solid rgba(122,152,195,0.28)", color: "#0B1F33", background: "#FFFFFF", padding: "0 10px" }}>
            {availableSources.map((source) => <option key={source.key} value={source.key}>{source.label}</option>)}
          </select>
          <span style={{ color: "#657B92", fontSize: 12, fontWeight: 600 }}>{selectedSource.description || "Eligible source only."}</span>
        </label>
      ) : null}
      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {connectableProviders.map((provider) => (
          <SecondaryButton key={provider.provider} onClick={() => void connect(provider.provider)} disabled={busy || !provider.configured} fullWidth stableHeight={42}>
            Connect {providerLabel(provider.provider)} once
          </SecondaryButton>
        ))}
        <SecondaryButton type="button" onClick={() => void shareSelected()} disabled={busy || loading || !selectedConnectionIds.length} fullWidth stableHeight={42}>
          Share now
        </SecondaryButton>
      </div>
      {dailyCreditCost > 0 || schedule?.enabled ? (
        <div data-social-publication-credit-policy="destination-based" style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "rgba(255,248,225,0.78)", color: "#5E4710", fontSize: 12.5, lineHeight: 1.45, fontWeight: 750 }}>
          Price: 1 PC per selected destination · {dailyCreditCost} PC for this publication{dailyCreditCost === 1 ? "" : "s"}. Automatic sharing repeats this charge daily.
        </div>
      ) : null}
      <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <StableButton
          type="button"
          onClick={() => void toggleAutomaticSharing()}
          disabled={busy || loading || (!schedule?.enabled && !selectedConnectionIds.length)}
          fullWidth={compact}
          stableHeight={42}
        >
          {schedule?.enabled ? "Pause automatic sharing" : "Share automatically every day"}
        </StableButton>
        <span style={{ color: "#657B92", fontSize: 12 }}>
          {schedule?.enabled ? `On · ${schedule.credit_cost || dailyCreditCost} PC each day` : selectedConnectionIds.length ? "Off until you approve the cost" : "Connect a destination to schedule"}
        </span>
      </div>
      {connections.length > 0 ? (
        <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
          {connections.map((connection) => (
            <div key={connection.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", color: "#31506D", fontSize: 12 }}>
              <label style={{ display: "inline-flex", gap: 7, alignItems: "center" }}>
                <input type="checkbox" checked={selectedConnectionIds.includes(connection.id)} onChange={() => setSelectedConnectionIds((current) => current.includes(connection.id) ? current.filter((id) => id !== connection.id) : [...current, connection.id])} disabled={busy || connection.status !== "connected"} />
                <span>{providerLabel(connection.provider)}: {connection.destination_name || "Connected destination"}</span>
              </label>
            <SecondaryButton type="button" debugId={`shop-assets.social.disconnect.${connection.id}`} onClick={() => void disconnectSocialPublicationConnection(connection.id).then(refresh)} disabled={busy} style={{ border: 0, background: "transparent", color: "#8D3B32", fontWeight: 800, cursor: "pointer" }}>Disconnect</SecondaryButton>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
